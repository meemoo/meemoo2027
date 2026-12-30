// Opening and saving whole apps. The shell does what needs a place to keep them;
// embedded, the document is always saved, and files are opened here.
import {embedImages} from '../export/embed.ts';
import {can} from '../host.ts';
import {emptyDoc, type Doc, type Info} from '../model/doc.ts';
import {toHtml} from '../model/html.ts';
import {isLegacy, openText} from '../model/open.ts';
import {same} from '../model/patch.ts';
import {boxed} from '../model/style.ts';
import {ask} from '../shell.ts';
import {insert, load, setInfo} from '../state/commands.ts';
import {doc, markSaved} from '../state/document.ts';
import {hasDrafts} from '../state/drafts.ts';
import {oldAddress, panel, say} from '../state/view.ts';
import {readAs} from '../util.ts';

/** Asks before an app is replaced that others are using. */
export const mayReplace = () =>
  (!doc.peek().nodes.length && !hasDrafts.peek()) ||
  window.confirm('Replace this app for everyone who has it open?');

/** Opens a saved page or old JSON here; `parent` is the gist or page it is from. */
export function openApp(text: string, parent?: string) {
  // First: it is wanted most when the app doesn't open here
  oldAddress.value =
    parent?.startsWith('https://gist.github.com/') && isLegacy(text)
      ? `https://2012.meemoo.org/#gist/${parent.split('/').at(-1)}`
      : null;
  try {
    const next = openText(text);
    const {parents} = next.info;
    if (parent && !parents.includes(parent)) next.info = {...next.info, parents: [...parents, parent]};
    load(next, isLegacy(text));
  } catch (error) {
    say(`This is not a Meemoo app: ${(error as Error).message}`);
  }
}

/** Opens a file someone chose or dropped. */
export async function openFromDisk(file: File) {
  const text = await readAs(file, 'readAsText');
  try {
    openText(text);
  } catch (error) {
    return say(`This is not a Meemoo app: ${(error as Error).message}`);
  }
  if (can.save) await ask('open', {text});
  else if (mayReplace()) openApp(text);
}

export function newApp() {
  if (can.save) return void ask('open', {text: ''});
  if (!mayReplace()) return;
  load(emptyDoc());
  panel.value = 'library';
}

export const toKey = (text: string) => text.trim().toLowerCase().replace(/\s+/g, '-');

const pageOf = async (saved: Doc) => toHtml(await embedImages(saved));

/** After saving `before`: `change` is saved already, and what else changed meanwhile is not. */
function saved(before: Doc, change: Partial<Info>) {
  const isUnchanged = doc.peek() === before;
  if (!same({...doc.peek().info, ...change}, doc.peek().info)) setInfo(change);
  if (isUnchanged) markSaved();
}

export async function saveApp(copy = false) {
  if (!can.save) return;
  const {url, title} = doc.peek().info;
  const name = await ask('name', {name: url, title, copy});
  if (!name) return;
  const before = doc.peek();
  const change = {url: name, ...(copy && {parents: []})};
  const html = await pageOf({...before, info: {...before.info, ...change}});
  if (await ask('save', {name, html})) saved(before, change);
}

/** Makes a public gist, or updates the one this is from. */
export async function publishApp() {
  const before = doc.peek();
  const {url, title, parents} = before.info;
  const gist = await ask('publish', {name: url, title, html: await pageOf(before)});
  if (gist) saved(before, {parents: parents.includes(gist) ? parents : [...parents, gist]});
}

/** A saved app becomes a collapsed group in this one: the subgraphs of old. */
export function insertAsGroup(text: string, name: string) {
  const part = openText(text);
  const id = 'inserted';
  const wrap = <T extends {group?: string; kind?: string}>(item: T): T =>
    item.kind ? item : {...item, group: item.group ?? id};
  insert(
    {
      ...part,
      nodes: part.nodes.map((node) => ({...node, group: node.group ?? id})),
      groups: [
        {
          id,
          label: part.info.title || name,
          collapsed: true,
          order: 0,
          ports: [],
          lid: true,
          style: boxed(part.info.style),
        },
        ...part.groups.map(wrap),
      ],
    },
    60,
    60
  );
}
