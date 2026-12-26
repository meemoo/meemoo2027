// What one person looks at: nothing here is saved or shared.
import {computed, signal} from '@preact/signals';
import {storage} from '../host.ts';
import type {PortRef, Side, Spot} from '../model/doc.ts';
import {doc} from './document.ts';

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
  const {nodes, groups, wires} = doc.value;
  const known = new Set([...nodes, ...groups, ...wires].map((item) => item.id));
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

export type PanelName = 'app' | 'source' | 'library' | 'images' | 'view';
export const panel = signal<PanelName | null>(null);

/** The file in the source panel: the app itself (null), or the module of a tag, opened from a `node`. */
export const openFile = signal<{tag: string | null; node?: string}>({tag: null});
export function openCode(tag: string, node?: string) {
  openFile.value = {tag, node};
  panel.value = 'source';
}

export const message = signal('');
let messageTimer = 0;
export function say(text: string) {
  message.value = text;
  clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => (message.value = ''), 4000);
}
