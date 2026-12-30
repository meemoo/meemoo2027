// Which app is open, where it is from, and where it is saved. An app is only text
// here: it is never parsed, let alone run.
import {signal} from '@preact/signals';
import type {Media} from '../bridge.ts';
import {go} from './address.ts';
import {admit, app, canUseMedia, say, start} from './frame.ts';
import {readApp, removeApp, writeApp} from './savedApps.ts';

/** Where the open app came from, or was last saved. */
export type Origin = {kind: 'local'; key: string} | {kind: 'gist'; id: string; owner?: string; file?: string};
export const origin = signal<Origin | null>(null);
const currentKey = () => (origin.value?.kind === 'local' ? origin.value.key : null);
export const isCurrent = (key: string) => currentKey() === key;

let allowed: Media[] = [];
/** Asked once for each app that is opened. */
let refused = false;

let turn = 0;
/** Before a wait for an app: says afterwards whether it is still the last one asked for. */
export function takeTurn(): () => boolean {
  const mine = ++turn;
  return () => mine === turn;
}

let opened = 0;
/** Before a wait that is about the open app: says afterwards whether it still is that one. */
export function watchApp(): () => boolean {
  const mine = opened;
  return () => mine === opened;
}

export function openApp(next: Parameters<typeof start>[0], from: Origin | null = null) {
  turn++;
  opened++;
  origin.value = from;
  chosenName = null;
  allowed = [];
  refused = false;
  start(next);
}

/** Asks before work is lost. */
export const mayReplace = () =>
  !app.peek().unsaved || window.confirm('Leave this app? Changes are not saved.');

export function openNew() {
  openApp({text: ''});
  go('new');
}
/** Opens what someone chose from their disk, or a page handed over: that is nowhere else, so it counts as unsaved. */
export function openText(text: string, unsaved = false) {
  openApp({text, unsaved});
  go('new');
}

// --- saving

const toKey = (text: string) => text.trim().toLowerCase().replace(/\s+/g, '-');
/** The name a person agreed to, for the save that follows. */
let chosenName: string | null = null;

export function chooseName(name: string, title: string, copy: boolean): string | null {
  let key = name;
  if (copy) key = toKey(window.prompt('Save a copy as', `${name || toKey(title)}-copy`) ?? '');
  else if (!key) {
    const suggestion =
      title && title !== 'Untitled' ? toKey(title) : `app-${new Date().toISOString().slice(0, 10)}`;
    key = toKey(window.prompt('Save as', suggestion) ?? '');
  }
  if (!key) return null;
  const isItself = !copy && isCurrent(key);
  if (!isItself && readApp(key) !== null && !window.confirm(`“${key}” is already saved here. Replace it?`))
    return null;
  return (chosenName = key);
}

export function save(name: string, html: string): boolean {
  if (!name || !html || (name !== chosenName && !isCurrent(name))) return false;
  chosenName = null;
  try {
    writeApp(name, html);
  } catch {
    say('Not saved: this browser’s storage is full. Download it as HTML instead.');
    return false;
  }
  origin.value = {kind: 'local', key: name};
  go(`local/${encodeURIComponent(name)}`);
  say(`Saved “${name}” in this browser`);
  return true;
}

export function deleteApp(key: string) {
  if (!window.confirm(`Delete “${key}” from this browser?`)) return;
  removeApp(key);
  if (isCurrent(key)) origin.value = null;
}

// --- camera and microphone

/** The browser remembers a yes for the whole site; here every app has to ask. */
export async function allowMedia(media: Media[]): Promise<boolean> {
  const wanted = media.filter((item) => !allowed.includes(item));
  if (!wanted.length) return media.length > 0;
  if (!canUseMedia) {
    say('The camera and microphone don’t work at this address');
    return false;
  }
  const name = app.peek().title || 'This app';
  if (refused || !window.confirm(`“${name}” wants to use your ${wanted.join(' and ')}. Allow it?`)) {
    refused = true;
    say(`No ${wanted.join(' or ')}: reload the page to be asked again`);
    return false;
  }
  allowed = [...allowed, ...wanted];
  return admit(allowed);
}
