// Where everything is. Positions follow from the document, the ports and the
// theme's metrics; nothing is measured from the page.
import {computed} from '@preact/signals';
import {theme, type Metrics} from '../../themes/index.ts';
import {
  endOf,
  isPlugged,
  membersOf,
  otherSide,
  type Doc,
  type End,
  type GroupDoc,
  type Side,
  type Spot,
  type WireDoc,
} from '../model/doc.ts';
import {bayId, bayRows, newPort, type BayRow} from '../model/bay.ts';
import {findPort, portsSignal, providePorts, type Port} from '../runtime/elements.ts';
import {fileOf} from '../model/sources.ts';
import {hasFile} from '../runtime/modules.ts';
import {isOwn, problems} from '../runtime/own.ts';
import {isGroup, listOf} from '../model/order.ts';
import {wiresAt} from '../model/wires.ts';
import {allWires, bay, elsewhere, hidden, inList, via, within} from '../state/view.ts';
import {groupById, kindHere, lookingInto, scene} from '../state/scene.ts';
import {held, lanesOf, layOutList, listRoom} from './list.ts';

export interface Rect extends Spot {
  w: number;
  h: number;
}
/** A port as shown on a box. On a collapsed group it belongs to a node inside. */
export interface PortView {
  node: string;
  side: Side;
  port: Port;
  label: string;
  /** The wires there, in order. Each has a place of its own, one below the other. */
  wires: WireDoc[];
  /** Of the patch bay: what it is there, and whose value it shows. The port at the end is none yet. */
  bay?: {row?: BayRow; value?: {node: string; port: Port}};
}
/** What a node, or a collapsed group, consists of; `content` is its place on the canvas. */
export interface Contents {
  content: Rect;
  inputs: PortView[];
  outputs: PortView[];
  /** Whether there is something under its lid, and so a screw. */
  hasScrew: boolean;
}
/** A node, or a collapsed group, with its frame and ports placed. */
export interface Box {
  id: string;
  /** The whole node, from the top: title, inputs, outputs, content, and a foot with the screw. */
  frame: Rect;
  /** Content area, relative to the frame. */
  content: Rect;
  /** Where the screw is, relative to the frame; without height if there is none. */
  foot: Rect;
  inputs: PortView[];
  outputs: PortView[];
  /** The end of each port, by portKey(): its last wire, or where the first would be. */
  anchors: Map<string, Spot>;
  /** Where each wire attaches, by slotKey(). */
  slots: Map<string, Spot>;
}

const portKey = (side: Side, node: string, port: string) => `${side} ${node} ${port}`;

export const slotKey = (side: Side, wire: string) => `${side} ${wire}`;
/** How many rows these ports take: one for each wire, and one for a port without. */
export const rowsOf = (views: PortView[]) =>
  views.reduce((sum, {wires}) => sum + Math.max(1, wires.length), 0);

/** Room for a label and a value beside it. */
const minWidth = 170;

/** Height of the foot, with the screw at its right. */
const footHeight = 28;

/** Height of the title and the ports. */
export const aboveContent = (rows: number, {header, pad, row}: Metrics) =>
  header + rows * row + (rows ? pad / 2 : 0);

/**
 * The content stays where it is told to; everything else is stacked around it.
 * Wires leave on the right, or in the list on the left, where they arrive too.
 */
export function placeBox(
  id: string,
  {content, inputs, outputs, hasScrew}: Contents,
  metrics: Metrics,
  leave: 'left' | 'right' = 'right'
): Box {
  const {header, pad, row} = metrics;
  const above = aboveContent(rowsOf([...inputs, ...outputs]), metrics);
  const below = hasScrew ? footHeight : pad;
  const frame = {
    x: content.x - pad,
    y: content.y - above,
    w: Math.max(content.w, minWidth) + 2 * pad,
    h: above + content.h + below,
  };
  const anchors = new Map<string, Spot>();
  const slots = new Map<string, Spot>();
  const place = (views: PortView[], x: number, top: number) => {
    let y = top + row / 2;
    for (const {side, node, port, wires} of views) {
      wires.forEach((wire, i) => slots.set(slotKey(side, wire.id), {x, y: y + i * row}));
      y += rowsOf([{wires} as PortView]) * row;
      anchors.set(portKey(side, node, port.name), {x, y: y - row});
    }
  };
  place(inputs, frame.x, frame.y + header);
  place(outputs, leave === 'left' ? frame.x : frame.x + frame.w, frame.y + header + rowsOf(inputs) * row);
  return {
    id,
    frame,
    inputs,
    outputs,
    anchors,
    slots,
    content: {x: pad, y: above, w: frame.w - 2 * pad, h: content.h},
    foot: {x: pad, y: above + content.h, w: frame.w - 2 * pad, h: hasScrew ? footHeight : 0},
  };
}

function union(rects: Rect[]): Rect {
  if (!rects.length) return {x: 0, y: 0, w: 0, h: 0};
  const x = Math.min(...rects.map((rect) => rect.x));
  const y = Math.min(...rects.map((rect) => rect.y));
  return {
    x,
    y,
    w: Math.max(...rects.map((rect) => rect.x + rect.w)) - x,
    h: Math.max(...rects.map((rect) => rect.y + rect.h)) - y,
  };
}
export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const placeholder = (name: string): Port => ({
  name,
  type: 'all',
  kind: 'field',
});

/** Whether a wire shows: not one inside a closed group, nor one across the border of the box someone is in. */
const shownWires = computed(() =>
  allWires.value.filter(({from, to}) => {
    if ([from, to].some((end) => isPlugged(end) && elsewhere.value.has(end.node))) return false;
    const inside = (end: End) => (isPlugged(end) ? hidden.value.get(end.node) : undefined);
    const group = inside(from) ?? inside(to);
    // Both ends in the same group, or one there and the other loose
    return !group || (inside(from) !== inside(to) && isPlugged(from) && isPlugged(to));
  })
);
const shownAt = (side: Side, node: string, port: string) => wiresAt(shownWires.value, side, {node, port});

/** Ports of a node, plus any a wire names that the node has not declared (yet). */
function portViews(current: Doc, node: string): {inputs: PortView[]; outputs: PortView[]} {
  const {inputs, outputs} = portsSignal(node).value;
  const list = (side: Side, ports: Port[]): PortView[] => {
    const views = ports.map((port) => ({
      node,
      side,
      port,
      label: port.label ?? port.name,
      wires: shownAt(side, node, port.name),
    }));
    for (const wire of current.wires) {
      const end = endOf(wire, side);
      if (isPlugged(end) && end.node === node && !views.some((view) => view.port.name === end.port)) {
        const wires = shownAt(side, node, end.port);
        views.push({node, side, port: placeholder(end.port), label: end.port, wires});
      }
    }
    return views;
  };
  return {inputs: list('in', inputs), outputs: list('out', outputs)};
}

/** Ports of a collapsed group. */
function groupPorts(current: Doc, group: GroupDoc): {inputs: PortView[]; outputs: PortView[]} {
  const views = bayRows(current, group).map(({side, label, ends: [{node, port}]}) => ({
    node,
    side,
    port: findPort(node, side, port) ?? placeholder(port),
    label,
    wires: shownAt(side, node, port),
  }));
  return {
    inputs: views.filter(({side}) => side === 'in'),
    outputs: views.filter(({side}) => side === 'out'),
  };
}

/**
 * The patch bay. From in here the ins are where wires start, so to a wire they are
 * outputs, and the outs are inputs.
 */
const bayViews = computed(() => {
  const isKind = Boolean(groupById.value.get(within.value ?? '')?.kind);
  const user = via.value.at(-1);
  const half = (of: Side): PortView[] => {
    const [node, side] = [bayId[of], otherSide(of)] as const;
    const views = bay.value
      .filter((row) => row.side === of)
      .map((row): PortView => {
        const [end] = row.ends;
        const inner = findPort(end.node, of, end.port) ?? placeholder(end.port);
        const port = {...inner, name: row.id, label: row.label};
        // In a kind the value is that of this one; in a group it is that of the port inside
        const value =
          of === 'out'
            ? undefined
            : !isKind
              ? {node: end.node, port: inner}
              : user
                ? {node: user, port}
                : undefined;
        const wires = shownAt(side, node, row.id);
        return {node, side, port, label: row.label, wires, bay: {row, value}};
      });
    if (within.value && !lookingInto.value)
      views.push({node, side, port: placeholder(newPort), label: 'new port', wires: [], bay: {}});
    return views;
  };
  return {in: half('in'), out: half('out')};
});
const portsOf = (views: PortView[]) => views.map(({port}) => port);
providePorts(
  bayId.in,
  computed(() => ({inputs: [], outputs: portsOf(bayViews.value.in), ui: false}))
);
providePorts(
  bayId.out,
  computed(() => ({inputs: portsOf(bayViews.value.out), outputs: [], ui: false}))
);
/** One half of it, with its top left here. Null if the box has no such ports. */
function placeBay(half: Side, {x, y, w}: {x: number; y: number; w: number}, metrics: Metrics): Box | null {
  const views = bayViews.value[half];
  if (!views.length) return null;
  const {pad} = metrics;
  return placeBox(
    bayId[half],
    {
      content: {x: x + pad, y: y + aboveContent(rowsOf(views), metrics), w: w - 2 * pad, h: 0},
      inputs: half === 'out' ? views : [],
      outputs: half === 'in' ? views : [],
      hasScrew: false,
    },
    metrics,
    inList.value ? 'left' : 'right'
  );
}

/** Whether a node has content: some are only their ports. What is wrong with its code shows there too. */
export const hasContent = ({id, tag}: {id: string; tag: string}) =>
  portsSignal(id).value.ui || Boolean(problems.value[tag]);

const lidGap = 12;

/** Whether there is something to see under the lid of this kind of node: code, or wiring. */
const hasInside = (tag: string) => isOwn(tag) || hasFile(fileOf(tag)) || Boolean(kindHere(tag));

/** The size of a closed box: as someone made it, or with room for what is on its lid. */
export function lidSize(current: Doc, group: GroupDoc): {w: number; h: number} {
  if (group.w && group.h) return {w: group.w, h: group.h};
  const {w, h} = lidContent(current, group.id);
  return {w: Math.min(360, Math.max(minWidth, w)), h: Math.min(480, h)};
}
function lidContent(current: Doc, group: string): {w: number; h: number} {
  const sizes = listOf(current, group).flatMap((item) => {
    if (!item.lid) return [];
    if (isGroup(item)) return [lidContent(current, item.id)];
    return hasContent(item) ? [item] : [];
  });
  if (!sizes.length) return {w: 0, h: 0};
  return {
    w: Math.max(...sizes.map((size) => size.w)) + 2 * lidGap,
    h: sizes.reduce((sum, size) => sum + size.h + lidGap, lidGap),
  };
}

/** All visible nodes and collapsed groups, by id. */
const contents = computed(() => {
  const current = {...scene.value, wires: allWires.value};
  const result = new Map<string, Contents>();
  for (const node of current.nodes) {
    if (hidden.value.has(node.id) || elsewhere.value.has(node.id)) continue;
    const content = hasContent(node) ? node : {x: node.x, y: node.y, w: 0, h: 0};
    result.set(node.id, {content, hasScrew: hasInside(node.tag), ...portViews(current, node.id)});
  }
  for (const group of current.groups) {
    if (!group.collapsed || hidden.value.has(group.id) || elsewhere.value.has(group.id)) continue;
    // Stands where its top-left node is, so expanding stays in place
    const inside = new Set(membersOf(current, group.id).nodes);
    const members = current.nodes.filter((node) => inside.has(node.id));
    const corner = union(members);
    const {x, y} = members.reduce((a, b) =>
      Math.hypot(b.x - corner.x, b.y - corner.y) < Math.hypot(a.x - corner.x, a.y - corner.y) ? b : a
    );
    result.set(group.id, {
      content: {x, y, ...lidSize(current, group)},
      hasScrew: true,
      ...groupPorts(current, group),
    });
  }
  return result;
});

/** Their boxes on the canvas, also while the list shows. */
export const canvasBoxes = computed(() => {
  const {metrics} = theme.value;
  return new Map([...contents.value].map(([id, item]) => [id, placeBox(id, item, metrics)]));
});

export const list = computed(() =>
  layOutList(
    scene.value,
    contents.value,
    theme.value.metrics,
    listRoom.value,
    held.value,
    within.value ?? undefined,
    placeBay
  )
);

/** Below there is room for the corner with the hole of the screw. */
export const groupPad = {side: 16, top: 34, bottom: 32};

/** Frames of the visible expanded groups on the canvas, by id: always around their members. */
export const canvasFrames = computed(() => {
  const current = scene.value;
  const result = new Map<string, Rect>();
  const frameAround = (id: string): Rect | undefined => {
    if (result.has(id)) return result.get(id);
    const inside = [
      ...current.nodes
        .filter((node) => node.group === id)
        .map((node) => canvasBoxes.value.get(node.id)?.frame),
      ...current.groups
        .filter((group) => group.group === id)
        .map((group) => (group.collapsed ? canvasBoxes.value.get(group.id)?.frame : frameAround(group.id))),
    ].filter((rect) => rect !== undefined);
    if (!inside.length) return undefined;
    const {x, y, w, h} = union(inside);
    const frame = {
      x: x - groupPad.side,
      y: y - groupPad.top,
      w: w + 2 * groupPad.side,
      h: h + groupPad.top + groupPad.bottom,
    };
    result.set(id, frame);
    return frame;
  };
  for (const group of current.groups) {
    if (!group.collapsed && !hidden.value.has(group.id) && !elsewhere.value.has(group.id))
      frameAround(group.id);
  }
  return result;
});

export const groupFrames = computed(() => (inList.value ? list.value.frames : canvasFrames.value));

/** How far the patch bay is from what is in the box, and how wide its halves are. */
const bayRoom = {gap: 110, in: 220, out: 190};
/** On the canvas it stands at both sides of what is in the box, halfway up. */
const bayBoxes = computed(() => {
  const {x, y, w, h} = union([
    ...[...canvasBoxes.value.values()].map((item) => item.frame),
    ...canvasFrames.value.values(),
  ]);
  const {metrics} = theme.value;
  const place = (half: Side, left: number) => {
    const box = placeBay(half, {x: left, y: 0, w: bayRoom[half]}, metrics);
    return (
      box && placeBay(half, {x: left, y: Math.round(y + (h - box.frame.h) / 2), w: bayRoom[half]}, metrics)
    );
  };
  return [place('in', x - bayRoom.gap - bayRoom.in), place('out', x + w + bayRoom.gap)].filter(
    (box) => box !== null
  );
});
/** All boxes as they show now: of nodes, closed groups, and the patch bay. */
export const boxes = computed(() =>
  inList.value
    ? list.value.boxes
    : bayBoxes.value.length
      ? new Map([...canvasBoxes.value, ...bayBoxes.value.map((box) => [box.id, box] as const)])
      : canvasBoxes.value
);
/** Where a node or a group is now, open or closed. */
export const frameOf = (id: string) => boxes.peek().get(id)?.frame ?? groupFrames.peek().get(id);
export const bayBox = (half: Side) => boxes.value.get(bayId[half]);

/** Where an end is drawn, and on which box; that of a `wire` in its own place at the port. */
export function anchorOf(
  end: End,
  side: Side,
  placed: Map<string, Box> = boxes.value,
  wire?: string
): (Spot & {box?: string}) | null {
  if (!isPlugged(end)) return end;
  const id = hidden.value.get(end.node) ?? end.node;
  const box = placed.get(id);
  if (!box) return null;
  const slot = wire === undefined ? undefined : box.slots.get(slotKey(side, wire));
  const anchor = slot ?? box.anchors.get(portKey(side, end.node, end.port));
  if (anchor) return {...anchor, box: id};
  const {x, y, w, h} = box.frame;
  return {x: side === 'in' ? x : x + w, y: y + h / 2, box: id};
}

interface WireView {
  wire: WireDoc;
  from: Spot;
  to: Spot;
  /** In the list: how far left of its ports a wire runs. */
  lane?: number;
}
export const wireViews = computed((): WireView[] => {
  const result: WireView[] = [];
  for (const wire of shownWires.value) {
    let from = anchorOf(wire.from, 'out', boxes.value, wire.id);
    let to = anchorOf(wire.to, 'in', boxes.value, wire.id);
    if (!from || !to) continue;
    if (inList.value && !(isPlugged(wire.from) && isPlugged(wire.to))) {
      // Loose ends have a place on the canvas only: here they stay beside their port
      if (isPlugged(wire.from)) to = {x: from.x + 130, y: from.y};
      else if (isPlugged(wire.to)) from = {x: to.x - 12, y: to.y};
      else continue;
    }
    result.push({wire, from, to});
  }
  if (!inList.value) return result;
  const lanes = lanesOf(
    result
      .filter(({wire}) => isPlugged(wire.from) && isPlugged(wire.to))
      .map(({wire: {id}, from, to}) => ({id, from, to}))
  );
  return result.map((view) => ({...view, lane: lanes.get(view.wire.id)}));
});

export const bounds = computed(() =>
  union([
    ...[...boxes.value.values()].map((box) => box.frame),
    ...groupFrames.value.values(),
    ...wireViews.value.flatMap(({from, to}) => [
      {...from, w: 0, h: 0},
      {...to, w: 0, h: 0},
    ]),
  ])
);
