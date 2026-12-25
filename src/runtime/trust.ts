// Whose code may run. The editor's origin can hold a GitHub token, and apps come
// from anyone, so code that arrives with an app waits for a yes. In a widget
// there is nothing to protect: its sandbox has an origin of its own.
import {signal} from '@preact/signals';
import {isWidget, storage} from '../host.ts';
import type {Doc} from '../model/doc.ts';
import {neededSources, type Sources} from '../model/sources.ts';

const readList = (key: string): string[] => JSON.parse(storage.getItem(key) ?? '[]');

// --- nodes written in an app: by their exact text

const codeKey = 'meemoo.trusted-code';
const trusted = signal<ReadonlySet<string>>(new Set(readList(codeKey)));

/** The code of a node, and of the app's own nodes it imports. */
const textsOf = (sources: Sources, tag: string) => neededSources(sources, [tag]).map((name) => sources[name]);

export const isTrusted = (sources: Sources, tag: string) =>
  isWidget || textsOf(sources, tag).every((text) => trusted.value.has(text));

/** For exactly this code, which someone typed here. */
export function trustText(...texts: string[]) {
  trusted.value = new Set([...trusted.peek(), ...texts]);
  try {
    storage.setItem(codeKey, JSON.stringify([...trusted.peek()].slice(-100)));
  } catch {
    // No room: it holds for this visit
  }
}
/** For a node someone agreed to run, with what it imports. */
export const trustNode = (sources: Sources, tag: string) => trustText(...textsOf(sources, tag));

/** Code of this app that nobody here agreed to: tags of its own nodes, and addresses of modules. */
export function untrustedIn({nodes, sources}: Doc): string[] {
  const tags = new Set(nodes.map((node) => node.tag));
  const own = neededSources(sources, tags).filter((tag) => !isTrusted(sources, tag));
  const elsewhere = nodes.map((node) => node.attrs['data-module']).filter((url) => url && !mayImport(url));
  return [...own, ...new Set(elsewhere)];
}

// --- element modules from other sites: by site

const sitesKey = 'meemoo.trusted';
const refused = new Set<string>();

export function mayImport(url: string): boolean {
  if (!URL.canParse(url, location.href)) return false;
  const {origin, protocol} = new URL(url, location.href);
  if (origin === location.origin) return true;
  if (protocol !== 'https:' || refused.has(origin)) return false;
  const sites = readList(sitesKey);
  if (sites.includes(origin)) return true;
  const question = `This app uses an element from ${origin}.\n\nIt can do anything you can do here. Run code from ${origin}?`;
  if (!window.confirm(question)) {
    refused.add(origin);
    return false;
  }
  storage.setItem(sitesKey, JSON.stringify([...sites, origin]));
  return true;
}
