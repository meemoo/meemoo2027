// What the editor in a frame and the page around it say to each other, and the
// editor's side of it. docs/embedding.md is for whoever writes the other side.
//
// The code of an app runs in here and can send and read all of this. So nothing in it
// may be secret from the app, and the other side takes every message as a stranger's.
import type {Media} from './bridge.ts';
import type {Person, Presence} from './collab/people.ts';
import type {SharedState} from './collab/share.ts';
import type {Shared} from './collab/state.ts';
import type {Around, Note} from './embed.ts';

/** Changes with the messages, when an older page around it would not understand them. */
export const version = 1;

/** Sets what is at a path of keys, or without a value removes it. */
export interface Op {
  path: string[];
  value?: unknown;
}

/** From the frame. Those with an `id` get an answer. */
export type Said =
  | {kind: 'ready'; version: number}
  /** All of them or none. */
  | {kind: 'change'; id: number; ops: Op[]}
  | {kind: 'note'; id: number; note: string; selected: string[]}
  /** What it shows the others: a pointer, a selection. */
  | {kind: 'presence'; value: unknown}
  /** The app wants these. After a yes, load the frame again with the right to them. */
  | {kind: 'media'; media: Media[]}
  /** What `run` came to. */
  | {kind: 'answer'; id: string | number; value?: unknown; error?: string};

/** To the frame: `start` once it is ready, then the document and the others. */
export type Heard =
  | ({kind: 'start'; media?: Media[]; note?: Omit<Note, 'send'>} & Pick<Around, 'can'>)
  /** `revision` goes up by one or more with every change of the document. */
  | {kind: 'state'; value: Shared; revision: number}
  /** Of a change, the first revision with it, or why there is none. Of a note, `error` or nothing. */
  | {kind: 'done'; id: number; revision?: number; error?: string}
  | {kind: 'people'; people: Person[]}
  /** The body of an async function, where `meemoo` is what `embed` answers. */
  | {kind: 'run'; id: string | number; code: string};

const mark = 'embed';
/** To whoever has this frame: an app can't change that, and it knows the document already. */
const post = (message: Said) => window.parent.postMessage({meemoo: mark, ...message}, '*');

type Kind = Heard['kind'];
type Hears = {[K in Kind]?: (message: Extract<Heard, {kind: K}>) => void};
const hears: Hears = {};

/** Says that it is there, and waits for how to start. */
export const listen = () =>
  new Promise<Extract<Heard, {kind: 'start'}>>((resolve) => {
    hears.start = (message) => {
      delete hears.start;
      resolve(message);
    };
    window.addEventListener('message', ({source, data}) => {
      if (source !== window.parent || data?.meemoo !== mark || !Object.hasOwn(hears, data.kind)) return;
      hears[data.kind as Kind]?.(data);
    });
    post({kind: 'ready', version});
  });

let count = 0;
const waiting = new Map<number, {done(revision?: number): void; failed(error: Error): void}>();
hears.done = ({id, revision, error}) => {
  const item = waiting.get(id);
  waiting.delete(id);
  if (error === undefined) item?.done(revision);
  else item?.failed(new Error(error));
};

// --- the document: theirs, with what we changed since on top

const isObject = (value: unknown): value is Shared =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What changed, as deep as it goes, so that two people's changes of one node both hold. */
function compare(before: Shared, after: Shared, path: string[] = [], ops: Op[] = []): Op[] {
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const [a, b, at] = [before[key], after[key], [...path, key]];
    if (b === undefined) {
      if (key in before) ops.push({path: at});
    } else if (isObject(a) && isObject(b)) compare(a, b, at, ops);
    else if (JSON.stringify(a) !== JSON.stringify(b)) ops.push({path: at, value: b});
  }
  return ops;
}

/** With one change; the same object if what it changes is gone. */
function changed(shared: Shared, {path: [key, ...path], value}: Op): Shared {
  if (path.length) {
    const inner = shared[key];
    return isObject(inner) ? {...shared, [key]: changed(inner, {path, value})} : shared;
  }
  const {[key]: _, ...rest} = shared;
  return value === undefined ? rest : {...shared, [key]: value};
}

interface Step {
  ops: Op[];
  /** The first revision that has it, once we know. */
  revision?: number;
}
let theirs: Shared | null = null;
let revision = 0;
let steps: Step[] = [];
let shown: Shared | null = null;
const watchers = new Set<(state: Shared) => void>();

function show() {
  if (!theirs) return;
  steps = steps.filter((step) => step.revision === undefined || step.revision > revision);
  shown = steps.flatMap((step) => step.ops).reduce(changed, theirs);
  for (const watcher of watchers) watcher(shown);
}
hears.state = (message) => {
  theirs = message.value;
  revision = message.revision;
  show();
};

const state: SharedState = {
  watch(watcher) {
    watchers.add(watcher);
    if (shown) watcher(shown);
    return () => void watchers.delete(watcher);
  },
  async change(change) {
    if (!shown) throw new Error('there is no document yet');
    const draft = structuredClone(shown);
    change(draft);
    const ops = compare(shown, draft);
    if (!ops.length) return;
    const step: Step = {ops};
    const id = ++count;
    const settled = new Promise<void>((resolve, reject) =>
      waiting.set(id, {
        done(at = revision) {
          step.revision = at;
          show();
          resolve();
        },
        failed(error) {
          steps = steps.filter((other) => other !== step);
          show();
          reject(error);
        },
      })
    );
    steps.push(step);
    // Before anyone sees it: who watches may change more
    post({kind: 'change', id, ops});
    show();
    return settled;
  },
};

// --- the others

/** Pointers go out this often at most. */
const pace = 100;
let people: Person[] | null = null;
const lookers = new Set<(people: readonly Person[]) => void>();
hears.people = (message) => {
  people = message.people;
  for (const looker of lookers) looker(people);
};
let mine: unknown = null;
let timer = 0;
let last = 0;
const presence: Presence = {
  watch(looker) {
    lookers.add(looker);
    if (people) looker(people);
    return () => void lookers.delete(looker);
  },
  set(value) {
    mine = value;
    timer ||= window.setTimeout(
      () => {
        timer = 0;
        last = Date.now();
        post({kind: 'presence', value: mine});
      },
      Math.max(0, last + pace - Date.now())
    );
  },
};

// --- all else

const send: Note['send'] = ({note, selected}) =>
  new Promise((resolve, reject) => {
    const id = ++count;
    waiting.set(id, {done: () => resolve(), failed: reject});
    post({kind: 'note', id, note, selected});
  });

const askMedia = (media: Media[]) => post({kind: 'media', media: [...new Set(media)]});

const AsyncFunction = (async () => {}).constructor as new (code: string) => () => Promise<unknown>;
/** From when on the code of the page around it can run; what came before does then. */
let runs = () => {};
const running = new Promise<void>((resolve) => (runs = resolve));
hears.run = async ({id, code}) => {
  await running;
  try {
    const json = JSON.stringify(await new AsyncFunction(code)());
    post({kind: 'answer', id, ...(json !== undefined && {value: JSON.parse(json)})});
  } catch (error) {
    // Only Chrome has the message in the stack
    const stack = error instanceof Error ? (error.stack ?? '') : '';
    post({kind: 'answer', id, error: stack.includes(String(error)) ? stack : `${error}\n${stack}`});
  }
};

export const around = {state, presence, send, askMedia, runs: () => runs()};
