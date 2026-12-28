// The editor inside a page of someone else's, for people who edit one app together:
// docs/embedding.md. That page brings the shared document; it needs nothing of
// Meemoo's shell. Only this file is meant to be imported from outside.
import type {Media} from './bridge.ts';
import type {Presence} from './collab/people.ts';
import type {SharedState} from './collab/share.ts';
import {can, outside} from './host.ts';
import {guardMedia} from './media.ts';

export type {Media, Presence, SharedState};

/** A box in the app menu to write to someone outside, with what is selected. */
export interface Note {
  title: string;
  hint: string;
  send(note: {note: string; selected: string[]}): Promise<void>;
}

export interface Around {
  /** The document, as docs/embedding.md describes it. */
  state: SharedState;
  /** Where the others point, and what they have selected. */
  presence?: Presence;
  /** What this app may use, and how to ask for more. Without it the browser alone decides. */
  media?: {allowed: Media[]; request(media: Media[]): void};
  note?: Note;
  /** What this page's sandbox allows, if it has one. */
  can?: {popUp?: boolean; download?: boolean; showPages?: boolean};
}

/** Fills the page with the editor; the answer is for scripts, about what is on screen. */
export async function embed(around: Around) {
  Object.assign(can, around.can, {save: false});
  outside.note = around.note ?? null;
  const {media} = around;
  if (media)
    guardMedia(async (wanted) => {
      if (wanted.every((item) => media.allowed.includes(item))) return window;
      media.request(wanted);
      return null;
    });
  return (await import('./embedded.tsx')).start(around.state, around.presence);
}
export type Embedded = Awaited<ReturnType<typeof embed>>;
