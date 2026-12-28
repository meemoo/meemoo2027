// The animation of the library is a box with a box in it.
import {readFile} from 'node:fs/promises';
import type {Page} from '@playwright/test';
import {app, codeText, expect, node, test, wire, type Editor} from './editor.ts';

const film = app(
  node('mm-image-circle', 'dot', 0, 0, 'fill="#ff0000"'),
  node('mm-animation', 'film', 500, 0, 'lid fps="6"', 320, 480),
  wire('dot', 'image', 'film', 'push')
);
const path = (editor: Editor) => editor.page.getByRole('navigation', {name: 'boxes around this one'});
const sourceOf = async (editor: Editor) => {
  await editor.openPanel('source');
  await expect.poll(() => codeText(editor.page)).toContain('<mm-graph');
  const text = await codeText(editor.page);
  await editor.closePanel();
  return text;
};

test('a saved page has all that the animation is made of [animation] [animation-export] [export-html]', async ({
  editor,
}) => {
  await editor.load(film);
  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  const page = await editor.page.context().newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('http://saved.example/', (route) =>
    route.fulfill({contentType: 'text/html', body: data.toString()})
  );
  await page.goto('http://saved.example/');
  const saved = page.locator('#film');
  await expect(saved).toContainText('frame 1/1');
  await expect(saved).toContainText('6 fps');
  await page.locator('#dot').evaluate((dot: any) => (dot.fill = '#0000ff'));
  await expect(saved).toContainText('frame 2/2');
  await saved.getByRole('button', {name: 'make gif'}).click();
  await saved.getByRole('button', {name: 'make spritesheet'}).click();
  await expect(saved.getByRole('link')).toHaveText([
    'download meemoo.gif',
    'download meemoo-spritesheet.png',
  ]);
  await expect(saved.locator('figure img').last()).toHaveJSProperty('naturalWidth', 200);
  expect(errors).toEqual([]);
});

test('one looks into the box in the box, and makes both one\u2019s own [box-library] [box-inside]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(film);
  const before = await sourceOf(editor);
  expect(before).not.toMatch(/template|animation-/);
  await page.getByRole('button', {name: 'take the lid off film', exact: true}).click();
  await expect(path(editor)).toContainText('to look at and try');
  await expect(editor.title('frames')).toHaveText('frames');
  // The same frames, and what is tried works
  await expect(editor.box('player')).toBeVisible();
  await expect(page.locator('#player')).toContainText('frame 1/1');
  await page.locator('#play button').click();
  await expect(page.locator('#player')).toHaveAttribute('playing');
  await page.getByRole('button', {name: 'take the lid off export', exact: true}).click();
  await expect(path(editor).getByRole('button', {name: 'film'})).toBeVisible();
  await expect.poll(() => editor.bay('in')).toEqual(['animation', 'pingpong', 'send']);
  await page.locator('#makeGif button').click();
  await expect(page.locator('#gifs figure img')).toHaveJSProperty('naturalWidth', 100);
  // This one is in a box of the library itself
  await page.getByRole('button', {name: 'make variation'}).click();
  await expect(page.getByRole('status').filter({hasText: 'make a variation of that first'})).toBeVisible();
  await path(editor).getByRole('button', {name: 'film'}).click();
  await expect(editor.title('frames')).toBeVisible();
  await page.getByRole('button', {name: 'make variation'}).click();
  await expect(page.locator('my-animation')).toHaveCount(1);
  await page.getByRole('button', {name: 'take the lid off export', exact: true}).click();
  await page.getByRole('button', {name: 'make variation'}).click();
  await expect(page.locator('my-animation my-animation-export')).toHaveCount(1);
  await editor.select('makeSheet');
  await page.keyboard.press('Delete');
  await expect(page.locator('my-animation #makeSheet')).toHaveCount(0);
  await path(editor).getByRole('button').first().click();
  await expect(path(editor)).toHaveCount(0);
  const source = await sourceOf(editor);
  expect(source).toMatch(/<my-animation id="film" lid fps="6"/);
  expect(source).toMatch(/<template data-box="my-animation-export"/);
  expect(source.indexOf('data-box="my-animation-export"')).toBeLessThan(
    source.indexOf('data-box="my-animation"')
  );
  // It still collects
  await page.locator('#dot').evaluate((dot: any) => (dot.fill = '#0000ff'));
  await expect(page.locator('my-animation')).toContainText(/frame \d\/2/);
});

test('the animation of an old app is this one now, wired as it was, and plays by itself if it did [animation] [import-json]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(
    JSON.stringify({
      nodes: [
        {id: 1, src: 'meemoo:image/circle', x: 0, y: 100},
        {
          id: 2,
          src: 'meemoo:variable/animation',
          x: 400,
          y: 100,
          state: {fps: 6, pingpong: true, play: true},
        },
        {id: 3, src: 'meemoo:ui/button', x: 0, y: 500, state: {label: 'start over'}},
      ],
      edges: [
        {source: [1, 'image'], target: [2, 'push']},
        {source: [3, 'bang'], target: [2, 'clear']},
      ],
    }),
    'old.json'
  );
  const film = page.locator('mm-animation#animation');
  await expect(film).toContainText('frame 1/1');
  await expect(film).toContainText('6 fps');
  await expect(film.getByLabel('pingpong')).toBeChecked();
  await expect(film.locator('mm-animation-player')).toHaveAttribute('playing');
  await expect.poll(() => editor.statuses()).toEqual(['connected', 'connected']);
  await page.getByRole('button', {name: 'start over'}).click();
  await expect(film).toContainText('frame 0/0');
  // The same in markup
  await editor.load(app(node('mm-variable-animation', 'film', 0, 0, 'lid length="3"', 320, 420)));
  await expect(page.locator('mm-animation#film')).toHaveAttribute('length', '3');
});

/** A camera without questions: a drawing that changes. */
const drawnCamera = (page: Page) =>
  page.addInitScript(() => {
    const getUserMedia = async () => {
      const canvas = Object.assign(document.createElement('canvas'), {width: 640, height: 480});
      const context = canvas.getContext('2d')!;
      setInterval(() => context.fillRect(Math.random() * 600, Math.random() * 400, 9, 9), 30);
      return canvas.captureStream(30);
    };
    const devices = {getUserMedia, enumerateDevices: async () => []};
    Object.defineProperty(navigator, 'mediaDevices', {value: devices, configurable: true});
  });

test('stop-motion: a key captures what the camera sees, on a lid with a look of its own [examples] [app-style] [animation]', async ({
  editor,
}) => {
  const {page} = editor;
  await drawnCamera(page);
  await editor.load(await readFile('src/examples/stop-motion.html', 'utf8'));
  await page.getByRole('button', {name: 'put the lid on'}).click();
  const shutter = page.locator('#capture button');
  await expect(shutter).toHaveCSS('border-top-left-radius', '50%');
  await expect(page.locator('#camera #send')).toBeHidden();
  // What the app says of mm-graph is not for those in its boxes
  for (const id of ['camera', 'film'])
    await expect(page.locator(`#${id} > mm-graph`)).toHaveCSS('display', 'contents');
  await page.locator('#camera #start button').click();
  await expect(page.locator('#camera')).toContainText('camera: 640x480');
  await page.keyboard.press('c');
  await expect(page.locator('#film')).toContainText('frame 1/1');
  await shutter.click();
  await expect(page.locator('#film')).toContainText('frame 2/2');
  await page.locator('#film').getByRole('button', {name: 'make gif'}).click();
  const gif = page.locator('#film figure img');
  await expect(gif).toHaveJSProperty('naturalWidth', 640);
  // Its size is up to the app, not to our panels
  expect((await gif.boundingBox())!.width).toBeGreaterThan(150);
});

test('cam to gif: its two friends sleep until there is something to see [examples] [app-style]', async ({
  editor,
}) => {
  const {page} = editor;
  await drawnCamera(page);
  await editor.load(await readFile('src/examples/cam2gif.html', 'utf8'));
  await page.getByRole('button', {name: 'put the lid on'}).click();
  // Awake they blink
  const mood = (id: string) =>
    page.locator(`#${id}`).evaluate((friend) => getComputedStyle(friend, '::before').animationName);
  expect([await mood('camera'), await mood('film')]).toEqual(['none', 'none']);
  await page.locator('#camera #start button').click();
  await expect.poll(() => mood('camera')).toBe('blink');
  expect(await mood('film')).toBe('none');
  await page.locator('#add button').click();
  await expect.poll(() => mood('film')).toBe('blink');
  await page.locator('#film').getByRole('button', {name: 'play'}).click();
  await expect.poll(() => mood('film')).toBe('look');
  await page.locator('#film').getByRole('button', {name: 'make gif'}).click();
  await expect(page.locator('#film figure img')).toHaveJSProperty('naturalWidth', 500);
});

test('an example with a look opens with its lid on, and has it still after a yes to the camera [examples] [lid]', async ({
  editor,
}) => {
  const {page} = editor;
  const off = page.getByRole('button', {name: 'take the lid off', exact: true});
  const on = page.getByRole('button', {name: 'put the lid on'});
  const questions: string[] = [];
  page.on('dialog', (dialog) => {
    questions.push(dialog.message());
    dialog.accept();
  });
  await editor.open('#example/cam2gif');
  await expect(off).toBeVisible();
  const start = page.locator('#camera #start button');
  await page.evaluate(() => void ((window as any).isBefore = true));
  await start.click();
  // The app starts again, in a frame that may use the camera
  await expect.poll(() => page.evaluate(() => (window as any).isBefore ?? 'new').catch(() => '')).toBe('new');
  expect(questions.join()).toContain('use your camera');
  await expect(off).toBeVisible();
  await start.click();
  await expect(page.locator('mm-video-camera')).toContainText('camera:');
  await page.locator('#add button').click();
  await expect(page.locator('#film')).toContainText('frame 1/1');
  // Under it is the wiring, all in view, and what was filmed
  await off.click();
  for (const id of ['add', 'camera', 'film']) await expect(editor.box(id)).toBeInViewport({ratio: 1});
  await expect(page.locator('#film')).toContainText('frame 1/1');
  // Others open as their wiring
  await page.goto('/#example/hello');
  await expect(on).toBeVisible();
  await expect(editor.box('circle')).toBeVisible();
});
