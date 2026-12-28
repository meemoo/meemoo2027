// Takes the screenshots of docs/presentation and saves its live demos, all
// from the running app: npm run dev, then node scripts/presentation.ts
// (legacy-camdoodle and together were taken by hand.)
import {readFile, writeFile} from 'node:fs/promises';
import {chromium, type Locator, type Page} from '@playwright/test';
import {Editor} from '../tests/editor/editor.ts';

const base = process.env.BASE ?? 'http://localhost:8010/';
const out = new URL('../docs/presentation/', import.meta.url).pathname;
const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});

async function start(hash: string, theme = 'meemoo-2012', size = {width: 1440, height: 900}) {
  const context = await browser.newContext({
    viewport: size,
    permissions: ['camera'],
    acceptDownloads: true,
  });
  const editor = new Editor(await context.newPage());
  const {page} = editor;
  page.on('dialog', (dialog) => dialog.accept());
  await page.addInitScript((id) => localStorage.setItem('meemoo.theme', id), theme);
  await page.goto(base + hash);
  await page.waitForTimeout(1200);
  return editor;
}
/** Starts the camera with this button. The first time a person is asked, and the app starts again. */
async function film(page: Page, button: Locator) {
  await button.click();
  await page.waitForTimeout(2500);
  await button.click();
  await page.waitForTimeout(700);
}
const open = async (...how: Parameters<typeof start>) => (await start(...how)).page;
const center = async (locator: Locator) => {
  const box = (await locator.boundingBox())!;
  return {x: box.x + box.width / 2, y: box.y + box.height / 2};
};
async function drag(page: Page, from: {x: number; y: number}, to: {x: number; y: number}) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, {steps: 5});
  await page.mouse.move(to.x, to.y, {steps: 5});
  await page.mouse.up();
}
type Clip = {x: number; y: number; width: number; height: number};
/** Saves WebP, a fifth of the size of PNG; the browser converts it. */
async function shoot(page: Page, name: string, clip?: Clip) {
  const png = (await page.screenshot({clip})).toString('base64');
  const blank = await page.context().newPage();
  const webp = await blank.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.85).split(',')[1];
  }, png);
  await blank.close();
  await writeFile(`${out}shots/${name}.webp`, Buffer.from(webp, 'base64'));
}
/** Scrolls the canvas until this is in the middle. */
async function look(page: Page, selector: string) {
  const {x, y} = await center(page.locator(selector).first());
  await page.mouse.move(700, 850);
  await page.mouse.wheel(x - 720, y - 450);
  await page.waitForTimeout(300);
}
/** A box with something of what is beside it. */
async function around(locator: Locator): Promise<Clip> {
  const {x, y} = await center(locator);
  return {x: x - 380, y: y - 260, width: 760, height: 520};
}
const tab = (page: Page, name: string) => page.getByRole('button', {name, exact: true});

// The same app in every theme
for (const theme of ['meemoo-2012', 'mac-classic', 'windows-me', 'blender']) {
  const page = await open('#example/camdoodle', theme);
  await film(page, page.getByText('start camera'));
  await page.getByText('Send image').click();
  await page.waitForTimeout(500);
  await page.locator('.canvas').click({position: {x: 5, y: 890}});
  await page.keyboard.press('f');
  await page.locator('[data-node=paint] .node-name').click();
  await page.waitForTimeout(300);
  await shoot(page, `theme-${theme}`);
  await page.context().close();
}

// Loose wires, a probe, and what fits
{
  const page = await open('#example/hello');
  const port = page.locator('[data-node=size] [data-side=out][data-port=value] .hole');
  const from = await center(port);
  await drag(page, from, {x: from.x + 90, y: from.y + 130});
  const near: Clip = {x: from.x - 330, y: from.y - 210, width: 760, height: 440};
  await page.waitForTimeout(300);
  await shoot(page, 'loose', near);
  await page.locator('.loose .plug').click();
  await page.waitForTimeout(900);
  await shoot(page, 'loose-offers', {...near, y: near.y + 140});
  await page.context().close();
}

// A group, open and closed
{
  const page = await open('#example/mirror');
  await film(page, page.locator('#start button').first());
  await tab(page, 'tidy').click();
  await page.waitForTimeout(1500);
  await look(page, '[data-group=kaleidoscope]');
  await shoot(page, 'group-closed', await around(page.locator('[data-group=kaleidoscope]')));
  await page.getByRole('button', {name: 'take the lid off kaleidoscope'}).click();
  await page.waitForTimeout(300);
  await tab(page, 'tidy').click();
  await page.waitForTimeout(1500);
  await look(page, '[data-group=kaleidoscope]');
  await shoot(page, 'group-open', await around(page.locator('[data-group=kaleidoscope]')));
  await page.context().close();
}

// A box made an element, twice
{
  const editor = await start('#new');
  const {page} = editor;
  await editor.openText(await readFile(`${out}looks/stop-motion.html`, 'utf8'));
  await page.waitForTimeout(1200);
  await film(page, page.locator('#start button').first());
  await page.getByRole('button', {name: 'make an element of camera'}).click();
  const library = await editor.openPanel('library');
  await library.getByText('your own', {exact: true}).click();
  await library.getByRole('button', {name: 'camera', exact: true}).click();
  await editor.closePanel();
  await tab(page, 'tidy').click();
  await page.waitForTimeout(5000);
  await page.keyboard.press('f');
  for (const one of await page.locator('my-camera #start button:visible').all()) await one.click();
  await page.waitForTimeout(700);
  await shoot(page, 'kind');
  await page.context().close();
}

// Inside the camera of the library
{
  const editor = await start('#new', 'meemoo-2012', {width: 1700, height: 900});
  const {page} = editor;
  await editor.openText(`<mm-graph layout="lid" data-title="Stop-motion">
      <mm-camera id="camera" lid data-at="0,0" data-size="300,460"></mm-camera></mm-graph>`);
  await page.waitForTimeout(1200);
  await film(page, page.locator('mm-camera #start button'));
  await page.getByRole('button', {name: 'take the lid off camera', exact: true}).click();
  await page.waitForTimeout(700);
  await page.keyboard.press('f');
  await page.waitForTimeout(400);
  await shoot(page, 'camera-inside');
  await page.context().close();
}

// Inside the animation, and the box in that; the app that is made of both
{
  const editor = await start('#example/stop-motion', 'meemoo-2012', {width: 1700, height: 900});
  const {page} = editor;
  await film(page, page.locator('mm-camera #start button'));
  await page.getByRole('button', {name: 'take the lid off', exact: true}).click();
  for (let i = 0; i < 5; i++) {
    await page.locator('#capture button').click();
    await page.waitForTimeout(300);
  }
  await page.keyboard.press('f');
  await page.waitForTimeout(400);
  await shoot(page, 'stop-motion-wiring', {x: 180, y: 0, width: 1340, height: 900});
  await page.getByRole('button', {name: 'take the lid off film', exact: true}).click();
  await page.waitForTimeout(700);
  await page.keyboard.press('f');
  await page.waitForTimeout(400);
  await shoot(page, 'animation-inside', {x: 370, y: 0, width: 960, height: 900});
  await page.getByRole('button', {name: 'take the lid off export', exact: true}).click();
  await page.locator('#makeGif button').click();
  await page.waitForTimeout(1500);
  await page.keyboard.press('f');
  await page.waitForTimeout(400);
  await shoot(page, 'export-inside', {x: 0, y: 150, width: 1690, height: 600});
  await page.context().close();
}

// The code of a node, beside it
{
  const page = await open('#example/hello');
  await page.locator('[data-node=circle] .node-name').click();
  await page.getByLabel('take the lid off circle').click();
  await page.locator('.cm-content').waitFor();
  await page.waitForTimeout(500);
  await shoot(page, 'code');
  await page.context().close();
}

// Before and after tidy: an example, shaken
{
  const editor = await start('#new');
  const {page} = editor;
  const example = await (await fetch(base + 'src/examples/lissajous.html')).text();
  let n = 0;
  const shaken = example.replace(/data-at="[^"]*"/g, () => {
    n++;
    return `data-at="${100 + ((n * 7) % 5) * 330},${200 + ((n * 5) % 4) * 260}"`;
  });
  await editor.load(shaken);
  await page.waitForTimeout(600);
  await page.locator('.canvas').click({position: {x: 5, y: 890}});
  await page.keyboard.press('f');
  await page.waitForTimeout(200);
  await shoot(page, 'tidy-before');
  await tab(page, 'tidy').click();
  await page.waitForTimeout(2000);
  await page.mouse.click(700, 60);
  await page.keyboard.press('f');
  await page.waitForTimeout(300);
  await shoot(page, 'tidy-after');
  await page.context().close();
}

// Live demos, saved with the app's own button
const demos: Record<string, string> = {
  hello: await (await fetch(base + 'src/examples/hello.html')).text(),
};
demos.lissajous = await (await fetch(base + 'src/examples/lissajous.html')).text();
demos['stop-motion'] = await (await fetch(base + 'src/examples/stop-motion.html')).text();
// The same app without a look, and with two of its own
for (const look of ['panel', 'poster']) {
  const css = await readFile(`${out}looks/${look}.css`, 'utf8');
  demos[`lissajous-${look}`] = demos.lissajous.replace(/<mm-graph[^>]*>/, `$&<style>${css}</style>`);
}
for (const [name, markup] of Object.entries(demos)) {
  const editor = await start('#new');
  await editor.load(markup);
  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  // Their screw opens the editor as people have it, not this one
  const page = data.toString().replaceAll(`editor="${base}"`, 'editor="https://app.meemoo.org/"');
  await writeFile(`${out}live/${name}.html`, page);
  await editor.page.context().close();
}

// On a phone
{
  const page = await open('#example/cam2gif', 'meemoo-2012', {
    width: 390,
    height: 844,
  });
  await page.getByRole('button', {name: 'take the lid off', exact: true}).click();
  await page.waitForTimeout(400);
  await shoot(page, 'phone');
}
await browser.close();
