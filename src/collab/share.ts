// Keeps the document and a shared object the same, in both directions. Made
// for `embed`; anything with watch() and change()
// will do.
import {effect} from '@preact/signals';
import {emptyDoc, useRandomIds, type Doc} from '../model/doc.ts';
import {diff} from '../model/patch.ts';
import {load} from '../state/commands.ts';
import {doc, receive, shared} from '../state/document.ts';
import {say} from '../state/view.ts';
import {leftOut} from './leftOut.ts';
import {mended, read, write, type Shared} from './state.ts';

export interface SharedState {
  watch(watcher: (state: Shared) => void): () => void;
  change(change: (draft: Shared) => void): Promise<void>;
}

/** The shared object as it is, and wires that came without a node to go to: those are mended away. */
let last: Shared = {};
const lost = new Map<string, string[]>();
export const notShown = () => ({...Object.fromEntries(lost), ...leftOut(last)});

/** While someone drags, send a few steps a second. */
const pace = 120;

export function share(state: SharedState) {
  useRandomIds();
  /** The document as the shared object has it, our own changes included. */
  let known: Doc | null = null;
  let timer = 0;

  const push = () => {
    clearTimeout(timer);
    timer = 0;
    if (!known) return;
    const now = doc.peek();
    const patch = diff(known, now);
    if (!patch.length) return;
    known = now;
    // Refused, it is taken back: the state arrives again without it
    state.change((draft) => write(draft, patch)).catch((error) => say(`Not shared: ${error.message}`));
  };

  state.watch((value) => {
    last = value;
    for (const key of lost.keys()) if (key in value) lost.delete(key);
    // One that was there before lost its node to someone who removed that
    const before = new Set(known?.wires.map((wire) => `wire:${wire.id}`));
    for (const [key, messages] of Object.entries(leftOut(value)))
      if (key.startsWith('wire:') && !before.has(key)) lost.set(key, messages);
    if (!known) {
      known = read(value, emptyDoc());
      load(mended(known));
      // From here on, opening another app is a step like any other
      shared.value = true;
      return;
    }
    // Ours first: what differs from `known` is what we changed since. This
    // calls the watcher again, with both changes in it.
    if (diff(known, doc.peek()).length) {
      push();
      return;
    }
    const next = read(value, known);
    if (next === known) return;
    known = next;
    // Mending is a change of ours, so the leftovers go for everyone
    receive(mended(next));
  });

  effect(() => {
    doc.value;
    if (known && doc.peek() !== known) timer ||= window.setTimeout(push, pace);
  });
  window.addEventListener('pagehide', push);
}
