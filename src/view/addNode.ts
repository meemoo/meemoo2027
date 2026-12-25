// Where new nodes come from, where they go, and how large they start.
import type {Spot} from '../model/doc.ts';
import {srcToTag} from '../model/json.ts';
import type {LibraryItem} from '../runtime/library.data.ts';
import {addNodeAt} from '../state/commands.ts';
import {viewport} from '../state/view.ts';
import {canvasRef} from './camera.ts';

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

/** Adds a node with its content at this spot on the canvas. */
export const addAt = (tag: string, {x, y}: Spot, attrs: Attrs = {}) =>
  addNodeAt(tag, {...sizeFor(tag), attrs, x: Math.round(x), y: Math.round(y)});

/** Adds a node in the middle of the view; not quite, so that several don't hide each other. */
export function addInView(tag: string, attrs: Attrs = {}) {
  const canvas = canvasRef.current!;
  const {x, y, zoom} = viewport.peek();
  const {w, h} = sizeFor(tag);
  const shift = Math.random() * 40 - 20;
  const middle = {x: (canvas.clientWidth / 2 - x) / zoom, y: (canvas.clientHeight / 2 - y) / zoom};
  return addAt(tag, {x: middle.x - w / 2 + shift, y: middle.y - h / 2 + shift}, attrs);
}

/** Attributes a node from the library starts with. */
export const attrsOf = (item: LibraryItem): Attrs => (item.src ? {src: item.src} : {});

// First size of a new node's content, by kind. Anything can be resized.
const sizes: Record<string, [number, number]> = {
  'mm-ui-button': [160, 50],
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
  'mm-image-cam': [320, 360],
  'mm-image-paint': [520, 520],
  'mm-image-mapper': [420, 460],
  'mm-image-layers': [360, 420],
  'mm-variable-animation': [320, 420],
  'mm-video-player': [360, 320],
  'mm-webgl-sphere': [320, 260],
  'mm-audio-mic': [200, 110],
  'mm-iframe': [340, 260],
};
export const sizeFor = (tag: string) => {
  const [w, h] = sizes[tag] ?? [200, 180];
  return {w, h};
};
