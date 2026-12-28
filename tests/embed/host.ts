// A stand-in for whoever embeds the editor: one small server for all frames of a
// page, each with a person of its own (page.ts).
import {expect, type Frame, type Page} from '@playwright/test';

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
  /** As a change from outside any editor: a script, an agent. */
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

/** Opens one app for these people side by side. */
export async function openFor(page: Page, names: string[], state: object = {}) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route('**/together', (route) =>
    route.fulfill({
      contentType: 'text/html',
      // __name is what esbuild leaves around functions sent to a page
      body: `<!doctype html><meta charset="utf-8"><style>body{margin:0;display:flex;height:100vh}iframe{flex:1;border:0;border-right:2px solid #000}</style>
        <script>globalThis.__name ??= (f) => f; (${server})(${JSON.stringify(state)});</script>
        ${names.map((name) => `<iframe name="${name}" title="${name}" src="/tests/embed/page.html"></iframe>`).join('')}`,
    })
  );
  await page.setViewportSize({width: 900 * names.length, height: 800});
  await page.goto('/together');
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
