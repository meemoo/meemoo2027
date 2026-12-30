// Public apps are GitHub gists. New ones hold the app's markup
// (<name>.meemoo.html); older ones JSON (<name>.meemoo.json). Both open.
import {computed, signal} from '@preact/signals';
import {safeDecode} from '../util.ts';
import {addressOf, go, here} from './address.ts';
import {mayReplace, openApp, origin, takeTurn, watchApp, type Origin} from './apps.ts';
import {app, say} from './frame.ts';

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

const token = signal(localStorage.getItem(tokenKey));
const user = signal<string | null>(null);
export const loggedIn = computed(() => Boolean(token.value));
export const publicApps = signal<PublicApp[] | null>(null);
/** The gist an app is from, if it is this person's to change. */
const ownGist = (from: Origin | null) =>
  from?.kind === 'gist' && user.peek() && from.owner === user.peek() ? from : null;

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

const askedKey = 'meemoo.asked';
/** A login that was asked for here; `secret` comes back with its token. */
interface Asked {
  secret: string;
  address: string;
}
const answerTo = ({secret}: Asked) => `#login-${secret}`;

export function login() {
  const asked: Asked = {secret: crypto.getRandomValues(new Uint32Array(4)).join('-'), address: here()};
  sessionStorage.setItem(askedKey, JSON.stringify(asked));
  // Back leads here too: with no token from a link
  history.replaceState(null, '', here());
  const back = location.origin + location.pathname + answerTo(asked);
  location.assign(`${loginPage}?redirect=${encodeURIComponent(back)}`);
}

export function logout() {
  localStorage.removeItem(tokenKey);
  token.value = null;
  user.value = null;
  publicApps.value = null;
}

/** Takes the token the login page adds to the address, and hides it again. Null if there is none. */
export function finishLogin(): 'done' | 'refused' | null {
  const params = new URLSearchParams(location.search);
  const received = params.get('token');
  if (!received) return null;
  params.delete('token');
  const query = params.size ? `?${params}` : '';
  const hash = location.hash;
  history.replaceState(
    null,
    '',
    location.origin + location.pathname + query + (hash.startsWith('#login-') ? '' : hash)
  );
  // Not the answer to a login from here: a link that would log someone into another account.
  // That one was asked for is not enough. It may have been left, and a window an app opens knows of it too
  const asked: Asked | null = JSON.parse(sessionStorage.getItem(askedKey) ?? 'null');
  if (!asked || hash !== answerTo(asked)) return 'refused';
  sessionStorage.removeItem(askedKey);
  history.replaceState(null, '', asked.address);
  localStorage.setItem(tokenKey, received);
  token.value = received;
  return 'done';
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
        // Saving adds " – https://app.meemoo.org/gist/<id>"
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

/** `isHere`: the address bar asked for it. */
export async function openGist(address: string, isHere = false) {
  const id = gistIdOf(address);
  const isGist = /^[0-9a-f]+$/i.test(id);
  // What is no address leaves the one before it to come
  const isLast = isGist ? takeTurn() : () => true;
  const from = here();
  const fail = (reason: string) => {
    if (!isLast()) return;
    if (!origin.peek() && !app.peek().title) openApp({text: ''});
    say(`Could not open the gist: ${reason}`);
  };
  if (!isGist) return fail('that is not a gist address');
  const wasUnsaved = app.peek().unsaved;
  try {
    const gist = await request<Gist>(`/gists/${id}`);
    // Gists by hand may have any file name
    const file = gist.files[appFile(gist) ?? Object.keys(gist.files)[0]];
    const text = file?.truncated && file.raw_url ? await (await fetch(file.raw_url)).text() : file?.content;
    // Meanwhile someone opened another app, or went on working
    if (!isLast()) return;
    if (!wasUnsaved && !mayReplace()) return;
    openApp(
      {text: text ?? '', parent: gist.html_url},
      {kind: 'gist', id, owner: gist.owner?.login, file: appFile(gist)}
    );
    go(`gist/${id}`, isHere && here() === from);
  } catch (error) {
    fail((error as Error).message);
  }
}

let isPublishing = false;
/** Makes a public gist, or updates the open one if it is this person's. Resolves to its address. */
export async function publish(...app: Parameters<typeof send>): Promise<string | null> {
  if (isPublishing) {
    say('Still making an app public');
    return null;
  }
  isPublishing = true;
  try {
    return await send(...app);
  } finally {
    isPublishing = false;
  }
}

async function send(appName: string, title: string, content: string): Promise<string | null> {
  if (!content) return null;
  if (!token.peek()) {
    if (window.confirm('Log in to GitHub to make this app public?')) login();
    return null;
  }
  // What is sent is this app, whatever opens during a wait: a gist that comes late would else be written over
  const isOpen = watchApp();
  const from = origin.peek();
  await loadAccount();
  if (!isOpen()) {
    say('Not made public: another app was opened meanwhile');
    return null;
  }
  const own = ownGist(from);
  const what = `“${title || appName || 'Untitled'}”`;
  const question = own
    ? `Update ${what} on gist.github.com?`
    : `Make ${what} public, as a gist of ${user.peek() ?? 'yours'}? Anyone can see it.`;
  if (!window.confirm(question)) return null;
  const description = title + (own ? ` – ${addressOf(`gist/${own.id}`)}` : '');
  try {
    const file = `${encodeURIComponent(appName || 'untitled')}.meemoo.html`;
    const files: Record<string, {content: string} | null> = {[file]: {content: content + '\n'}};
    // A new name replaces the file; the old JSON of 2012 stays beside it
    if (own?.file?.endsWith('.html') && own.file !== file) files[own.file] = null;
    const gist = await request<Gist>(own ? `/gists/${own.id}` : '/gists', {
      method: own ? 'PATCH' : 'POST',
      body: JSON.stringify({description, public: true, files}),
    });
    if (isOpen()) {
      origin.value = {kind: 'gist', id: gist.id, owner: gist.owner?.login, file};
      go(`gist/${gist.id}`);
      say(own ? 'Updated the public app' : 'The app is public now');
    } else say(own ? `Updated ${what}` : `${what} is public now`);
    user.value = null;
    loadAccount();
    return gist.html_url;
  } catch (error) {
    say(`Could not make ${what} public: ${(error as Error).message}`);
    return null;
  }
}
