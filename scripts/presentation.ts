// Takes the screenshots of docs/presentation and saves its live demos, all
// from the running app: npm run dev, then node scripts/presentation.ts
// (legacy-camdoodle and together were taken by hand.)
import {writeFile} from 'node:fs/promises';
import {chromium, type Locator, type Page} from '@playwright/test';

const base = process.env.BASE ?? 'http://localhost:8010/';
const out = new URL('../docs/presentation/', import.meta.url).pathname;
const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});

async function open(hash: string, theme = 'meemoo-2012', size = {width: 1440, height: 900}) {
  const context = await browser.newContext({
    viewport: size,
    permissions: ['camera'],
    acceptDownloads: true,
  });
  const page = await context.newPage();
  await page.addInitScript((id) => localStorage.setItem('meemoo.theme', id), theme);
  await page.goto(base + hash);
  await page.waitForTimeout(1200);
  return page;
}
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
const middle: Clip = {x: 340, y: 230, width: 760, height: 440};
const tab = (page: Page, name: string) => page.getByRole('button', {name, exact: true});

// The same app in every theme
for (const theme of ['meemoo-2012', 'mac-classic', 'windows-me', 'blender']) {
  const page = await open('#example/camdoodle', theme);
  await page.getByText('start camera').click();
  await page.waitForTimeout(700);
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
  const page = await open('#example/lissajous');
  await look(page, '[data-group=sines]');
  await shoot(page, 'group-closed', middle);
  await page.locator('[data-group=sines] .expand').click();
  await page.waitForTimeout(300);
  await tab(page, 'tidy').click();
  await page.waitForTimeout(1500);
  await look(page, '[data-group=sines]');
  await shoot(page, 'group-open', middle);
  await page.context().close();
}

// The code of a node, beside it
{
  const page = await open('#example/hello');
  await page.getByLabel('controls of circle').click();
  await page.getByLabel('code of circle').click();
  await page.locator('.cm-content').waitFor();
  await page.waitForTimeout(500);
  await shoot(page, 'code');
  await page.context().close();
}

// Before and after tidy: an example, shaken
{
  const page = await open('#new');
  const example = await (await fetch(base + 'src/examples/lissajous.html')).text();
  let n = 0;
  const shaken = example.replace(/left:[\d.]+px;top:[\d.]+px/g, () => {
    n++;
    return `left:${100 + ((n * 7) % 5) * 330}px;top:${200 + ((n * 5) % 4) * 260}px`;
  });
  await tab(page, 'app').click();
  await page.locator('input[type=file][accept*=html]').setInputFiles({
    name: 'x.html',
    mimeType: 'text/html',
    buffer: Buffer.from(shaken),
  });
  await page.getByRole('button', {name: 'close menu'}).click();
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

// Live demos: placed for the slides, then saved with the app's own button
const demos: Record<string, string> = {
  hello: `<mm-graph data-title="Hello">
    <mm-ui-hslider id="size" value="60" max="140" style="left:20px;top:20px;width:300px;height:50px"></mm-ui-hslider>
    <mm-image-circle id="circle" x="150" y="150" fill="#29C6AD" style="left:20px;top:80px;width:300px;height:300px"></mm-image-circle>
    <mm-wire from="size" out="value" to="circle" in="r"></mm-wire></mm-graph>`,
};
{
  const lissajous = await (await fetch(base + 'src/examples/lissajous.html')).text();
  const places: Record<string, string> = {
    draw: 'left:20px;top:20px;width:140px;height:60px',
    'ratio-x': 'left:20px;top:100px;width:200px;height:50px',
    'ratio-y': 'left:20px;top:160px;width:200px;height:50px',
    curve: 'left:240px;top:20px;width:400px;height:400px',
  };
  let html = lissajous;
  for (const [id, style] of Object.entries(places)) {
    html = html.replace(new RegExp(`(id="${id}"[^>]*style=")[^"]*`), `$1${style}`);
  }
  // Only the controls and the picture show; the rest goes into the group
  const inner = ['clock', 'pen', 'paper'].map(
    (id) => html.match(new RegExp(`\\n\\s*<mm-[\\w-]+ id="${id}"[^>]*></mm-[\\w-]+>`))![0]
  );
  for (const node of inner) html = html.replace(node, '');
  demos.lissajous = html.replace(/(<mm-group[^>]*>)/, `$1${inner.join('')}`);
}
for (const [name, markup] of Object.entries(demos)) {
  for (const theme of name === 'hello'
    ? ['meemoo-2012']
    : ['meemoo-2012', 'mac-classic', 'windows-me', 'blender']) {
    const page = await open('#new', theme);
    await tab(page, 'app').click();
    await page.locator('input[type=file][accept*=html]').setInputFiles({
      name: 'x.html',
      mimeType: 'text/html',
      buffer: Buffer.from(markup),
    });
    await page.waitForTimeout(500);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', {name: 'save as HTML'}).click(),
    ]);
    await download.saveAs(`${out}live/${name}${name === 'hello' ? '' : `-${theme}`}.html`);
    await page.context().close();
  }
}

// On a phone
{
  const page = await open('#example/cam2gif', 'meemoo-2012', {
    width: 390,
    height: 844,
  });
  await page.waitForTimeout(400);
  await shoot(page, 'phone');
}
await browser.close();
