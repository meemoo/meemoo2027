// What one person looks at: nothing here is saved or shared.
import {computed, signal} from '@preact/signals';
import {storage} from '../host.ts';
import {bayRows, bayWires} from '../model/bay.ts';
import {localId, shownIn, type PortRef, type Side, type Spot} from '../model/doc.ts';
import {refuseWhen} from './document.ts';
import {entered, groupById, lookingInto, nodeById, scene, type Place} from './scene.ts';

/** One below the other, or anywhere on the canvas. Each person chooses; the document has both. */
export type Mode = 'list' | 'canvas';
const modeKey = 'meemoo.mode';
const storedMode = storage.getItem(modeKey);
export const mode = signal<Mode>(
  storedMode === 'list' || storedMode === 'canvas' ? storedMode : innerWidth < 600 ? 'list' : 'canvas'
);
export const inList = computed(() => mode.value === 'list');
export function setMode(next: Mode) {
  mode.value = next;
  storage.setItem(modeKey, next);
}

export interface Step extends Place {
  label: string;
}

/** The boxes from the app to where someone is; none if something on the way is gone. */
export const path = computed((): Step[] => {
  const steps: Step[] = [];
  const via = [...entered.value.via];
  let id = entered.value.group ?? undefined;
  while (id) {
    const group = groupById.value.get(id);
    if (!group || steps.some((step) => step.group === id && step.via.length === via.length)) return [];
    const node = group.kind ? nodeById.value.get(via.at(-1) ?? '') : undefined;
    if (group.kind && node?.tag !== group.kind) return [];
    steps.unshift({group: id, via: [...via], label: node ? localId(node.id) : group.label});
    if (node) via.pop();
    id = node ? node.group : group.group;
  }
  return via.length ? [] : steps;
});
/** The group someone is in, which may be the definition of a kind; null for the app. */
export const within = computed(() => path.value.at(-1)?.group ?? null);
/** The nodes someone went in by. */
export const via = computed(() => path.value.at(-1)?.via ?? []);
/** All that is around where someone is. */
export const around = computed(
  () => new Set([...path.value.flatMap((step) => step.group ?? []), ...via.value])
);

export type {Place};
export function enter(place: Place | null) {
  closeFloating();
  select([]);
  entered.value = place ?? {group: null, via: []};
}

const showing = computed(() => {
  const closed = new Map<string, string>();
  const elsewhere = new Set<string>();
  for (const item of [...scene.value.nodes, ...scene.value.groups]) {
    const by = shownIn(scene.value, item, within.value);
    if (by === undefined) elsewhere.add(item.id);
    else if (by) closed.set(item.id, by);
  }
  return {closed, elsewhere};
});
/** Item id → the closed group it is in: only what is on that lid shows. */
export const hidden = computed(() => showing.value.closed);
/** Items outside the box someone is in. */
export const elsewhere = computed(() => showing.value.elsewhere);

/** The ports of the box someone is in, as rows of its patch bay. */
export const bay = computed(() => {
  const group = groupById.value.get(within.value ?? '');
  return group ? bayRows(scene.value, group) : [];
});
/** All there are to see: those of the scene, and in a box those from its patch bay. */
export const allWires = computed(() => [...scene.value.wires, ...bayWires(bay.value)]);

/** Whether the app shows as its page does, instead of its wiring. */
export const lidOn = signal(false);
export function setLid(on: boolean) {
  closeFloating();
  select([]);
  lidOn.value = on;
}

export interface Viewport extends Spot {
  zoom: number;
}
/** Screen position of the canvas origin, and scale. The list scrolls instead, and leaves this at rest. */
export const viewport = signal<Viewport>({x: 0, y: 0, zoom: 1});

/** Changes when another app is opened. `arrange` asks for a layout first. */
export const opened = signal<{arrange: boolean}>({arrange: false});
/** Counts apps opened from scratch: they get new elements, even where ids are the same. */
export const session = signal(0);

const chosen = signal<ReadonlySet<string>>(new Set());
/** Ids of the selected nodes, groups and wires, as far as they (still) exist. */
export const selection = computed<ReadonlySet<string>>(() => {
  const {nodes, groups} = scene.value;
  const known = new Set([...nodes, ...groups, ...allWires.value].map((item) => item.id));
  const kept = [...chosen.value].filter((id) => known.has(id));
  return kept.length === chosen.value.size ? chosen.value : new Set(kept);
});
export const select = (ids: Iterable<string>) => (chosen.value = new Set(ids));

/** Stacking order of nodes, by z-index: moving an element in the page would restart it. */
export const stack = signal<Record<string, number>>({});
let top = 1;
export function raise(id: string) {
  if (stack.peek()[id] !== top) stack.value = {...stack.peek(), [id]: ++top};
}

export interface OpenPort extends PortRef, Spot {
  side: Side;
}
/** The port whose details are open. */
export const popover = signal<OpenPort | null>(null);
/** The search box on the canvas; `wire` is a loose wire to plug in. */
export const quickAdd = signal<(Spot & {wire?: string}) | null>(null);

/** Closes what floats over the canvas, before what is under it changes. */
export function closeFloating() {
  popover.value = null;
  quickAdd.value = null;
}

export type PanelName = 'app' | 'source' | 'library' | 'images' | 'view';
export const panel = signal<PanelName | null>(null);

/** The name of the app's own CSS among its files. No tag has a dot. */
export const styleFile = 'style.css';
/** The file in the source panel: the app itself (null), the style of a lid (of the app, or of the group `node`), or the module of a tag, opened from a `node`. */
export interface SourceFile {
  tag: string | null;
  node?: string;
}
export const openFile = signal<SourceFile>({tag: null});
export function openCode(tag: string, node?: string) {
  openFile.value = {tag, node};
  panel.value = 'source';
}

/** The open app in the version of 2012, if it is a gist from then. */
export const oldAddress = signal<string | null>(null);

export const message = signal('');
let messageTimer = 0;
export function say(text: string) {
  message.value = text;
  clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => (message.value = ''), 4000);
}

/** Looking into a box of the library: everything works, and nothing is changed. */
refuseWhen(() => {
  const box = lookingInto.peek();
  if (box) say(`This is the ${box.label} of the library. Make a variation to change it.`);
  return Boolean(box);
});
