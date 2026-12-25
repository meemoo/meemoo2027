// A stand-in for Pi Roam around the widget: the same frame (sandbox and CSP of
// Pi Roam's plugins/html-widgets/frame.ts), a `pi` with state, presence and
// send, and one small server for all frames of a page.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {expect, type Frame, type Page} from '@playwright/test';

const csp = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https:",
  "style-src 'unsafe-inline' https:",
  'img-src data: blob: https:',
  'font-src data: https:',
  'media-src data: blob: https:',
  'connect-src https:',
  'worker-src blob:',
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  'sandbox allow-scripts allow-modals',
].join('; ');

/** Runs in the frame, before the widget. */
function bridge() {
  let server: any;
  let shown: any;
  let count = 0;
  const waiting = new Map<number, {ops: any[]; resolve: () => void; reject: (error: Error) => void}>();
  const watchers = new Set<(state: any) => void>();
  const clone = (value: any) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  const isObject = (value: any) => typeof value === 'object' && value !== null && !Array.isArray(value);
  // Changes as paths, so that two people's changes to one node both hold
  const compare = (a: any, b: any, path: string[], ops: any[]) => {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(key in b)) ops.push({path: [...path, key]});
      else if (isObject(a[key]) && isObject(b[key])) compare(a[key], b[key], [...path, key], ops);
      else if (JSON.stringify(a[key]) !== JSON.stringify(b[key]))
        ops.push({path: [...path, key], value: clone(b[key])});
    }
    return ops;
  };
  const apply = (state: any, ops: any[]) => {
    const next = clone(state);
    for (const {path, value} of ops) {
      let at = next;
      for (const key of path.slice(0, -1)) at = at?.[key];
      if (!at) continue;
      if (value === undefined) delete at[path.at(-1)];
      else at[path.at(-1)] = value;
    }
    return next;
  };
  const show = () => {
    shown = [...waiting.values()].reduce((state, {ops}) => apply(state, ops), server);
    for (const watcher of watchers) watcher(shown);
  };
  const post = (message: any) => parent.postMessage(message, '*');
  let people: any[] = [];
  const peopleWatchers = new Set<(people: any[]) => void>();
  const sends = new Map<number, () => void>();
  addEventListener('message', ({data, source}) => {
    if (source !== parent) return;
    if (data.kind === 'state') {
      server = data.value;
      if (data.done !== undefined) {
        const item = waiting.get(data.done);
        waiting.delete(data.done);
        if (data.error) item?.reject(new Error(data.error));
        else item?.resolve();
      }
      show();
    }
    if (data.kind === 'people') {
      people = data.people;
      for (const watcher of peopleWatchers) watcher(people);
    }
    if (data.kind === 'sent') sends.get(data.id)?.();
  });
  (globalThis as any).pi = {
    state: {
      get value() {
        return shown;
      },
      watch(watcher: (state: any) => void) {
        watchers.add(watcher);
        if (shown) watcher(shown);
        return () => watchers.delete(watcher);
      },
      change(change: (draft: any) => void) {
        const draft = clone(shown);
        change(draft);
        const ops = compare(shown, draft, [], []);
        if (!ops.length) return Promise.resolve();
        const id = ++count;
        const settled = new Promise<void>((resolve, reject) => waiting.set(id, {ops, resolve, reject}));
        post({kind: 'change', id, ops});
        show();
        return settled;
      },
    },
    presence: {
      watch(watcher: (people: any[]) => void) {
        peopleWatchers.add(watcher);
        if (people.length) watcher(people);
        return () => peopleWatchers.delete(watcher);
      },
      set: (value: unknown) => post({kind: 'presence', value}),
    },
    send: (value: unknown) =>
      new Promise<void>((resolve) => {
        sends.set(++count, resolve);
        post({kind: 'send', id: count, value});
      }),
  };
  post({kind: 'ready'});
}

/** Runs in the page around the frames: applies changes in the order they arrive. */
function server(initial: any) {
  const w = window as any;
  w.shared = initial;
  w.sent = [];
  w.latency = 20;
  const frames = () => [...document.querySelectorAll('iframe')];
  const values = new Map<HTMLIFrameElement, unknown>();
  const tell = (frame: HTMLIFrameElement, message: any) =>
    setTimeout(() => frame.contentWindow?.postMessage(message, '*'), w.latency);
  const tellPeople = () =>
    frames().forEach((frame) =>
      tell(frame, {
        kind: 'people',
        people: frames().map((other) => ({
          frame: other.name,
          name: other.title,
          person: other.name,
          me: other === frame,
          since: 0,
          visible: true,
          value: values.get(other) ?? null,
        })),
      })
    );
  const apply = (ops: any[]) => {
    const next = JSON.parse(JSON.stringify(w.shared));
    for (const {path, value} of ops) {
      let at = next;
      for (const key of path.slice(0, -1)) at = at?.[key];
      if (!at) continue;
      if (value === undefined) delete at[path.at(-1)];
      else at[path.at(-1)] = value;
    }
    return next;
  };
  /** As the agent's change_state tool would. */
  w.changeState = (ops: any[]) => {
    w.shared = apply(ops);
    for (const frame of frames()) tell(frame, {kind: 'state', value: w.shared});
  };
  addEventListener('message', ({data, source}) => {
    const from = frames().find((frame) => frame.contentWindow === source);
    if (!from) return;
    if (data.kind === 'ready') {
      tell(from, {kind: 'state', value: w.shared});
      tellPeople();
    }
    if (data.kind === 'change') {
      const next = apply(data.ops);
      const error =
        JSON.stringify(next).length > 1024 * 1024 ? 'The state would be larger than 1 MiB.' : undefined;
      if (!error) w.shared = next;
      tell(from, {kind: 'state', value: w.shared, done: data.id, error});
      if (!error)
        for (const frame of frames()) if (frame !== from) tell(frame, {kind: 'state', value: w.shared});
    }
    if (data.kind === 'presence') {
      values.set(from, data.value);
      tellPeople();
    }
    if (data.kind === 'send') {
      w.sent.push(data.value);
      tell(from, {kind: 'sent', id: data.id});
    }
  });
}

export function buildWidget() {
  execFileSync('node', ['scripts/widget.ts'], {stdio: 'pipe'});
}

/** Opens the widget for these people side by side. */
export async function openFor(page: Page, names: string[], state: object = {}) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const html = readFileSync('dist-widget/meemoo.html', 'utf8');
  // __name is what esbuild leaves around functions sent to a page
  const start = `<script>globalThis.__name ??= (f) => f; (${bridge})();</script>`;
  await page.route('http://pi.example/**', (route) => {
    if (route.request().url().endsWith('/widget')) {
      return route.fulfill({
        contentType: 'text/html',
        headers: {'Content-Security-Policy': csp},
        body: html.replace('<html', `${start}<html`),
      });
    }
    return route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><meta charset="utf-8"><style>body{margin:0;display:flex;height:100vh}iframe{flex:1;border:0;border-right:2px solid #000}</style>
        <script>globalThis.__name ??= (f) => f; (${server})(${JSON.stringify(state)});</script>
        ${names.map((name) => `<iframe name="${name}" title="${name}" sandbox="allow-scripts allow-modals" src="/widget"></iframe>`).join('')}`,
    });
  });
  // ELK comes from a CDN in the widget; here from node_modules
  await page.route('https://cdn.jsdelivr.net/npm/elkjs@*/lib/elk-worker.min.js', (route) =>
    route.fulfill({
      path: 'node_modules/elkjs/lib/elk-worker.min.js',
      contentType: 'text/javascript',
      headers: {'access-control-allow-origin': '*'},
    })
  );
  await page.setViewportSize({width: 900 * names.length, height: 800});
  await page.goto('http://pi.example/');
  const frames: Frame[] = [];
  for (const name of names) {
    await expect.poll(() => page.frame({name})?.locator('.canvas').count()).toBe(1);
    frames.push(page.frame({name})!);
  }
  return {frames, errors, shared: () => page.evaluate(() => (window as any).shared)};
}
