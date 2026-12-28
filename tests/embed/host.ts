// A page that has the editor in frames, as someone else's would, by docs/embedding.md:
// one small server for all of them, each with a person of its own.
import {expect, test, type Frame, type Page} from '@playwright/test';

/** Runs in that page: applies changes in the order they arrive. */
function server(initial: any, home: string) {
  const w = window as any;
  w.shared = initial;
  w.revision = 0;
  w.sent = [];
  w.heard = [];
  w.latency = 20;
  const frames = () => [...document.querySelectorAll('iframe')];
  const values = new Map<HTMLIFrameElement, unknown>();
  /** Only what is on the origin of the editor gets an answer. */
  const tell = (frame: HTMLIFrameElement, message: any) =>
    setTimeout(() => frame.contentWindow?.postMessage({meemoo: 'embed', ...message}, home), w.latency);
  w.tell = (index: number, message: any) => tell(frames()[index], message);
  const tellPeople = () =>
    frames().forEach((frame) =>
      tell(frame, {
        kind: 'people',
        people: frames().map((other) => ({
          frame: other.name,
          name: other.title,
          me: other === frame,
          visible: true,
          value: values.get(other) ?? null,
        })),
      })
    );
  const tellState = () => {
    for (const frame of frames()) tell(frame, {kind: 'state', value: w.shared, revision: w.revision});
  };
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
  /** As a change from outside any editor: a script, an agent. */
  w.changeState = (ops: any[]) => {
    w.shared = apply(ops);
    w.revision += 1;
    tellState();
  };
  addEventListener('message', ({data, source, origin}) => {
    const from = frames().find((frame) => frame.contentWindow === source);
    if (!from || origin !== home || data?.meemoo !== 'embed') return;
    w.heard.push(data);
    if (data.kind === 'ready') {
      tell(from, {
        kind: 'start',
        note: {title: 'Ask for changes', hint: 'Add a slider for the speed…'},
        media: from.allow.includes('camera') ? ['camera'] : [],
      });
      tell(from, {kind: 'state', value: w.shared, revision: w.revision});
      tellPeople();
    }
    if (data.kind === 'change') {
      if (w.refuses) return tell(from, {kind: 'done', id: data.id, error: w.refuses});
      w.shared = apply(data.ops);
      w.revision += 1;
      tellState();
      tell(from, {kind: 'done', id: data.id, revision: w.revision});
    }
    if (data.kind === 'presence') {
      values.set(from, data.value);
      tellPeople();
    }
    if (data.kind === 'note') {
      w.sent.push({note: data.note, selected: data.selected});
      tell(from, {kind: 'done', id: data.id});
    }
  });
}

/** Where apps run, of the server under test: see src/origins.ts. */
export const runs = () => new URL(test.info().project.use.baseURL!.replace('localhost', '127.0.0.1'));

/** Opens one app for these people side by side. */
export async function openFor(page: Page, names: string[], state: object = {}) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({width: 900 * names.length, height: 800});
  // An empty page of the server itself: Chrome lets one that a test makes up not load what is on this machine
  await page.goto('/door.html');
  await page.evaluate(
    `globalThis.__name ??= (f) => f; (${server})(${JSON.stringify(state)}, '${runs().origin}')`
  );
  await page.evaluate(
    ([src, names]) => {
      document.body.replaceChildren(
        ...(names as string[]).map((name) => {
          const frame = document.createElement('iframe');
          Object.assign(frame, {name, title: name, src});
          frame.setAttribute(
            'sandbox',
            'allow-scripts allow-same-origin allow-forms allow-modals allow-downloads'
          );
          frame.style.cssText = 'flex:1;border:0;border-right:2px solid #000';
          return frame;
        })
      );
      document.body.style.cssText =
        'margin:0;display:flex;flex-flow:row;align-items:stretch;width:100vw;height:100vh;background:none';
    },
    [new URL('embed.html', runs()).href, names] as const
  );
  const frames: Frame[] = [];
  for (const name of names) {
    await expect.poll(() => page.frame({name})?.locator('.canvas').count()).toBe(1);
    frames.push(page.frame({name})!);
  }
  // Nodes are at rest, in size and place, once their modules are there
  const hasNodes = Object.keys(state).some((key) => key.startsWith('node:'));
  for (const frame of frames) {
    if (hasNodes) await expect(frame.locator('mm-graph .node-host > *').first()).toBeAttached();
    await expect(frame.locator('mm-graph :not(:defined)')).toHaveCount(0);
  }
  // And the view: it is fitted once more, 350 ms after an app opens
  await page.waitForTimeout(600);
  return {frames, errors, shared: () => page.evaluate(() => (window as any).shared)};
}
