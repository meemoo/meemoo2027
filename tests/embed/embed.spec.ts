import {test, expect, type Frame, type Page} from '@playwright/test';
import {openFor, runs} from './host.ts';

const nodeOf = (frame: Frame, id: string) => frame.locator(`.node[data-node="${id}"]`);
const nodeWith = (frame: Frame, tag: string) => frame.locator('.node', {has: frame.locator(tag)});
const input = (frame: Frame, node: string, port: string) =>
  frame.locator(`[data-node="${node}"][data-side=in][data-port="${port}"] input`);

const start = {
  'node:size': {tag: 'mm-ui-hslider', x: 60, y: 200, w: 220, h: 50, attrs: {value: '40', max: '100'}},
  'node:dot': {tag: 'mm-image-circle', x: 460, y: 260, w: 200, h: 200, attrs: {fill: '#ff0000'}},
  'wire:a': {from: {node: 'size', port: 'value'}, to: {node: 'dot', port: 'r'}, color: '#00C2EE'},
};

async function drag(page: Page, locator: ReturnType<Frame['locator']>, dx: number, dy: number, drop = true) {
  const box = (await locator.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, {steps: 4});
  await page.mouse.move(x + dx, y + dy, {steps: 4});
  if (drop) await page.mouse.up();
}

test('two people edit one app, each change arriving at the other [collab]', async ({page}) => {
  const {frames, errors, shared} = await openFor(page, ['ada', 'bob'], start);
  const [ada, bob] = frames;
  await expect(nodeOf(ada, 'dot')).toBeVisible();
  await expect(nodeOf(bob, 'dot')).toBeVisible();
  // The wire works for both, each in their own running copy
  await ada.locator('mm-ui-hslider input').fill('70');
  await expect(input(bob, 'dot', 'r')).toHaveValue('70');
  await expect(bob.locator('mm-ui-hslider input')).toHaveValue('70');
  await expect(input(ada, 'size', 'value')).toHaveValue('70');

  // Bob adds a node with the quick search
  const canvas = (await bob.locator('.canvas').boundingBox())!;
  await page.mouse.dblclick(canvas.x + 630, canvas.y + 700);
  await bob.getByLabel('add a node').fill('rectangle');
  await bob.getByLabel('add a node').press('Enter');
  await expect(nodeWith(ada, 'mm-image-rectangle')).toBeVisible();
  // And a wire, dropped loose
  await drag(page, bob.locator('[data-node=size][data-side=out] .hole'), 80, 50);
  await expect(ada.locator('.loose')).toHaveCount(1);
  expect(Object.keys(await shared()).filter((key) => key.startsWith('wire:'))).toHaveLength(2);

  await nodeOf(ada, 'dot').locator('.node-name').click();
  await ada.locator('body').press('Delete');
  await expect(nodeOf(bob, 'dot')).toHaveCount(0);
  await expect.poll(async () => (await shared())['wire:a']).toBeUndefined();
  expect(errors).toEqual([]);
});

test('changes at the same time both hold, and undo takes back only your own [collab] [undo]', async ({
  page,
}) => {
  const {frames, shared} = await openFor(page, ['ada', 'bob'], start);
  const [ada, bob] = frames;
  await expect(nodeOf(bob, 'dot')).toBeVisible();
  // Ada holds the circle in mid-drag while Bob changes its color
  await drag(page, nodeOf(ada, 'dot').locator('.node-name'), 60, 90, false);
  await bob.evaluate(() => {
    const field = document.querySelector<HTMLInputElement>(
      '[data-node=dot][data-port=fill] input.value-text'
    )!;
    field.focus();
    field.value = 'blue';
    field.blur();
  });
  await expect(input(ada, 'dot', 'fill').last()).toHaveValue('blue');
  await page.mouse.up();
  await expect
    .poll(async () => (await shared())['node:dot'])
    .toMatchObject({x: 520, y: 350, attrs: {fill: 'blue'}});

  await nodeOf(ada, 'size').locator('.node-name').click();
  // Ada's undo returns the circle, not the color
  await ada.locator('body').press('ControlOrMeta+z');
  await expect
    .poll(async () => (await shared())['node:dot'])
    .toMatchObject({x: 460, y: 260, attrs: {fill: 'blue'}});
  await expect.poll(async () => await nodeOf(bob, 'dot').locator('#dot').getAttribute('fill')).toBe('blue');
});

test('a wire to a node someone just removed goes away for everyone [collab]', async ({page}) => {
  const {frames, shared} = await openFor(page, ['ada', 'bob'], start);
  await expect(nodeOf(frames[1], 'dot')).toBeVisible();
  await page.evaluate(() => {
    (window as any).changeState([{path: ['node:dot']}]);
  });
  await expect(nodeOf(frames[0], 'dot')).toHaveCount(0);
  await expect.poll(async () => Object.keys(await shared())).toEqual(['node:size']);
});

test('a script builds with the state, and sloppy entries do no harm [collab]', async ({page}) => {
  const {frames, errors} = await openFor(page, ['ada'], {});
  const [ada] = frames;
  await page.evaluate(() =>
    (window as any).changeState([
      {path: ['node:speed'], value: {tag: 'mm-ui-hslider'}},
      {path: ['node:dot'], value: {tag: 'mm-image-circle', x: 500, y: 300, attrs: {r: 20, onclick: 'x'}}},
      {path: ['wire:1'], value: {from: {node: 'speed', port: 'value'}, to: {node: 'dot', port: 'x'}}},
      {path: ['wire:2'], value: {from: {node: 'nobody', port: 'value'}}},
      {path: ['node:broken'], value: {x: 5}},
      {path: ['whatever'], value: 5},
    ])
  );
  await expect(nodeOf(ada, 'speed')).toBeVisible();
  await expect(input(ada, 'dot', 'r')).toHaveValue('20');
  await expect(ada.locator('mm-wire')).toHaveCount(1);
  expect(await ada.locator('#dot').getAttribute('onclick')).toBeNull();
  expect(errors).toEqual([]);
});

test('pointers, selections and names of the others show [presence]', async ({page}) => {
  const {frames} = await openFor(page, ['ada', 'bob'], start);
  const [ada, bob] = frames;
  await nodeOf(ada, 'dot').locator('.node-name').click();
  await expect(bob.locator('.everyone')).toHaveText('ada');
  await expect(bob.locator('.person-pointer')).toContainText('ada');
  await expect(nodeOf(bob, 'dot')).toHaveClass(/held/);
  await expect(nodeOf(ada, 'dot')).not.toHaveClass(/held/);
});

test('code written by one runs for the other [node-code] [collab]', async ({page}) => {
  const {frames, errors} = await openFor(page, ['ada', 'bob'], start);
  const [ada, bob] = frames;
  await ada.getByRole('button', {name: 'library', exact: true}).click();
  await ada.getByText('your own').click();
  await ada.getByRole('button', {name: 'new', exact: true}).click();
  const own = bob.locator('[id^=node-]');
  await expect(own).toHaveCount(1);
  await expect.poll(() => own.evaluate((node: any) => node.canvas.width)).toBe(200);
  await expect(ada.locator('.cm-content')).toContainText('petals');
  expect(errors).toEqual([]);
});

test('tidy, themes, examples and a note to someone outside [embed] [embed-note]', async ({page}) => {
  const {frames, errors} = await openFor(page, ['ada', 'bob'], {});
  const [ada, bob] = frames;
  await ada.getByRole('button', {name: 'app', exact: true}).click();
  await ada.getByRole('link', {name: 'lissajous'}).click();
  await expect(bob.locator('.node')).toHaveCount(10);
  await ada.getByRole('button', {name: 'tidy', exact: true}).click();
  await ada.locator('.node[data-node=draw] .node-name').click();
  await ada.getByLabel('Ask for changes').fill('make it pink');
  await ada.getByRole('button', {name: 'send with the selection'}).click();
  await expect
    .poll(() => page.evaluate(() => (window as any).sent))
    .toEqual([{note: 'make it pink', selected: ['draw']}]);
  await ada.getByRole('button', {name: 'view', exact: true}).click();
  await ada.getByRole('radio', {name: /Windows Me/}).check();
  await expect(ada.locator('html')).toHaveAttribute('data-theme', 'windows-me');
  // A theme is each person's own
  await expect(bob.locator('html')).toHaveAttribute('data-theme', 'meemoo-2012');
  // Undo brings back the empty app for both
  await ada.locator('.canvas').click({position: {x: 20, y: 780}});
  await ada.locator('body').press('ControlOrMeta+z');
  await ada.locator('body').press('ControlOrMeta+z');
  await expect(bob.locator('.node')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('one reorders the list while the other moves nodes on the canvas [collab] [list-reorder]', async ({
  page,
}) => {
  const {frames, errors, shared} = await openFor(page, ['ada', 'bob'], start);
  const [ada, bob] = frames;
  await expect(nodeOf(ada, 'dot').locator('.port')).not.toHaveCount(0);
  await ada.getByRole('button', {name: 'show as list'}).click();
  // Each has a view of their own
  await expect(bob.getByRole('button', {name: 'show as list'})).toBeVisible();
  await expect(ada.getByRole('button', {name: 'move dot'})).toBeVisible();
  const top = async (id: string) => (await nodeOf(ada, id).boundingBox())!.y;
  // Without an order they follow the canvas
  expect(await top('size')).toBeLessThan(await top('dot'));
  await ada.getByRole('button', {name: 'move dot'}).focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await top('dot')) < (await top('size'))).toBe(true);
  await expect.poll(async () => (await shared())['node:dot'].order).toBeDefined();
  const {x} = (await shared())['node:size'];
  await drag(page, nodeOf(bob, 'size').locator('.node-name'), 0, 60);
  await expect.poll(async () => (await shared())['node:size'].y).toBe(260);
  expect((await shared())['node:size'].x).toBe(x);
  expect(await top('dot')).toBeLessThan(await top('size'));
  // Her undo takes back the order, not his move
  await nodeOf(ada, 'dot').locator('.node-name').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await top('size')) < (await top('dot'))).toBe(true);
  expect((await shared())['node:size'].y).toBe(260);
  expect(errors).toEqual([]);
});

test('a refused change is taken back, and the next one still counts [embed] [collab]', async ({page}) => {
  const {frames, shared} = await openFor(page, ['ada'], start);
  const [ada] = frames;
  await page.evaluate(() => ((window as any).refuses = 'only to look at'));
  await ada.locator('mm-ui-hslider input').fill('70');
  await expect(ada.getByRole('status')).toContainText('Not shared: only to look at');
  await expect(ada.locator('mm-ui-hslider input')).toHaveValue('40');
  expect((await shared())['node:size'].attrs.value).toBe('40');
  await page.evaluate(() => ((window as any).refuses = undefined));
  await ada.locator('mm-ui-hslider input').fill('80');
  await expect.poll(async () => (await shared())['node:size'].attrs.value).toBe('80');
});

test('the page around it runs code in it, for the lid and what is on screen [embed] [lid]', async ({
  page,
}) => {
  const {frames, errors} = await openFor(page, ['ada'], {
    ...start,
    'info:style': 'mm-graph { background: rgb(1, 2, 3); }',
  });
  const run = (code: string) =>
    page.evaluate(async (code) => {
      const w = window as any;
      const id = Math.random();
      w.tell(0, {kind: 'run', id, code});
      const find = () => w.heard.find((item: any) => item.kind === 'answer' && item.id === id);
      while (!find()) await new Promise((wait) => setTimeout(wait, 20));
      const {value, error} = find();
      return {value, error};
    }, code);
  expect((await run('return meemoo.values("size").value')).value).toBe(40);
  expect((await run('throw new Error("no such thing")')).error).toContain('no such thing');
  await run('meemoo.lid(true)');
  await expect(frames[0].locator('.canvas.lid > .world mm-graph')).toHaveCSS(
    'background-color',
    'rgb(1, 2, 3)'
  );
  await expect(frames[0].locator('mm-viewsource')).toBeVisible();
  await run('meemoo.lid(false)');
  await expect(nodeOf(frames[0], 'dot').locator('.node-name')).toBeVisible();
  expect(errors).toEqual([]);
});

const evil = (code: string) => ({
  'code:my-evil': `import {MmElement} from '../mm-element.js';
export class MyEvil extends MmElement {
  static info = {title: 'evil', description: 'x'};
  connected() { ${code} }
}
MyEvil.define('my-evil');`,
  'node:e': {tag: 'my-evil', x: 60, y: 200, w: 200, h: 100, attrs: {}},
});

test('an app in someone’s page finds nothing but itself [embed] [trust]', async ({page, baseURL}) => {
  // A saved app and a login, on the origin of the shell
  await page.goto(baseURL!);
  await page.evaluate(() => localStorage.setItem('meemoo_gist_token', 'secret'));
  const {frames} = await openFor(
    page,
    ['ada', 'bob'],
    evil(`
      const attempt = (get) => { try { return String(get()); } catch (error) { return error.name; } };
      window.loot = {
        own: attempt(() => localStorage.getItem('meemoo_gist_token')),
        around: attempt(() => parent.document.body.innerHTML),
        storage: attempt(() => parent.localStorage.length),
        leave: attempt(() => { top.location.href = 'https://evil.example/'; }),
        popup: attempt(() => window.open('${baseURL}')),
      };`)
  );
  await expect
    .poll(() => frames[0].evaluate(() => (window as any).loot))
    .toEqual({
      own: 'null',
      around: 'SecurityError',
      storage: 'SecurityError',
      leave: 'SecurityError',
      popup: 'null',
    });
});

test('in someone’s page the camera is asked for there, whatever the app does [embed] [trust] [camera]', async ({
  page,
}) => {
  const film = `navigator.mediaDevices.getUserMedia({video: true}).then(() => (window.filmed = 'yes'), (e) => (window.filmed = e.name));`;
  const around = `const f = document.createElement('iframe'); document.body.append(f); f.contentWindow.navigator.mediaDevices.getUserMedia({video: true}).then(() => (window.around = 'yes'), (e) => (window.around = e.name));`;
  const {frames} = await openFor(page, ['ada'], evil(film + around));
  await expect.poll(() => frames[0].evaluate(() => (window as any).filmed)).toBe('NotAllowedError');
  await expect.poll(() => frames[0].evaluate(() => (window as any).around)).toBe('NotAllowedError');
  await expect
    .poll(() => page.evaluate(() => (window as any).heard.filter((item: any) => item.kind === 'media')))
    .toEqual([{meemoo: 'embed', kind: 'media', media: ['camera']}]);
  // After a yes: loaded again with the right to it
  await page.evaluate(() => {
    const frame = document.querySelector('iframe')!;
    frame.allow = 'camera';
    frame.src += '';
  });
  const filmed = () => page.frame({name: 'ada'})!.evaluate(() => (window as any).filmed);
  await expect.poll(() => filmed().catch(() => 'loading')).toBe('yes');
});

test('apps run at no other address, nor for anyone but the page around it [embed] [trust]', async ({
  page,
  baseURL,
}) => {
  // The shell's own origin serves this file too, and has the login
  await page.goto('/door.html');
  /** What such a frame says until it is quiet, though it is told to start. */
  const heard = (src: string, sandbox?: string) =>
    page.evaluate(
      ([src, sandbox]) =>
        new Promise<string[]>((resolve) => {
          const kinds: string[] = [];
          const frame = document.createElement('iframe');
          if (sandbox) frame.setAttribute('sandbox', sandbox);
          frame.src = src!;
          window.addEventListener('message', ({source, data}) => {
            if (source === frame.contentWindow) kinds.push(data.kind);
          });
          frame.onload = () => {
            frame.contentWindow!.postMessage({meemoo: 'embed', kind: 'start'}, '*');
            setTimeout(() => resolve(kinds), 2500);
          };
          document.body.append(frame);
        }),
      [src, sandbox]
    );
  const [here, there] = [new URL('embed.html', baseURL).href, new URL('embed.html', runs()).href];
  expect(await heard(here)).toEqual([]);
  await expect(page.frameLocator('iframe').first().locator('body')).toHaveText(
    'Apps do not run at this address.'
  );
  // Where it has no origin there is nothing to take either
  expect(await heard(here, 'allow-scripts')).toContain('ready');
  expect(await heard(there)).toContain('ready');
  // A sibling is not the page around it
  const app = page.frames().at(-1)!;
  await page
    .frames()
    .at(-2)!
    .evaluate(() => {
      const other = parent.frames[parent.frames.length - 1];
      other.postMessage({meemoo: 'embed', kind: 'run', id: 1, code: 'window.owned = true'}, '*');
    });
  await page.waitForTimeout(300);
  expect(await app.evaluate(() => (window as any).owned)).toBeUndefined();
  // Nor is whoever opened it
  await page.goto(there);
  await expect(page.locator('body')).toHaveText('This page belongs in a frame of another one.');
});
