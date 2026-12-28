// The animation of the library is a box, and what makes files of it is another.
import {readFile} from 'node:fs/promises';
import type {Page} from '@playwright/test';
import {app, codeText, expect, node, test, wire, type Editor} from './editor.ts';

const film = app(
  node('mm-image-circle', 'dot', 0, 0, 'fill="#ff0000"'),
  node('mm-animation', 'film', 500, 0, 'lid fps="6"', 320, 420),
  node('mm-animation-export', 'files', 900, 0, 'lid', 240, 160),
  wire('dot', 'image', 'film', 'push'),
  wire('film', 'animation', 'files', 'animation')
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
  const files = page.locator('#files');
  await files.getByRole('button', {name: 'make gif'}).click();
  await files.getByRole('button', {name: 'make spritesheet'}).click();
  await expect(files.getByRole('link')).toHaveText([
    'download meemoo.gif',
    'download meemoo-spritesheet.png',
  ]);
  await expect(files.locator('figure img').last()).toHaveJSProperty('naturalWidth', 200);
  expect(errors).toEqual([]);
});

test('one looks into the animation and its export, and makes both one\u2019s own [box-library] [box-inside]', async ({
  editor,
}) => {
  const {page} = editor;
  const back = () => path(editor).getByRole('button').first().click();
  const lift = (id: string) =>
    page.getByRole('button', {name: `take the lid off ${id}`, exact: true}).click();
  await editor.load(film);
  expect(await sourceOf(editor)).not.toMatch(/template/);
  await lift('film');
  await expect(path(editor)).toContainText('to look at and try');
  await expect(editor.title('frames')).toHaveText('frames');
  // The same frames, and what is tried works
  await expect(page.locator('#player')).toContainText('frame 1/1');
  await page.locator('#play button').click();
  await expect(page.locator('#player')).toHaveAttribute('playing');
  await page.getByRole('button', {name: 'make variation'}).click();
  await expect(page.locator('my-animation')).toHaveCount(1);
  await back();
  await lift('files');
  await expect.poll(() => editor.bay('in')).toEqual(['animation', 'encodeGif', 'encodeSpritesheet']);
  await page.locator('#makeGif button').click();
  await expect(page.locator('#gifs figure img')).toHaveJSProperty('naturalWidth', 100);
  await page.getByRole('button', {name: 'make variation'}).click();
  await expect(page.locator('my-animation-export')).toHaveCount(1);
  await editor.select('makeSheet');
  await page.keyboard.press('Delete');
  await expect(page.locator('my-animation-export #makeSheet')).toHaveCount(0);
  await back();
  await expect(path(editor)).toHaveCount(0);
  const source = await sourceOf(editor);
  expect(source).toMatch(/<my-animation id="film" lid fps="6"/);
  expect(source).toMatch(/<template data-box="my-animation-export"/);
  // It still collects, and the other still gets it
  await page.locator('#dot').evaluate((dot: any) => (dot.fill = '#0000ff'));
  await expect(page.locator('my-animation')).toContainText(/frame \d\/2/);
  await page.locator('#makeGif button').click();
  await expect(page.locator('my-animation-export')).toContainText('2 frames');
});

test('the animation of an old app is these two now, wired as it was, and plays by itself if it did [animation] [import-json]', async ({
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
        {id: 4, src: 'meemoo:ui/button', x: 0, y: 1100, state: {label: 'save it'}},
        {id: 5, src: 'meemoo:image/in', x: 900, y: 700},
      ],
      edges: [
        {source: [1, 'image'], target: [2, 'push']},
        {source: [3, 'bang'], target: [2, 'clear']},
        {source: [4, 'bang'], target: [2, 'sendGif']},
        {source: [2, 'gif'], target: [5, 'url']},
      ],
    }),
    'old.json'
  );
  const film = page.locator('mm-animation#animation');
  await expect(film).toContainText('frame 1/1');
  await expect(film).toContainText('6 fps');
  await expect(film.getByLabel('pingpong')).toBeChecked();
  await expect(film.locator('mm-animation-player')).toHaveAttribute('playing');
  await expect.poll(() => editor.statuses()).toEqual(Array(5).fill('connected'));
  await page.getByRole('button', {name: 'save it'}).click();
  await expect(page.locator('#export figure img')).toHaveJSProperty('naturalWidth', 100);
  await expect
    .poll(() => page.locator('#in').evaluate((image: any) => image.values.url))
    .toMatch(/^data:image\/gif/);
  await page.getByRole('button', {name: 'start over'}).click();
  await expect(film).toContainText('frame 0/0');
  // The same in markup
  await editor.load(app(node('mm-variable-animation', 'film', 0, 0, 'lid length="3"', 320, 420)));
  await expect(page.locator('mm-animation#film')).toHaveAttribute('length', '3');
  await expect(page.locator('mm-animation-export')).toHaveCount(1);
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
  await page.locator('#export').getByRole('button', {name: 'make gif'}).click();
  const gif = page.locator('#export figure img');
  await expect(gif).toHaveJSProperty('naturalWidth', 640);
  // Its size is up to the app, not to our panels
  expect((await gif.boundingBox())!.width).toBeGreaterThan(150);
});

test('cam to gif: one creature sleeps until there is something to see, and prints out of its mouth [examples] [app-style]', async ({
  editor,
}) => {
  const {page} = editor;
  await drawnCamera(page);
  await editor.load(await readFile('src/examples/cam2gif.html', 'utf8'));
  await page.getByRole('button', {name: 'put the lid on'}).click();
  // Awake it blinks
  const mood = () =>
    page.locator('#camera').evaluate((camera) => getComputedStyle(camera, '::before').animationName);
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
  expect(await mood()).toBe('none');
  await expect(page.locator('#add button')).toBeHidden();
  await page.locator('#camera #start button').click();
  await expect.poll(mood).toBe('blink');
  await page.locator('#add button').click();
  await page.locator('#film').getByRole('button', {name: 'play'}).click();
  await expect.poll(mood).toBe('look');
  await page.locator('#export').getByRole('button', {name: 'make gif'}).click();
  await expect(page.locator('#gifs figure img')).toHaveJSProperty('naturalWidth', 500);
  await page.locator('#export').getByRole('button', {name: 'make spritesheet'}).click();
  await expect(page.locator('#sheets figure img')).toHaveJSProperty('naturalWidth', 500);
  // What it looks at is beside what it remembers, and what it prints is below
  const [screen, player, screw] = [await box('#screen'), await box('#player'), await box('#screw')];
  expect(player.y).toBe(screen.y);
  expect(player.x).toBeGreaterThan(screen.x + screen.width);
  expect(screw.y).toBeGreaterThan(player.y + player.height);
  expect(screw.x).toBeGreaterThan(player.x + player.width - screw.width);
  await expect.poll(async () => (await box('#gifs')).y - (await box('#sheets')).y).toBeGreaterThan(100);
  expect((await box('#sheets')).y).toBeGreaterThan(screw.y);
  // With less room one is below the other: beside a panel, and on a phone
  const isBelow = async () => (await box('#player')).y > (await box('#screen')).y + 300;
  await editor.shell.setViewportSize({width: 900, height: 900});
  expect(await isBelow()).toBe(false);
  await editor.openPanel('source');
  await expect.poll(isBelow).toBe(true);
  await editor.closePanel();
  await expect.poll(isBelow).toBe(false);
  await editor.shell.setViewportSize({width: 390, height: 844});
  await expect.poll(isBelow).toBe(true);
});

test('an example with a look opens with its lid on, and its camera is one press and one yes away [examples] [lid]', async ({
  editor,
}) => {
  const {page} = editor;
  const off = page.getByRole('link', {name: 'take the lid off', exact: true});
  const questions: string[] = [];
  page.on('dialog', (dialog) => {
    questions.push(dialog.message());
    dialog.accept();
  });
  await editor.open('#example/cam2gif');
  await expect(off).toBeVisible();
  await page.locator('#camera #start button').click();
  await expect(page.locator('mm-video-camera')).toContainText('camera:');
  expect(questions).toEqual([expect.stringContaining('use your camera')]);
  await page.locator('#add button').click();
  await expect(page.locator('#film')).toContainText('frame 1/1');
  // Under it is the wiring, all in view, and what was filmed
  await off.click();
  for (const id of ['add', 'camera', 'film', 'export', 'screw'])
    await expect(editor.box(id)).toBeInViewport({ratio: 1});
  await expect(page.locator('#film')).toContainText('frame 1/1');
  // Others open as their wiring
  await page.goto('/#example/hello');
  await expect(page.getByRole('button', {name: 'put the lid on'})).toBeVisible();
  await expect(editor.box('circle')).toBeVisible();
});
