// All that the shell and the frame with the editor say to each other. The frame
// runs code from anyone, so the shell takes every message as if a stranger wrote
// it: what is not in `Asks` can't be had, and what matters is confirmed by a person.
export type Media = 'camera' | 'microphone';

/** Opens an app in a new frame. */
export interface Start {
  /** A saved page or old JSON; empty for a new app. */
  text: string;
  /** The gist or page it is from. */
  parent?: string;
  unsaved?: boolean;
  /** Opens with its lid on, instead of the wiring. */
  lid?: boolean;
  prefs: Record<string, string>;
}

/** From frame to shell: what is asked, and the answer. */
export interface Asks {
  /** For the address bar, the window title and the warning before leaving. */
  state: [{title: string; unsaved: boolean}, void];
  pref: [{key: string; value: string}, void];
  /** Opens another app instead; empty text for a new one. */
  open: [{text: string}, void];
  /** Shows the shell's own list of apps and images, which the frame never sees. */
  apps: [null, void];
  /** The name to save under, after asking the person where needed. */
  name: [{name: string; title: string; copy: boolean}, string | null];
  save: [{name: string; html: string}, boolean];
  /** Makes or updates a public gist, and answers with its address. */
  publish: [{name: string; title: string; html: string}, string | null];
  upload: [{image: Blob}, void];
  /** After a yes the app has a window that may use them, as `window[roomKey]`. */
  media: [{media: Media[]}, boolean];
}
export type Ask = {[K in keyof Asks]: {id: number; kind: K; data: Asks[K][0]}}[keyof Asks];

/** From shell to frame. */
export type Tell =
  | {start: Start}
  | {answer: number; value: unknown}
  | {say: string}
  | {insert: string; name: string}
  | {image: string};

export const ready = 'meemoo-ready';

/** Where an app finds the window with its camera, and what src/door.ts is told: the names of both frames. */
export const roomKey = 'meemooRoom';
export interface Meeting {
  app: string;
  room: string;
}
