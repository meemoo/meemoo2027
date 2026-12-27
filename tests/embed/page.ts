// A page that embeds the editor, as someone else's would: the document, the others
// and a box to write to, all by way of messages to the page around it (host.ts).
import {embed} from '../../src/embed.ts';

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
const around = {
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

const editor = await embed({
  state: around.state,
  presence: around.presence,
  note: {title: 'Ask for changes', hint: 'Add a slider for the speed…', send: around.send},
  can: {popUp: false, showPages: false},
});
Object.assign(globalThis, {editor});
post({kind: 'ready'});
