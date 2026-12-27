// Moving around the canvas, and selecting by drawing a rectangle on it.
import {signal} from '@preact/signals';
import {useEffect} from 'preact/hooks';
import type {RefObject} from 'preact';
import {inList, lidOn, popover, quickAdd, select, viewport, selection} from '../state/view.ts';
import {toCanvas, zoomAt} from './camera.ts';
import {overlaps, type Rect, boxes} from './geometry.ts';
import {startDrag, tap} from './gestures.ts';

/** The rectangle being drawn, in canvas positions. */
export const marquee = signal<Rect | null>(null);

/** Fingers on the canvas now, for pinching. */
const touches = new Map<number, PointerEvent>();
export function trackTouch(event: PointerEvent) {
  if (event.pointerType !== 'touch') return;
  if (event.type === 'pointerup' || event.type === 'pointercancel') touches.delete(event.pointerId);
  else if (event.type === 'pointerdown' || touches.has(event.pointerId)) touches.set(event.pointerId, event);
}

let spaceHeld = false;
window.addEventListener('keydown', (event) => {
  const onControl = (event.target as Element).closest?.('input, textarea, select, button, [contenteditable]');
  if (event.key === ' ' && !onControl) spaceHeld = true;
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ') spaceHeld = false;
});

/** Pressing on the empty canvas. */
export function pressCanvas(event: PointerEvent) {
  popover.value = null;
  quickAdd.value = null;
  (document.activeElement as HTMLElement)?.blur?.();
  if (inList.peek()) return tap(event, () => select([]));
  if (event.pointerType === 'touch') {
    if (touches.size > 1) return pinch();
    select([]);
    return pan(event);
  }
  if (event.button === 1 || (event.button === 0 && spaceHeld)) {
    event.preventDefault();
    return pan(event);
  }
  if (event.button === 0) drawMarquee(event);
}

function pan(start: PointerEvent) {
  const origin = viewport.peek();
  startDrag(start, {
    move(event) {
      if (touches.size > 1) return;
      viewport.value = {
        ...origin,
        x: origin.x + event.clientX - start.clientX,
        y: origin.y + event.clientY - start.clientY,
      };
    },
  });
}

function pinch() {
  const fingers = () => {
    const [a, b] = [...touches.values()];
    return {
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    };
  };
  let last = fingers();
  startDrag([...touches.values()][1], {
    move() {
      if (touches.size < 2) return;
      const next = fingers();
      const {x, y, zoom} = viewport.peek();
      viewport.value = {zoom, x: x + next.x - last.x, y: y + next.y - last.y};
      zoomAt(next.x, next.y, next.distance / last.distance);
      last = next;
    },
  });
}

function drawMarquee(event: PointerEvent) {
  const from = toCanvas(event);
  const adds = event.shiftKey || event.ctrlKey || event.metaKey;
  const before = adds ? [...selection.peek()] : [];
  select(before);
  startDrag(event, {
    move(e) {
      const to = toCanvas(e);
      const area = {
        x: Math.min(from.x, to.x),
        y: Math.min(from.y, to.y),
        w: Math.abs(to.x - from.x),
        h: Math.abs(to.y - from.y),
      };
      marquee.value = area;
      const hit = [...boxes.peek().values()].filter((box) => overlaps(box.frame, area)).map((box) => box.id);
      select([...before, ...hit]);
    },
    end: () => (marquee.value = null),
    cancel: () => (marquee.value = null),
  });
}

/** The wheel moves the canvas; with Ctrl or ⌘ it zooms. Not passive, to replace the browser's own zoom. */
export function useWheel(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const canvas = ref.current!;
    const wheel = (event: WheelEvent) => {
      if (lidOn.peek() || inList.peek()) return;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : 0.01)));
        return;
      }
      if (event.defaultPrevented || scrollsInside(event)) return;
      event.preventDefault();
      const {x, y, zoom} = viewport.peek();
      const [dx, dy] = event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
      viewport.value = {zoom, x: x - dx, y: y - dy};
    };
    canvas.addEventListener('wheel', wheel, {passive: false});
    return () => canvas.removeEventListener('wheel', wheel);
  }, []);
}

/** Lets a list or text area under the pointer scroll before the canvas pans. */
function scrollsInside(event: WheelEvent): boolean {
  for (
    let el = event.target as Element | null;
    el && !el.classList.contains('canvas');
    el = el.parentElement
  ) {
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))
      return true;
  }
  return false;
}
