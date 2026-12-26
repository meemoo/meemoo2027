// The document and its history. `doc` is all that gets saved; it is immutable,
// and it only changes through edit(), beginGesture(), undo() and redo().
import {batch, computed, signal} from '@preact/signals';
import {emptyDoc, hiddenBy, type Doc} from '../model/doc.ts';
import {tidyGroups} from '../model/edits.ts';
import {apply, diff, type Patch} from '../model/patch.ts';

export const doc = signal<Doc>(emptyDoc());

// --- history: each step remembers the documents around it, and undoing one
// takes back only what it changed

interface Step {
  before: Doc;
  after: Doc;
}
const past = signal<Step[]>([]);
const future = signal<Step[]>([]);
export const canUndo = computed(() => past.value.length > 0);
export const canRedo = computed(() => future.value.length > 0);
let lastKey = '';
let lastTime = 0;

function record(step: Step) {
  past.value = [...past.peek().slice(-199), step];
  future.value = [];
}

/**
 * Changes the document as one undoable step. Steps with the same `key` in
 * quick succession (a slider moving) become one.
 */
export function edit(change: (doc: Doc) => Doc, key = '') {
  const before = doc.peek();
  const after = change(before);
  if (after === before) return;
  const now = Date.now();
  const last = past.peek().at(-1);
  const joins = key !== '' && key === lastKey && now - lastTime < 1000 && last?.after === before;
  batch(() => {
    if (joins) past.value = [...past.peek().slice(0, -1), {before: last.before, after}];
    else record({before, after});
    future.value = [];
    doc.value = after;
  });
  lastKey = key;
  lastTime = now;
}

/**
 * For drags: shows changes at once, and records one step at the end. Only the
 * differences are applied, so others can go on editing meanwhile.
 */
export function beginGesture() {
  const before = doc.peek();
  let shown = before;
  const show = (change: (before: Doc) => Doc) => {
    const next = change(before);
    doc.value = apply(doc.peek(), diff(shown, next));
    shown = next;
  };
  return {
    before,
    show,
    commit() {
      if (shown !== before) record({before, after: shown});
      lastKey = '';
    },
    cancel: () => show((original) => original),
  };
}

function step(from: typeof past, to: typeof past, change: (step: Step) => Patch) {
  const last = from.peek().at(-1);
  if (!last) return;
  batch(() => {
    from.value = from.peek().slice(0, -1);
    to.value = [...to.peek(), last];
    doc.value = tidyGroups(apply(doc.peek(), change(last)));
  });
  lastKey = '';
}
export const undo = () => step(past, future, ({before, after}) => diff(after, before));
export const redo = () => step(future, past, ({before, after}) => diff(before, after));

// --- whole documents

/** Others edit the same document, and it is always saved. */
export const shared = signal(false);
const savedDoc = signal<Doc>(doc.peek());
export const isDirty = computed(() => !shared.value && doc.value !== savedDoc.value);
/** Saving takes a while: `saved` is what was saved, not what it has become since. */
export const markSaved = (saved = doc.peek()) => (savedDoc.value = saved);
/** Opened again with changes that were never saved. */
export const markUnsaved = () => (savedDoc.value = emptyDoc());

/** Starts over with another document, without a history. */
export function replaceDoc(next: Doc) {
  batch(() => {
    doc.value = savedDoc.value = next;
    past.value = [];
    future.value = [];
  });
}

/** True while a change by someone else goes in: our own automatic steps wait. */
export let receiving = false;
export function receive(next: Doc) {
  receiving = true;
  doc.value = next;
  receiving = false;
}

// --- lookups that keep views cheap

export const nodeById = computed(() => new Map(doc.value.nodes.map((node) => [node.id, node])));
export const groupById = computed(() => new Map(doc.value.groups.map((group) => [group.id, group])));
/** Item id → the collapsed group that hides it. */
export const hidden = computed(() => {
  const result = new Map<string, string>();
  for (const item of [...doc.value.nodes, ...doc.value.groups]) {
    const by = hiddenBy(doc.value, item);
    if (by) result.set(item.id, by.id);
  }
  return result;
});
