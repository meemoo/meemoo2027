// Finishes the examples: the page around each app, and its pictures. src/examples/<name>.jpg is
// what a link to it shows elsewhere, and <name>-portrait.jpg is for the gallery, if it is featured.
//
//   npm run pictures              takes the pictures that are missing: delete one for a new one
//   npm run pictures -- hello     takes those of this one again
//
// With --check it only says what there is to do. The camera sees the paper creature of video-tour/.
import {existsSync, writeFileSync} from 'node:fs';
import {basename} from 'node:path';
import type {Page} from '@playwright/test';
import {
  complete,
  exampleNames,
  featured,
  infoOf,
  isComplete,
  pictureOf,
  pictureSize,
  portraitOf,
  portraitSize,
  readExample,
} from './examplePages.ts';

/** The pictures an example should have. */
const picturesOf = (name: string) => [
  {file: pictureOf(name), size: pictureSize, portrait: false},
  ...(featured.includes(name) ? [{file: portraitOf(name), size: portraitSize, portrait: true}] : []),
];
type Shot = {name: string} & ReturnType<typeof picturesOf>[number];
const shots: Shot[] = exampleNames.flatMap((name) => picturesOf(name).map((shot) => ({name, ...shot})));
const isMissing = ({file}: Shot) => !existsSync(file);
const pathOf = ({file}: Shot) => `src/examples/${basename(file.pathname)}`;

/**
 * What someone does before the picture is taken, where it is not `play`: a new example needs
 * nothing here, unless another moment shows it better.
 */
const inUse: Record<string, (page: Page) => Promise<void>> = {
  // These three show the drawing they start with: it is bolder than what the camera sees
  teleprinter: (page) => page.waitForTimeout(2000),
  'one-two-four-eight': async (page) => {
    await page.locator('#fold input').fill('0.09');
    await page.waitForTimeout(3000);
  },
  'pixel-wiggle': async (page) => {
    await page.locator('#wiggle button').click();
    // At its widest
    await page.waitForFunction(() => document.querySelector<HTMLInputElement>('#steer input')?.value === '3');
    await page.waitForTimeout(200);
  },
  'mic-check': async (page) => {
    await page.locator('#mic button').first().click();
    // The browser's own microphone beeps
    await page.waitForFunction(() => {
      const sizes = ['low', 'middle', 'high'].map((id) => document.querySelector<any>(`#${id}`).values.r);
      return Math.max(...sizes) > 130;
    });
  },
  'thin-walls': async (page) => {
    for (const neighbour of ['holm', 'ilse', 'bruno', 'oona'])
      await page.locator(`#${neighbour} input`).click();
    await page.waitForTimeout(1500);
  },
  'rainbow-roller': async (page) => {
    // In one cell of the pattern, the third from the left: the others mirror it
    const wall = (await page.locator('#hand').boundingBox())!;
    const cell = wall.width / 6;
    const at = (x: number, y: number) => [wall.x + (2 + x) * cell, wall.y + y * cell] as const;
    await page.mouse.move(...at(0.12, 0.3));
    await page.mouse.down();
    // A wave, slowly enough to go through all colors
    for (let t = 0; t <= 1; t += 0.02) {
      await page.mouse.move(...at(0.12 + t * 0.76, 0.5 - Math.cos(t * 9) * 0.22));
      await page.waitForTimeout(35);
    }
    await page.mouse.up();
    await page.waitForTimeout(500);
  },
};
/** Those that make themselves as small as the window: this much of it shows them best. */
const zoomOf: Record<string, number> = {teleprinter: 1, 'one-two-four-eight': 0.75, 'rainbow-roller': 1};
/** In portrait these are best as on a phone, even if that cuts off what is further down. */
const asOnPhone = ['cam2gif', 'quartet', 'one-two-four-eight'];

/** Starts the camera if there is one, and presses the first button of the app. */
async function play(page: Page) {
  const camera = page.locator('mm-camera #start button');
  const button = page.locator('mm-graph:not(.mm-inside) > mm-ui-button button').first();
  if (await camera.isVisible()) {
    await camera.click();
    await page.waitForTimeout(1500);
  }
  // What collects pictures needs some: the creature moves every half second
  const presses = (await page.locator('mm-animation').count()) ? 7 : 1;
  for (let i = 0; i < presses && (await button.isVisible()); i++) {
    await button.click();
    await page.waitForTimeout(600);
  }
  await isReady(page);
  await page.waitForTimeout(4000);
}

/** Some have work to do first, and say how far they are: until that is over, or has long stood still. */
const isReady = (page: Page) =>
  page.waitForFunction(
    () => {
      const state = window as {said?: string; since?: number};
      const infos = [...document.querySelectorAll('.mm-info')].map((info) => info.textContent!);
      const said = infos.filter((text) => /\d%\s*$/.test(text)).join();
      if (said !== state.said) Object.assign(state, {said, since: Date.now()});
      return Date.now() - state.since! > (said ? 8000 : 1000);
    },
    null,
    {timeout: 300_000}
  );

async function take(shots: Shot[]) {
  // Only here: the check runs where there may be no browser
  const {chromium} = await import('@playwright/test');
  const {createServer} = await import('vite');
  const {prepareCamera} = await import('../video-tour/camera.ts');
  await prepareCamera(false);
  const server = await createServer({logLevel: 'error', server: {port: 0}});
  await server.listen();
  const {port} = server.httpServer!.address() as {port: number};
  const film = new URL('../video-tour/out/camera.mjpeg', import.meta.url).pathname;
  const browser = await chromium.launch({
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${film}`,
    ],
  });
  const open = async ({name, size: {width, height}}: Shot, zoom: number) => {
    const page = await browser.newPage({
      viewport: {width: Math.round(width / zoom), height: Math.round(height / zoom)},
      deviceScaleFactor: zoom,
    });
    // Its name would be the path of the film
    await page.addInitScript(() =>
      Object.defineProperty(MediaDeviceInfo.prototype, 'label', {
        get() {
          return this.kind === 'videoinput' ? 'webcam' : 'microphone';
        },
      })
    );
    await page.goto(`http://127.0.0.1:${port}/examples/${name}.html`);
    await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
    return page;
  };
  try {
    for (const shot of shots) {
      const {name, portrait} = shot;
      const whole = !portrait || !asOnPhone.includes(name);
      // As large as shows all of it, also once it is in use
      let page!: Page;
      for (const zoom of whole ? [2, 1.5, 1.2, 1, 0.75, 0.6] : [2]) {
        if (whole && zoom > zoomOf[name]) continue;
        await page?.close();
        page = await open(shot, zoom);
        const fits = async () =>
          !whole || (await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
        if (!(await fits())) continue;
        await (inUse[name] ?? play)(page);
        if (await fits()) break;
      }
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.evaluate(() => scrollTo(0, 0));
      // Pointing at the screw, which says whose this is. In the gallery that is clear
      if (!portrait) await page.locator('mm-viewsource a').hover();
      await page.waitForTimeout(500);
      const jpg = await page.screenshot({type: 'jpeg', quality: 85});
      writeFileSync(shot.file, jpg);
      console.log(`✓ ${pathOf(shot)}, ${Math.round(jpg.length / 1000)} kB`);
      await page.close();
    }
  } finally {
    await browser.close();
    await server.close();
  }
}

const args = process.argv.slice(2);
if (args.includes('--check')) {
  const problems = exampleNames.flatMap((name) => [
    ...['title', 'description']
      .filter((key) => !infoOf(readExample(name), key))
      .map((key) => `src/examples/${name}.html has no data-${key}`),
    ...(isComplete(name) ? [] : [`src/examples/${name}.html is not a whole page: run npm run pictures`]),
  ]);
  problems.push(...shots.filter(isMissing).map((shot) => `${pathOf(shot)} is missing: run npm run pictures`));
  for (const problem of problems) console.error(`✗ ${problem}`);
  if (problems.length) process.exit(1);
  console.log(`✓ ${exampleNames.length} example pages`);
} else {
  const unknown = args.find((name) => !exampleNames.includes(name));
  if (unknown) throw new Error(`There is no src/examples/${unknown}.html`);
  exampleNames.filter((name) => !isComplete(name)).forEach(complete);
  const todo = shots.filter((shot) => (args.length ? args.includes(shot.name) : isMissing(shot)));
  if (todo.length) await take(todo);
}
