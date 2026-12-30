// The address of the open app: /example/…, /local/…, /gist/…, /view-source?url=… or /new. The server
// answers all of them with index.html (netlify.toml). A build for any folder can't
// count on that, and has them after a `#`.
import {appPrefix} from '../origins.ts';
import {safeDecode} from '../util.ts';

/** Where the editor is. Once: in a folder it is told from the address, which changes. */
const root = new URL(import.meta.env.BASE_URL, location.href);
export const fileOf = (name: string) => new URL(name, root);
export const addressOf = (path: string) => root.href + appPrefix + path;

/** Until 2027 all came after a `#`, and such links are all over the web. A screw makes them still: they work at any editor. */
function modernize() {
  const [, old] = location.hash.match(/^#(new|view-source\?.*|(?:example|local|gist)\/.*)$/) ?? [];
  if (!old || appPrefix) return;
  if (old.startsWith('view-source')) {
    const url = new URL(old, root).searchParams.get('url') ?? '';
    return history.replaceState(null, '', addressOf(viewSource(url)));
  }
  const now = new URL(root);
  // Not as text: a `?token=` in there would become a real one
  now.pathname += old;
  history.replaceState(null, '', now);
}
/** The address of a page, if the app in it is asked for. */
function pageAsked(): string | null {
  const {pathname, searchParams} = new URL(appPrefix ? location.hash.slice(1) : location.href, root);
  return pathname === `${root.pathname}view-source` ? searchParams.get('url') : null;
}
/** An address stays readable in another one. */
const viewSource = (url: string) =>
  `view-source?url=${encodeURIComponent(url).replace(/%3A/g, ':').replace(/%2F/g, '/')}`;
/** Without what the login page or a link may add. */
export function here() {
  const url = appPrefix ? null : pageAsked();
  return url === null
    ? location.origin + location.pathname + location.hash
    : addressOf(viewSource(url)) + location.hash;
}

/** What is open; null until the first app, as an address without a name asks for one too. */
let shown: string | null = null;

/** Changes the address without opening anything. `instead` of the one there is, when that only spells it otherwise. */
export function go(path: string, instead = false) {
  shown = addressOf(path);
  if (here() === shown) return;
  if (instead) history.replaceState(null, '', shown);
  else history.pushState(null, '', shown);
}

/** What the address asks for, if that is not what is open. */
export function requested(): {kind: string; name: string} | null {
  modernize();
  if (here() === shown) return null;
  // A saved page opens "#page": that works at any editor, in a folder too
  if (location.hash === '#page') return {kind: 'page', name: ''};
  const url = pageAsked();
  if (url !== null) return {kind: 'view-source', name: url};
  const asked = appPrefix ? location.hash.slice(1) : location.pathname.slice(root.pathname.length);
  const [, kind = '', name = ''] = asked.match(/^(\w+)(?:\/(.*?))?\/?$/) ?? [];
  return {kind, name: safeDecode(name)};
}
/** The request is dealt with: opened, or refused. */
export const settle = () => (shown = here());
export const refuse = () => history.replaceState(null, '', shown ?? root.href);
export const isFirst = () => shown === null;
