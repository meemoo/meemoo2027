// Dragging a picture: out of a node, or from the shelf, into a node or onto the canvas.
import {copyImage} from '../../elements/lib/image.js';
import type {Spot} from '../model/doc.ts';
import {baseType, portsSignal, sendTo} from '../runtime/elements.ts';
import {keepImage} from '../storage/images.ts';
import {addAt} from './addNode.ts';
import {canvasRef, toCanvas} from './camera.ts';
import {elementUnder, press, type Drag} from './gestures.ts';

type Source = HTMLCanvasElement | HTMLImageElement;

/** Follows the pointer with a copy of the image until it is dropped. */
export function dragImage(source: Source, url?: string): Drag {
  let copy: HTMLCanvasElement;
  try {
    copy = copyImage(source);
  } catch {
    return {move() {}};
  }
  const ghost = document.createElement('div');
  ghost.className = 'image-ghost';
  ghost.append(copy);
  document.body.append(ghost);
  let marked: Element | null = null;
  const mark = (element: Element | null) => {
    if (element === marked) return;
    marked?.classList.remove('image-over');
    element?.classList.add('image-over');
    marked = element;
  };
  const done = () => {
    ghost.remove();
    mark(null);
  };
  return {
    move(event) {
      ghost.style.transform = `translate(${event.clientX + 10}px, ${event.clientY + 10}px)`;
      const node = elementUnder(event)?.closest<HTMLElement>('[data-node]');
      mark(
        node && imageInput(node.dataset.node!)
          ? node
          : (elementUnder(event)?.closest('[data-drop="images"]') ?? null)
      );
    },
    end(event) {
      const target = elementUnder(event);
      done();
      const node = target?.closest<HTMLElement>('[data-node]')?.dataset.node;
      const input = node && imageInput(node);
      if (node && input) return sendTo(node, input, copy);
      if (target?.closest('[data-drop="images"]')) return keepImage(copy);
      if (node || !canvasRef.current?.contains(target)) return;
      try {
        addImage(url ?? copy.toDataURL('image/png'), toCanvas(event));
      } catch {
        // Tainted by an image from elsewhere: nothing we may read
      }
    },
    cancel: done,
  };
}

const imageInput = (node: string) =>
  portsSignal(node)
    .peek()
    .inputs.find((port) => baseType(port.type) === 'image');

/** Pressing on a node's image and moving copies it. Drawing surfaces opt out with touch-action. */
export function startImageDrag(event: PointerEvent) {
  const source = event.target as Element;
  if (
    event.button ||
    !source.matches?.('.mm-canvas, .mm-export') ||
    getComputedStyle(source).touchAction === 'none'
  )
    return;
  const from = source.closest('[data-node]');
  press(event, {
    distance: 8,
    drag() {
      const drag = dragImage(source as Source);
      return {
        ...drag,
        end(e) {
          // Dropped where it came from: not a copy
          const over = elementUnder(e)?.closest('[data-node]');
          if (over && over === from) drag.cancel?.();
          else drag.end?.(e);
        },
      };
    },
  });
}

export const addImage = (url: string, at: Spot) => addAt('mm-image-in', at, {url});
