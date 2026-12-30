// The list: the same nodes one below the other, in list order, as wide as the
// window lets them. Everything is computed, as on the canvas, so changing
// between the two moves no element in the page.
import {signal} from '@preact/signals';
import type {Metrics} from '../../themes/index.ts';
import type {Doc, Side, Spot} from '../model/doc.ts';
import {isGroup, listOf, type Item} from '../model/order.ts';
import {aboveContent, placeBox, rowsOf, type Box, type Contents, type Rect} from './geometry.ts';

/** Width of the part of the window the list is in. */
export const listRoom = signal(innerWidth);

/** What is being dragged to another place in the list, and how far down it is held. */
export const held = signal<{id: string; y: number} | null>(null);

/** Rows that a finger can hit. */
const minRow = 30;
/** Left of the nodes, where the wires run. */
const gutter = 52;
export const between = 14;
const maxWidth = 520;
const margin = {top: 56, path: 34, right: 10, bottom: 160};
const groupPad = {side: 8, top: 34, bottom: 32};

export interface ListLayout {
  boxes: Map<string, Box>;
  frames: Map<string, Rect>;
  /** Left side of the nodes, and where the list ends. */
  left: number;
  width: number;
  bottom: number;
  height: number;
}

export function layOutList(
  doc: Doc,
  contents: Map<string, Contents>,
  theme: Metrics,
  room: number,
  held: {id: string; y: number} | null,
  /** The group to show, or the app. */
  root?: string,
  /** One half of the patch bay of that group. */
  bay?: (half: Side, at: {x: number; y: number; w: number}, metrics: Metrics) => Box | null
): ListLayout {
  const metrics = {...theme, row: Math.max(theme.row, minRow)};
  const width = Math.max(200, Math.min(maxWidth, room - gutter - margin.right));
  const left = Math.max(gutter, Math.round((room - width) / 2));
  const boxes = new Map<string, Box>();
  const frames = new Map<string, Rect>();

  /** Places an item, and returns its height. */
  const place = (item: Item, x: number, y: number, w: number): number => {
    const own = contents.get(item.id);
    if (own) {
      const content = {
        x: x + metrics.pad,
        y: y + aboveContent(rowsOf([...own.inputs, ...own.outputs]), metrics),
        w: w - 2 * metrics.pad,
        h: own.content.h,
      };
      const box = placeBox(item.id, {...own, content}, metrics, 'left');
      boxes.set(item.id, box);
      return box.frame.h;
    }
    if (!isGroup(item)) return 0;
    const {side, top, bottom} = groupPad;
    const end = stack(item.id, x + side, y + top, w - 2 * side);
    const h = end - y + bottom;
    frames.set(item.id, {x, y, w, h});
    return h;
  };
  /** Places what is in a group, or in none, and returns where that ends. */
  const stack = (group: string | undefined, x: number, y: number, w: number): number => {
    let at = y;
    for (const item of listOf(doc, group)) {
      const h = place(item, x, held?.id === item.id ? held.y : at, w);
      if (h) at += h + between;
    }
    return Math.max(y, at - between);
  };
  /** The ins before all else, and the outs after. */
  const placeBay = (half: Side, y: number) => {
    const box = root && bay?.(half, {x: left, y, w: width}, metrics);
    if (!box) return 0;
    boxes.set(box.id, box);
    return box.frame.h;
  };
  const start = margin.top + (root ? margin.path : 0);
  const ins = placeBay('in', start);
  const top = start + (ins && ins + between);
  const end = stack(root, left, top, width);
  const outs = placeBay('out', end > top ? end + between : top);
  const bottom = outs ? (end > top ? end + between : top) + outs : end;
  return {boxes, frames, left, width, bottom, height: bottom + margin.bottom};
}

/** Lanes for wires left of the list: short ones inside, so that few cross. */
export function lanesOf(wires: {id: string; from: Spot; to: Spot}[]): Map<string, number> {
  const lanes: {start: number; end: number}[][] = [];
  const result = new Map<string, number>();
  const spans = wires
    .map(({id, from, to}) => ({id, start: Math.min(from.y, to.y), end: Math.max(from.y, to.y)}))
    .sort((a, b) => a.end - a.start - (b.end - b.start));
  for (const {id, start, end} of spans) {
    let at = lanes.findIndex((lane) => lane.every((other) => end + 6 < other.start || other.end + 6 < start));
    if (at < 0) at = lanes.push([]) - 1;
    lanes[at].push({start, end});
    result.set(id, at);
  }
  const step = Math.min(8, (gutter - 20) / Math.max(1, lanes.length));
  for (const [id, lane] of result) result.set(id, 14 + lane * step);
  return result;
}
