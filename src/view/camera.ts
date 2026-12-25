// What part of the canvas shows, and conversions between it and the screen.
import type {Spot} from '../model/doc.ts';
import {viewport} from '../state/view.ts';
import {bounds, boxes} from './geometry.ts';
import {elementUnder} from './gestures.ts';

/** The canvas element. */
export const canvasRef: {current: HTMLElement | null} = {current: null};

export function toCanvas(event: {clientX: number; clientY: number}): Spot {
  const box = canvasRef.current?.getBoundingClientRect() ?? {left: 0, top: 0};
  const {x, y, zoom} = viewport.peek();
  return {
    x: (event.clientX - box.left - x) / zoom,
    y: (event.clientY - box.top - y) / zoom,
  };
}

export const isOverCanvas = (event: PointerEvent) =>
  Boolean(canvasRef.current?.contains(elementUnder(event)));

const clampZoom = (zoom: number) => Math.min(3, Math.max(0.1, zoom));

/** Zooms so that the point under the pointer stays put. */
export function zoomAt(clientX: number, clientY: number, factor: number) {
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

/** Moves the canvas just enough to show this node. */
export function reveal(id: string) {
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
