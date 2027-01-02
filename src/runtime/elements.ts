// The live side: real elements for the document's nodes, their ports, and the
// values arriving at them. The document never depends on this.
import {signal, type ReadonlySignal, type Signal} from '@preact/signals';
import '../../elements/mm-graph.js';
import {deliver, portsOf} from '../../elements/lib/ports.js';
import {baseType, isNumeric, kebab} from '../../elements/lib/types.js';
import type {Side} from '../model/doc.ts';
import {fileOf} from '../model/sources.ts';
import {importNode} from './elsewhere.ts';
import {importFile} from './modules.ts';

export {baseType, isNumeric, kebab};

export interface Port {
  name: string;
  type: string;
  kind: string;
  description?: string;
  default?: unknown;
  min?: number;
  max?: number;
  options?: string[];
  label?: string;
  /** Text that usually has several lines. */
  lines?: boolean;
}
export interface Ports {
  inputs: Port[];
  outputs: Port[];
  /** False if the node has nothing to show but these. */
  ui: boolean;
}

/** Loads the definition of a tag. Resolves to false if there is none. */
export async function loadElement(tag: string, module?: string): Promise<boolean> {
  if (!tag.includes('-') || customElements.get(tag)) return true;
  try {
    const builtIn = importFile(fileOf(tag));
    if (builtIn) await builtIn;
    else if (module) await importNode(module, tag);
  } catch (error) {
    console.error(`Could not load <${tag}>`, error);
  }
  return Boolean(customElements.get(tag));
}

/** What the editor uses of an element, whatever it is: ours has all of it, others may have none. */
export interface LiveNode extends HTMLElement {
  values?: Record<string, unknown>;
  receive?(port: string, value?: unknown): void;
  retained?(port: string): unknown;
  canvas?: HTMLCanvasElement;
  /** What a page node's module says about itself. */
  instanceInfo?: Partial<NodeInfo>;
  saveImage?(): void;
  popout?(): void;
  reload?(): void;
}
export interface NodeInfo {
  title: string;
  description: string;
}
/** What the class of an element says about its kind. */
export const classInfo = (element: Element | undefined): NodeInfo | undefined =>
  (element?.constructor as {info?: NodeInfo} | undefined)?.info;

const none: Ports = {inputs: [], outputs: [], ui: true};
const elements = new Map<string, Signal<LiveNode | undefined>>();
const ports = new Map<string, ReadonlySignal<Ports>>();
const live = new Map<string, Signal<unknown>>();

function elementSignal(id: string) {
  if (!elements.has(id)) elements.set(id, signal(undefined));
  return elements.get(id)!;
}
/** The element of a node now. It is replaced when the code of its kind changes. */
export const elementOf = (id: string) => elementSignal(id).value;

export function portsSignal(id: string): ReadonlySignal<Ports> {
  if (!ports.has(id)) ports.set(id, signal(none));
  return ports.get(id)!;
}
/** For what looks like a node, and runs nothing. */
export const providePorts = (id: string, of: ReadonlySignal<Ports>) => ports.set(id, of);
export const findPort = (id: string, side: Side, name: string): Port | undefined => {
  const all = portsSignal(id).value;
  return (side === 'in' ? all.inputs : all.outputs).find((port) => port.name === name);
};

const liveKey = (id: string, port: string) => `${id} ${port}`;
/** The value an input has now. Images are the live canvas itself. */
export function liveSignal(id: string, port: string): Signal<unknown> {
  const key = liveKey(id, port);
  if (!live.has(key)) live.set(key, signal(elementSignal(id).peek()?.values?.[port]));
  return live.get(key)!;
}

// Values can arrive hundreds of times a second; show them 15 times a second.
const arrived = new Map<string, unknown>();
let flushTimer = 0;
/** Counts flushes that brought images: thumbnails redraw even though the canvas is the same object. */
export const imageTick = signal(0);
function flush() {
  flushTimer = 0;
  let images = false;
  for (const [key, value] of arrived) {
    const target = live.get(key);
    if (!target) continue;
    if (value instanceof HTMLElement) images = true;
    target.value = value;
  }
  arrived.clear();
  if (images) imageTick.value++;
}

export interface NodeEvents {
  persist(attribute: string, text: string | null): void;
  error(error: unknown): void;
}

export function register(id: string, element: LiveNode, events: NodeEvents): () => void {
  const current = elementSignal(id);
  current.value = element;
  const readPorts = async () => {
    const found = await portsOf(element);
    if (current.peek() !== element) return;
    (portsSignal(id) as Signal<Ports>).value = {
      inputs: Object.values(found.inputs) as Port[],
      outputs: Object.values(found.outputs) as Port[],
      ui: (element.constructor as {ui?: boolean}).ui !== false,
    };
    const values = element.values ?? {};
    for (const port of Object.keys(found.inputs)) {
      if (values[port] !== undefined) liveSignal(id, port).value = values[port];
    }
  };
  const aborter = new AbortController();
  /** Events of the element itself, not of one nested in it. */
  const listen = (name: string, handle: (detail: any) => void) =>
    element.addEventListener(
      name,
      (event) => event.target === element && handle((event as CustomEvent).detail),
      {
        signal: aborter.signal,
      }
    );
  listen('mm-ready', readPorts);
  listen('mm-ports', readPorts);
  listen('mm-error', events.error);
  listen('mm-receive', ({name, value}) => {
    arrived.set(liveKey(id, name), value);
    flushTimer ||= window.setTimeout(flush, 66);
  });
  listen('mm-persist', ({name, attribute, text}) => {
    // A value still waiting to be shown is older than this one
    arrived.delete(liveKey(id, name));
    events.persist(attribute, text);
    liveSignal(id, name).value = element.values?.[name];
  });

  if (!element.receive && !element.localName.startsWith('mm-')) {
    // A plain control, or another library's element: ready once defined
    const tag = element.localName;
    if (tag.includes('-')) customElements.whenDefined(tag).then(readPorts);
    else readPorts();
  }
  return () => {
    aborter.abort();
    if (current.peek() !== element) return;
    current.value = undefined;
    elements.delete(id);
    ports.delete(id);
    for (const key of live.keys()) if (key.startsWith(liveKey(id, ''))) live.delete(key);
  };
}

/** Sends a value to an input by hand, as if a wire had brought it. */
export function sendTo(id: string, port: Port, value?: unknown) {
  const element = elementSignal(id).peek();
  if (element) deliver(element, port, value);
}

// --- which ports fit together (the rules of 2012)

export function fits(from: string, to: string): boolean {
  const [out, into] = [baseType(from), baseType(to)];
  if (into === 'bang' || into === 'all' || out === 'all') return true;
  if (isNumeric(out) && (isNumeric(into) || into === 'string')) return true;
  if (['string', 'data'].includes(out) && ['string', 'data', 'color'].includes(into)) return true;
  if (out === 'color' && into === 'string') return true;
  return out === into;
}
