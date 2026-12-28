// Where new nodes come from, where they go, and how large they start.
import {endOf, isPlugged, type Side, type Spot, type WireDoc} from '../model/doc.ts';
import {srcToTag} from '../model/json.ts';
import {kindOf} from '../model/kinds.ts';
import {listOf} from '../model/order.ts';
import type {LibraryItem} from '../runtime/library.data.ts';
import {addNodeAt, indexAfter} from '../state/commands.ts';
import {doc} from '../state/document.ts';
import {inList, selection, viewport, within} from '../state/view.ts';
import {canvasRef, reveal} from './camera.ts';
import {canvasBoxes, canvasFrames, lidSize, list, overlaps} from './geometry.ts';

/** What an address becomes: an image, an element from elsewhere, or a page. */
export function addressToNode(address: string): {tag: string; attrs: Attrs} | null {
  const text = address.trim();
  if (/^meemoo:[\w-]+\/[\w-]+$/.test(text)) return srcToTag(text);
  if (/^<?(mm-[\w-]+)>?$/.test(text)) return {tag: text.replace(/[<>]/g, ''), attrs: {}};
  if (!/^(https?:)?\/\/|^\.?\//.test(text)) return null;
  if (/\.(png|gif|jpe?g|webp|svg|avif)([?#]|$)/i.test(text)) return {tag: 'mm-image-in', attrs: {url: text}};
  if (/\.(mp4|webm|mov)([?#]|$)/i.test(text)) return {tag: 'mm-video-player', attrs: {url: text}};
  // A module named after its element, such as …/mm-webcam.js
  const module = text.match(/\/([a-z][\w]*-[\w-]+)\.m?js([?#]|$)/);
  if (module) return {tag: module[1], attrs: {'data-module': text}};
  return {tag: 'mm-iframe', attrs: {src: text}};
}

export type Attrs = Record<string, string>;

/** A wire's loose end, and the port of the new node it goes into. */
export interface Plug {
  wire: WireDoc;
  side: Side;
  port: string;
}

/** Adds a node with its content at this spot on the canvas, or between the nodes here in the list. */
export function addAt(tag: string, {x, y}: Spot, attrs: Attrs = {}, plug?: Plug): string {
  if (!inList.peek())
    return addNodeAt(tag, {...sizeFor(tag), attrs, x: Math.round(x), y: Math.round(y)}, plug);
  // A node for a loose wire goes next to the one at its other end
  const other = plug && endOf(plug.wire, plug.side === 'in' ? 'out' : 'in');
  const after = other && isPlugged(other) ? indexAfter(other.node) : undefined;
  if (after !== undefined) return addToList(tag, plug!.side === 'in' ? after : after - 1, attrs, plug);
  const {boxes, frames} = list.peek();
  const middles = listOf(doc.peek(), within.peek() ?? undefined).map((item) => {
    const frame = boxes.get(item.id)?.frame ?? frames.get(item.id);
    return frame ? frame.y + frame.h / 2 : 0;
  });
  return addToList(tag, middles.filter((middle) => middle < y).length, attrs, plug);
}

/** Adds a node at an index in the list; on the canvas it goes to a free spot near its neighbor there. */
function addToList(tag: string, index: number, attrs: Attrs, plug?: Plug): string {
  const {w, h} = sizeFor(tag);
  const neighbor = listOf(doc.peek(), within.peek() ?? undefined)[Math.max(0, index - 1)];
  const taken = [...canvasBoxes.peek().values()].map((box) => box.frame);
  taken.push(...canvasFrames.peek().values());
  const near =
    neighbor && (canvasBoxes.peek().get(neighbor.id)?.frame ?? canvasFrames.peek().get(neighbor.id));
  // The rows it will have; a guess, on the large side, if its kind has not loaded yet
  const kind = customElements.get(tag) as Partial<Record<'inputs' | 'outputs', object>> | undefined;
  const rows = (ports: object | undefined, guess: number) => (ports ? Object.keys(ports).length : guess) * 22;
  const [above, below] = [rows(kind?.inputs, 12) + rows(kind?.outputs, 4) + 40, 30];
  const room = {x: 100, y: 100, w: Math.max(w, 170) + 40, h: above + h + below};
  if (near) {
    room.x = plug?.side === 'out' ? near.x - room.w - 60 : near.x + near.w + 60;
    room.y = near.y;
    while (taken.some((frame) => overlaps(frame, room))) room.y += 40;
  }
  const at = {x: Math.round(room.x + 20), y: Math.round(room.y + above)};
  const id = addNodeAt(tag, {w, h, attrs, ...at}, plug, index);
  reveal(id);
  return id;
}

/** Adds a node in the middle of the view; not quite, so that several don't hide each other. In the list it follows the selected one. */
export function addInView(tag: string, attrs: Attrs = {}) {
  if (inList.peek()) {
    const [chosen] = selection.peek();
    return addToList(tag, indexAfter(chosen) ?? listOf(doc.peek(), within.peek() ?? undefined).length, attrs);
  }
  const canvas = canvasRef.current!;
  const {x, y, zoom} = viewport.peek();
  const {w, h} = sizeFor(tag);
  const shift = Math.random() * 40 - 20;
  const middle = {x: (canvas.clientWidth / 2 - x) / zoom, y: (canvas.clientHeight / 2 - y) / zoom};
  return addAt(tag, {x: middle.x - w / 2 + shift, y: middle.y - h / 2 + shift}, attrs);
}

/** Adds what someone chose in the library: here, or in the middle of the view. */
export const addItem = (item: LibraryItem, at?: Spot) =>
  at ? addAt(item.tag, at, attrsOf(item)) : addInView(item.tag, attrsOf(item));

/** Attributes a node from the library starts with. */
export const attrsOf = (item: LibraryItem): Attrs => (item.src ? {src: item.src} : {});

// First size of a new node's content, by kind. Anything can be resized.
const sizes: Record<string, [number, number]> = {
  'mm-ui-button': [160, 50],
  'mm-viewsource': [60, 50],
  'mm-ui-hslider': [220, 50],
  'mm-ui-vslider': [70, 200],
  'mm-ui-checkbox': [100, 40],
  'mm-ui-number': [140, 60],
  'mm-ui-text': [200, 60],
  'mm-ui-textarea': [240, 160],
  'mm-util-relay': [100, 30],
  'mm-util-gate': [120, 40],
  'mm-util-count': [120, 40],
  'mm-util-logic': [140, 40],
  'mm-util-math': [180, 40],
  'mm-util-stats': [110, 70],
  'mm-util-color-hsla': [140, 60],
  'mm-time-delay': [120, 40],
  'mm-time-throttle': [120, 40],
  'mm-time-smooth': [140, 50],
  'mm-time-metronome': [160, 80],
  'mm-time-countdown': [160, 80],
  'mm-time-tween': [220, 200],
  'mm-camera': [300, 460],
  'mm-image-paint': [520, 520],
  'mm-image-mapper': [420, 460],
  'mm-image-layers': [360, 420],
  'mm-animation': [320, 480],
  'mm-animation-frames': [200, 30],
  'mm-animation-player': [240, 220],
  'mm-animation-export': [240, 160],
  'mm-animation-gif': [200, 50],
  'mm-animation-sheet': [240, 60],
  'mm-video-player': [360, 320],
  'mm-webgl-sphere': [320, 260],
  'mm-audio-mic': [200, 110],
  'mm-audio-out': [200, 130],
  'mm-audio-head': [360, 420],
  'mm-audio-synth': [140, 30],
  'mm-audio-osc': [120, 10],
  'mm-audio-gain': [120, 10],
  'mm-audio-filter': [140, 10],
  'mm-audio-echo': [120, 10],
  'mm-audio-reverb': [120, 10],
  'mm-melody-notes': [420, 200],
  'mm-melody-harmony': [320, 160],
  'mm-iframe': [340, 260],
};
export const sizeFor = (tag: string) => {
  const kind = kindOf(doc.peek(), tag);
  if (kind) return lidSize(doc.peek(), kind);
  const [w, h] = sizes[tag] ?? [200, 180];
  return {w, h};
};
