// Public apps are GitHub gists. New ones hold the app's markup
// (<name>.meemoo.html); older ones JSON (<name>.meemoo.json). Both open.
import {computed, signal} from '@preact/signals';
import {theme} from '../../themes/index.ts';
import {go} from '../address.ts';
import {embedImages} from '../export/embed.ts';
import {storage} from '../host.ts';
import {emptyDoc, type Doc} from '../model/doc.ts';
import {toHtml} from '../model/html.ts';
import {isLegacy, openText} from '../model/open.ts';
import {setInfo} from '../state/commands.ts';
import {doc, markSaved} from '../state/document.ts';
import {say} from '../state/view.ts';
import {safeDecode} from '../util.ts';
import {mayReplace, openDoc, origin} from './apps.ts';

const api = 'https://api.github.com';
const loginPage = 'https://auth.meemoo.org/login';
const tokenKey = 'meemoo_gist_token';

interface GistFile {
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}
interface Gist {
  id: string;
  html_url: string;
  description: string | null;
  updated_at: string;
  owner?: {login: string};
  files: Record<string, GistFile | null>;
}
export interface PublicApp {
  id: string;
  name: string;
  title: string;
}

const token = signal(storage.getItem(tokenKey));
const user = signal<string | null>(null);
export const loggedIn = computed(() => Boolean(token.value));
export const publicApps = signal<PublicApp[] | null>(null);
/** The open app's gist, if it is this person's to change. */
const ownGist = computed(() => {
  const from = origin.value;
  return from?.kind === 'gist' && user.value && from.owner === user.value ? from : null;
});
export const ownsGist = computed(() => ownGist.value !== null);

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(api + path, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      ...(options.body ? {'Content-Type': 'application/json'} : {}),
      ...(token.peek() ? {Authorization: `token ${token.peek()}`} : {}),
    },
  });
  if (response.ok) return response.json();
  if (response.status === 401) logout();
  const reasons: Record<number, string> = {
    401: 'please log in again',
    403: 'GitHub’s limit is reached, or access is denied',
    404: 'there is no such gist',
  };
  throw new Error(reasons[response.status] ?? `GitHub answered ${response.status}`);
}

const askedKey = 'meemoo.login';
export function login() {
  sessionStorage.setItem(askedKey, 'yes');
  location.assign(`${loginPage}?redirect=${encodeURIComponent(location.href)}`);
}

export function logout() {
  storage.removeItem(tokenKey);
  token.value = null;
  user.value = null;
  publicApps.value = null;
}

/** Takes the token the login page adds to the address, and hides it again. */
export function finishLogin(): boolean {
  const params = new URLSearchParams(location.search);
  const received = params.get('token');
  if (!received) return false;
  params.delete('token');
  const query = params.size ? `?${params}` : '';
  history.replaceState(null, '', location.pathname + query + location.hash);
  // Not asked for: a link that would log someone into another account
  if (!sessionStorage.getItem(askedKey)) return false;
  sessionStorage.removeItem(askedKey);
  storage.setItem(tokenKey, received);
  token.value = received;
  return true;
}

export async function loadAccount() {
  if (!token.peek() || user.peek()) return;
  try {
    user.value = (await request<{login: string}>('/user')).login;
    const gists: Gist[] = [];
    for (let page = 1; page <= 10; page++) {
      const batch = await request<Gist[]>(`/gists?per_page=100&page=${page}`);
      gists.push(...batch);
      if (batch.length < 100) break;
    }
    publicApps.value = gists
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .flatMap((gist) => {
        const file = appFile(gist);
        if (!file) return [];
        // Saving adds " – https://app.meemoo.org/#gist/<id>"
        const title = (gist.description ?? '').replace(/\s+–\s+https?:\/\/\S+$/, '');
        return [
          {
            id: gist.id,
            title,
            name: safeDecode(file.replace(/\.meemoo\.(html|json)$/, '')),
          },
        ];
      });
  } catch (error) {
    say(`Could not list public apps: ${(error as Error).message}`);
  }
}

const appFile = (gist: Gist) =>
  Object.keys(gist.files).find((name) => name.endsWith('.meemoo.html')) ??
  Object.keys(gist.files).find((name) => name.endsWith('.meemoo.json'));

const gistIdOf = (address: string) =>
  address
    .trim()
    .replace(/[/#?]+$/, '')
    .split('/')
    .at(-1)!;

export async function openGist(address: string) {
  const id = gistIdOf(address);
  if (!/^[0-9a-f]+$/i.test(id)) return say('That is not a gist address');
  const before = doc.peek();
  try {
    const gist = await request<Gist>(`/gists/${id}`);
    // Gists by hand may have any file name
    const file = gist.files[appFile(gist) ?? Object.keys(gist.files)[0]];
    const text = file?.truncated && file.raw_url ? await (await fetch(file.raw_url)).text() : file?.content;
    // Meanwhile someone went on working
    if (doc.peek() !== before && !mayReplace()) return;
    const app: Doc = openText(text ?? '');
    const {parents} = app.info;
    openDoc(
      {
        ...app,
        info: {
          ...app.info,
          parents: parents.includes(gist.html_url) ? parents : [...parents, gist.html_url],
        },
      },
      {kind: 'gist', id, owner: gist.owner?.login, file: appFile(gist)},
      isLegacy(text ?? '')
    );
    go(`gist/${id}`);
  } catch (error) {
    if (!doc.peek().nodes.length) openDoc(emptyDoc());
    say(`Could not open the gist: ${(error as Error).message}`);
  }
}

/** Makes a public gist, or updates the open one if it is this person's. */
export async function saveGist() {
  if (!token.peek()) return login();
  const saved = doc.peek();
  const {info} = saved;
  const name = encodeURIComponent(info.url || 'untitled');
  const address = (id: string) => `${location.origin}${location.pathname}#gist/${id}`;
  const own = ownGist.peek();
  const description = info.title + (own ? ` – ${address(own.id)}` : '');
  const content = toHtml(await embedImages(saved), {'data-theme': theme.peek().id}) + '\n';
  try {
    const file = `${name}.meemoo.html`;
    const files: Record<string, {content: string} | null> = {[file]: {content}};
    // A new name replaces the file; the old JSON of 2012 stays beside it
    if (own?.file?.endsWith('.html') && own.file !== file) files[own.file] = null;
    const gist = await request<Gist>(own ? `/gists/${own.id}` : '/gists', {
      method: own ? 'PATCH' : 'POST',
      body: JSON.stringify({description, public: true, files}),
    });
    // First, because adding the address is a change that is saved already
    const isUnchanged = doc.peek() === saved;
    if (!info.parents.includes(gist.html_url)) setInfo({parents: [...info.parents, gist.html_url]});
    if (isUnchanged) markSaved();
    origin.value = {kind: 'gist', id: gist.id, owner: gist.owner?.login, file};
    go(`gist/${gist.id}`);
    say(own ? 'Updated the public app' : 'The app is public now');
    user.value = null;
    loadAccount();
  } catch (error) {
    say(`Not saved: ${(error as Error).message}`);
  }
}
