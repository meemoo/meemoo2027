// What part of the canvas shows, and conversions between it and the screen.
import {batch} from '@preact/signals';
import type {Spot} from '../model/doc.ts';
import {groupById} from '../state/document.ts';
import {
  enter,
  hidden,
  inList,
  mode,
  popover,
  quickAdd,
  selection,
  setMode,
  viewport,
  within,
  type Mode,
  type Viewport,
} from '../state/view.ts';
import {bounds, boxes, groupFrames} from './geometry.ts';
import {elementUnder, type Drag} from './gestures.ts';

/** The canvas element. */
export const canvasRef: {current: HTMLElement | null} = {current: null};

export function toCanvas(event: {clientX: number; clientY: number}): Spot {
  const box = canvasRef.current?.getBoundingClientRect() ?? {left: 0, top: 0};
  const {x, y, zoom} = viewport.peek();
  return {
    x: (event.clientX - box.left - x) / zoom,
    y: (event.clientY - box.top - y + (canvasRef.current?.scrollTop ?? 0)) / zoom,
  };
}

export const isOverCanvas = (event: PointerEvent) =>
  Boolean(canvasRef.current?.contains(elementUnder(event)));

const clampZoom = (zoom: number) => Math.min(3, Math.max(0.1, zoom));

/** Zooms so that the point under the pointer stays put. */
export function zoomAt(clientX: number, clientY: number, factor: number) {
  if (inList.peek()) return;
  const box = canvasRef.current!.getBoundingClientRect();
  const {x, y, zoom} = viewport.peek();
  const next = clampZoom(zoom * factor);
  const [px, py] = [clientX - box.left, clientY - box.top];
  viewport.value = {
    zoom: next,
    x: px - ((px - x) / zoom) * next,
    y: py - ((py - y) / zoom) * next,
  };
}
export function zoomBy(factor: number) {
  const box = canvasRef.current!.getBoundingClientRect();
  zoomAt(box.left + box.width / 2, box.top + box.height / 2, factor);
}

/**
 * Shows everything; never enlarges. With `readable`, stays large enough to
 * read and starts at the top left instead, as a page would.
 */
export function fit(readable = false) {
  const canvas = canvasRef.current;
  if (!canvas) return;
  if (inList.peek()) {
    onCanvas = null;
    canvas.scrollTo({top: 0});
    return;
  }
  const {x, y, w, h} = bounds.peek();
  if (!w && !h) {
    viewport.value = {x: 0, y: 0, zoom: 1};
    return;
  }
  const margin = 40;
  const all = clampZoom(
    Math.min(1, (canvas.clientWidth - margin) / w, (canvas.clientHeight - margin - 30) / h)
  );
  const zoom = readable ? Math.max(innerWidth < 600 ? 0.6 : 1, all) : all;
  viewport.value = {
    zoom,
    x: Math.round(Math.max(margin / 2, (canvas.clientWidth - w * zoom) / 2) - x * zoom),
    y: Math.round(Math.max(margin, (canvas.clientHeight - h * zoom) / 2) - y * zoom),
  };
}

/** Where the canvas was when the list took its place; null if it has not shown this app yet. */
let onCanvas: Viewport | null = null;

/** Changes between list and canvas. What is selected stays in view. */
export function showAs(next: Mode) {
  if (next === mode.peek()) return;
  batch(() => {
    popover.value = null;
    quickAdd.value = null;
    if (next === 'list') onCanvas = viewport.peek();
    setMode(next);
    viewport.value = {x: 0, y: 0, zoom: 1};
  });
  if (next === 'canvas') {
    canvasRef.current?.scrollTo({top: 0});
    if (onCanvas) viewport.value = onCanvas;
    else fit(true);
  }
  const [chosen] = selection.peek();
  if (chosen) reveal(chosen);
}

/** Where the canvas was, by the box it showed. */
const places = new Map<string | null, Viewport>();
/** Goes into a box, or out to one around it: the window becomes that box. */
export function goInto(group: string | null) {
  const from = within.peek();
  if (from === group) return;
  places.set(from, viewport.peek());
  const isOut = group === null || !groupIsIn(group, from);
  enter(group);
  if (inList.peek()) return void canvasRef.current?.scrollTo({top: 0});
  const before = isOut ? places.get(group) : undefined;
  if (before) viewport.value = before;
  else fit(true);
}
/** Whether a group is somewhere in another; everything is in the app. */
function groupIsIn(id: string, outer: string | null): boolean {
  if (outer === null) return true;
  for (let at: string | undefined = groupById.peek().get(id)?.group; at; at = groupById.peek().get(at)?.group)
    if (at === outer) return true;
  return false;
}

/** Moves the canvas, or scrolls the list, just enough to show this node. */
export function reveal(node: string) {
  const id = hidden.peek().get(node) ?? node;
  if (inList.peek()) {
    // Once the page has room for it
    requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const frame = boxes.peek().get(id)?.frame ?? groupFrames.peek().get(id);
      if (!canvas || !frame) return;
      const {scrollTop: top, clientHeight: room} = canvas;
      if (frame.y < top + 40 || frame.y + Math.min(frame.h, room - 80) > top + room)
        canvas.scrollTo({top: frame.y - 56});
    });
    return;
  }
  const [canvas, box] = [canvasRef.current, boxes.peek().get(id)];
  if (!canvas || !box) return;
  const {x, y, zoom} = viewport.peek();
  const margin = 24;
  // How far a side is outside; what is too large shows its start
  const shift = (start: number, size: number, room: number) =>
    start < margin || size > room - 2 * margin ? margin - start : Math.min(0, room - margin - (start + size));
  viewport.value = {
    zoom,
    x: x + shift(box.frame.x * zoom + x, box.frame.w * zoom, canvas.clientWidth),
    y: y + shift(box.frame.y * zoom + y, box.frame.h * zoom, canvas.clientHeight),
  };
}

/** Scrolls the list while something is dragged along its upper or lower edge. */
export function scrollAtEdges(drag: Drag): Drag {
  let last: PointerEvent | null = null;
  let frame = 0;
  const scroll = () => {
    frame = 0;
    const canvas = canvasRef.current;
    if (!canvas || !last || !inList.peek()) return;
    const {top, bottom} = canvas.getBoundingClientRect();
    const [above, below] = [top + 70 - last.clientY, last.clientY - (bottom - 70)];
    const speed = above > 0 ? -above : below > 0 ? below : 0;
    if (!speed) return;
    const before = canvas.scrollTop;
    canvas.scrollBy({top: Math.max(-70, Math.min(70, speed)) / 5});
    if (canvas.scrollTop === before) return;
    drag.move(last);
    frame = requestAnimationFrame(scroll);
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    last = null;
  };
  return {
    move(event) {
      last = event;
      drag.move(event);
      frame ||= requestAnimationFrame(scroll);
    },
    end(event) {
      stop();
      drag.end?.(event);
    },
    cancel() {
      stop();
      drag.cancel?.();
    },
  };
}
