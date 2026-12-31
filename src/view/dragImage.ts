// Dragging a picture from the shelf, into a node or onto the canvas.
import {copyImage} from '../../elements/lib/image.js';
import type {Spot} from '../model/doc.ts';
import {baseType, portsSignal, sendTo} from '../runtime/elements.ts';
import {addAt} from './addNode.ts';
import {canvasRef, toCanvas} from './camera.ts';
import {elementUnder, type Drag} from './gestures.ts';

type Source = HTMLCanvasElement | HTMLImageElement;

/** Follows the pointer with a copy of the image until it is dropped. */
export function dragImage(source: Source): Drag {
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
      mark(node && imageInput(node.dataset.node!) ? node : null);
    },
    end(event) {
      const target = elementUnder(event);
      done();
      const node = target?.closest<HTMLElement>('[data-node]')?.dataset.node;
      const input = node && imageInput(node);
      if (node && input) return sendTo(node, input, copy);
      if (node || !canvasRef.current?.contains(target)) return;
      try {
        addImage(copy.toDataURL('image/png'), toCanvas(event));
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

export const addImage = (url: string, at: Spot) => addAt('mm-image-in', at, {url});
