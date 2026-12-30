// The picture that a link to an example shows elsewhere: public/examples/<name>.jpg.
//
//   npm run pictures              takes those that are missing, or older than their example
//   npm run pictures -- hello     takes this one again
//
// With --check it only says which are missing or old. A picture holds a mark of the example
// it was taken of, so nothing else has to be kept. The camera sees the paper creature of video-tour/.
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import type {Page} from '@playwright/test';
import {exampleNames, infoOf, pictureSize, readExample} from './examplePages.ts';

const {width, height} = pictureSize;
const folder = new URL('../public/examples/', import.meta.url);
const fileOf = (name: string) => new URL(`${name}.jpg`, folder);

/** A comment at the start of the jpg, which programs that show it skip. */
const markOf = (name: string) =>
  Buffer.from(`meemoo example ${createHash('sha256').update(readExample(name)).digest('hex')}`);
const withMark = (jpg: Buffer, mark: Buffer) =>
  Buffer.concat([jpg.subarray(0, 2), Buffer.from([0xff, 0xfe, 0, mark.length + 2]), mark, jpg.subarray(2)]);
const isFresh = (name: string) =>
  existsSync(fileOf(name)) && readFileSync(fileOf(name)).subarray(0, 200).includes(markOf(name));

/**
 * What someone does before the picture is taken, where it is not `play`: a new example needs
 * nothing here, unless another moment shows it better.
 */
const inUse: Record<string, (page: Page) => Promise<void>> = {};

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
      const said = infos.filter((text) => /\d%/.test(text)).join();
      if (said !== state.said) Object.assign(state, {said, since: Date.now()});
      return Date.now() - state.since! > (said ? 8000 : 1000);
    },
    null,
    {timeout: 300_000}
  );

async function take(names: string[]) {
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
  const open = async (name: string, zoom: number) => {
    const page = await browser.newPage({
      viewport: {width: width / zoom, height: height / zoom},
      deviceScaleFactor: zoom,
    });
    // Its name would be the path of the film
    await page.addInitScript(() =>
      Object.defineProperty(MediaDeviceInfo.prototype, 'label', {get: () => 'webcam'})
    );
    await page.goto(`http://127.0.0.1:${port}/examples/${name}.html`);
    await page.waitForFunction(() => !document.querySelector(':not(:defined)'));
    return page;
  };
  try {
    mkdirSync(folder, {recursive: true});
    for (const name of names) {
      // As large as shows all of it, also once it is in use
      let page!: Page;
      for (const zoom of [2, 1.5, 1.2, 1, 0.75, 0.6]) {
        await page?.close();
        page = await open(name, zoom);
        const fits = () => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight);
        if (!(await fits())) continue;
        await (inUse[name] ?? play)(page);
        if (await fits()) break;
      }
      // No finger rests on what was pressed
      await page.mouse.move(0, 0);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      const jpg = await page.screenshot({type: 'jpeg', quality: 85});
      writeFileSync(fileOf(name), withMark(jpg, markOf(name)));
      console.log(`✓ public/examples/${name}.jpg, ${Math.round(jpg.length / 1000)} kB`);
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
    ...(isFresh(name) ? [] : [`public/examples/${name}.jpg is missing or old: run npm run pictures`]),
  ]);
  for (const problem of problems) console.error(`✗ ${problem}`);
  if (problems.length) process.exit(1);
  console.log(`✓ ${exampleNames.length} example pages`);
} else {
  const unknown = args.find((name) => !exampleNames.includes(name));
  if (unknown) throw new Error(`There is no src/examples/${unknown}.html`);
  await take(args.length ? args : exampleNames.filter((name) => !isFresh(name)));
}
