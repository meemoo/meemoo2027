// Opening and saving whole apps, with the questions that go with it.
import {computed, signal} from '@preact/signals';
import {theme} from '../../themes/index.ts';
import {go} from '../address.ts';
import {embedImages} from '../export/embed.ts';
import {emptyDoc, type Doc, type Info} from '../model/doc.ts';
import {toHtml} from '../model/html.ts';
import {isLegacy, openText} from '../model/open.ts';
import {same} from '../model/patch.ts';
import {load, setInfo} from '../state/commands.ts';
import {doc, isDirty, markSaved, shared} from '../state/document.ts';
import {panel, say} from '../state/view.ts';
import {readAs} from '../util.ts';
import {readApp, removeApp, writeApp} from './savedApps.ts';

/** Where the open app came from, or was last saved. */
export type Origin = {kind: 'local'; key: string} | {kind: 'gist'; id: string; owner?: string; file?: string};
export const origin = signal<Origin | null>(null);
/** The key it has in this browser, if that is where it is from. */
export const currentKey = computed(() => (origin.value?.kind === 'local' ? origin.value.key : null));

export function openDoc(next: Doc, from: Origin | null = null, arrange = false) {
  origin.value = from;
  load(next, arrange);
}

/** Asks before an app is replaced that would be lost, or that others are using. */
export function mayReplace(): boolean {
  if (!doc.peek().nodes.length) return true;
  if (shared.peek()) return window.confirm('Replace this app for everyone who has it open?');
  return !isDirty.peek() || window.confirm('Leave this app? Changes are not saved.');
}

/** Opens a saved page or old JSON. Returns false, and says so, if it isn't one. */
export function openApp(text: string, from: Origin | null = null): boolean {
  try {
    openDoc(openText(text), from, isLegacy(text));
    return true;
  } catch (error) {
    say(`This is not a Meemoo app: ${(error as Error).message}`);
    return false;
  }
}

/** Opens a file someone chose or dropped. */
export async function openFromDisk(file: File) {
  const text = await readAs(file, 'readAsText');
  if (mayReplace() && openApp(text)) go('new');
}

export const newApp = () => {
  if (!mayReplace()) return;
  openDoc(emptyDoc());
  go('new');
  panel.value = 'library';
};

export const toKey = (text: string) => text.trim().toLowerCase().replace(/\s+/g, '-');

/** Saves under the app's name, or asks for one. The app is only renamed once it is saved. */
export async function saveApp(as?: Partial<Info>) {
  let key = as?.url ?? doc.peek().info.url;
  if (!key) {
    const {title} = doc.peek().info;
    const suggestion =
      title && title !== 'Untitled' ? toKey(title) : `app-${new Date().toISOString().slice(0, 10)}`;
    key = toKey(window.prompt('Save as', suggestion) ?? '');
    if (!key) return;
  }
  const isItself = !as && key === currentKey.peek();
  if (!isItself && readApp(key) !== null && !window.confirm(`“${key}” is already saved here. Replace it?`))
    return;
  const before = doc.peek();
  const info = {...before.info, ...as, url: key};
  try {
    writeApp(key, toHtml({...(await embedImages(before)), info}, {'data-theme': theme.peek().id}));
  } catch {
    say('Not saved: this browser’s storage is full. Download it as HTML instead.');
    return;
  }
  // The new name is a change that is saved already; what else changed meanwhile is not
  const isUnchanged = doc.peek() === before;
  if (!same(info, doc.peek().info)) setInfo(info);
  if (isUnchanged) markSaved();
  origin.value = {kind: 'local', key};
  go(`local/${encodeURIComponent(key)}`);
  say(`Saved “${key}” in this browser`);
}

export async function saveCopy() {
  const {url, title} = doc.peek().info;
  const key = toKey(window.prompt('Save a copy as', `${url || toKey(title)}-copy`) ?? '');
  if (!key) return;
  await saveApp({url: key, parents: []});
}

export function deleteApp(key: string) {
  if (!window.confirm(`Delete “${key}” from this browser?`)) return;
  removeApp(key);
  if (currentKey.peek() === key) origin.value = null;
}
