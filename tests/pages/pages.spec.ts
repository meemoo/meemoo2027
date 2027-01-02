// The examples as pages of their own, and any page that has mm-graph.js as its only script.
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect, test, type Page} from '@playwright/test';
import {
  elementsUrl,
  exampleNames,
  infoOf,
  pictureSize,
  pictureOf,
  portraitOf,
  portraitSize,
  featured,
  readExample,
  site,
  writePages,
} from '../../scripts/examplePages.ts';
import {serveChimera} from '../chimera.ts';
import {expectHum, humAddress, serveElsewhere} from '../elsewhere.ts';

const baseURL = `http://localhost:${process.env.PORT || 8011}/`;
/** Another origin than the login's, as for the real ones. */
const runs = baseURL.replace('localhost', '127.0.0.1');

/** What goes wrong in a page. Not what a machine without a graphics card says, the dev server, or Firefox of what leaving a page cut off, such as a melody that is being made. */
function watch(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      !/WebGL|No 3D head|WebSocket|\[vite\]|NS_BINDING_ABORTED|Navigated away from page/.test(message.text())
    )
      errors.push(message.text());
  });
  return errors;
}
/** All that is in the page runs, and every wire of the app holds. */
async function expectRunning(page: Page) {
  await expect(page.locator(':not(:defined)')).toHaveCount(0);
  await expect
    .poll(() =>
      page
        .locator('mm-wire')
        .evaluateAll((wires) => wires.filter((wire: any) => wire.status !== 'connected').length)
    )
    .toBe(0);
}

for (const name of exampleNames) {
  test(`the page of the example "${name}" runs, and its screw opens it in the editor [example-pages] [viewsource]`, async ({
    page,
  }) => {
    // The quartet is large, and loads four times
    test.setTimeout(120_000);
    await serveChimera(page);
    const errors = watch(page);
    for (const width of [1200, 390]) {
      await page.setViewportSize({width, height: 844});
      await page.goto(`${runs}examples/${name}.html`);
      await expectRunning(page);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      ).toBeLessThanOrEqual(0);
    }
    const app = readExample(name);
    // Boxes come from a script that the page makes itself: a blob
    await expect(
      page.locator('script[src]:not([src*="/nodes/"]):not([src*="@vite"]):not([src^="blob:"])')
    ).toHaveCount(1);
    const screw = page.locator('mm-viewsource a');
    await expect(screw).toHaveCount(1);
    await screw.click();
    await expect(page).toHaveURL(`${baseURL}view-source?url=${runs}examples/${name}.html`);
    await expect(page).toHaveTitle(`Meemoo: ${infoOf(app, 'title')}`);
    // Not while it is still loading: a browser may call that an error
    const editor = page.frameLocator('iframe[title="Meemoo editor"]');
    await expect(editor.locator('.canvas mm-wire').first()).toBeAttached();
    await expect(editor.locator('mm-graph :not(:defined)')).toHaveCount(0, {timeout: 20_000});
    await page.goBack();
    await expectRunning(page);
    expect(errors).toEqual([]);
  });
}

test('an example page says what a link to it shows elsewhere [example-pages]', async ({page, request}) => {
  for (const name of exampleNames) {
    const text = await (await request.get(`${runs}examples/${name}.html`)).text();
    const app = readExample(name);
    await page.setContent(text.replace(/<script[^>]*src[^>]*><\/script>/, ''));
    const head = await page.evaluate(() => ({
      canonical: document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href,
      ...Object.fromEntries(
        [...document.querySelectorAll('meta[content]')].map((meta) => [
          meta.getAttribute('property') ?? meta.getAttribute('name'),
          meta.getAttribute('content'),
        ])
      ),
    }));
    const address = `${site}examples/${name}`;
    expect(head).toMatchObject({
      canonical: `${address}.html`,
      'og:url': `${address}.html`,
      'og:type': 'website',
      'og:image': `${address}.jpg`,
      'og:image:width': '1200',
      'og:image:height': '630',
      'twitter:card': 'summary_large_image',
    });
    expect(head).toHaveProperty(['og:title'], await page.locator('mm-graph').getAttribute('data-title'));
    expect(head).toHaveProperty(
      ['og:description'],
      await page.locator('mm-graph').getAttribute('data-description')
    );
    // It is the app as it was written: only its screw is told where the editor is
    expect(text.replace(/ editor="[^"]*"/, '')).toContain(app.trim());
    const picture = await request.get(`${runs}examples/${name}.jpg`);
    expect(picture.headers()['content-type']).toBe('image/jpeg');
    const size = await page.evaluate(
      async (data) => {
        const image = new Image();
        image.src = `data:image/jpeg;base64,${data}`;
        await image.decode();
        return {width: image.naturalWidth, height: image.naturalHeight};
      },
      (await picture.body()).toString('base64')
    );
    expect(size).toEqual(pictureSize);
  }
});

test('the gallery shows those that are featured, in portrait, and leads to them [example-pages]', async ({
  page,
}) => {
  const errors = watch(page);
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(`${runs}examples/`);
  const links = page.locator('li a');
  expect(await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')))).toEqual(
    featured.map((name) => `/examples/${name}.html`)
  );
  await expect
    .poll(() =>
      page
        .locator('img')
        .evaluateAll((all: HTMLImageElement[]) => all.map((img) => [img.naturalWidth, img.naturalHeight]))
    )
    .toEqual(featured.map(() => [portraitSize.width, portraitSize.height]));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('link', {name: 'cam to gif'}).click();
  await expect(page).toHaveURL(`${runs}examples/cam2gif.html`);
  await expectRunning(page);
  expect(errors).toEqual([]);
});

test('the pages run on a server that has nothing but them [example-pages] [page-loader]', async ({page}) => {
  const folder = mkdtempSync(join(tmpdir(), 'meemoo-pages-'));
  try {
    // What else the site has there stays
    mkdirSync(join(folder, 'examples'));
    writeFileSync(join(folder, 'examples/older.html'), 'older');
    writePages(folder);
    expect(readdirSync(join(folder, 'examples')).sort()).toEqual(
      [
        'index.html',
        'older.html',
        ...featured.flatMap((name) => [`${name}.html`, `${name}.jpg`, `${name}-portrait.jpg`]),
      ].sort()
    );
    // A page of the site includes this: all it leads to and shows is there
    const gallery = readFileSync(join(folder, '_includes/examples.html'), 'utf8');
    const paths = [...gallery.matchAll(/(?:href|src)="([^"]*)"/g)].map(([, path]) => path);
    expect(paths).toHaveLength(featured.length * 2);
    expect(paths.filter((path) => !existsSync(join(folder, path)))).toEqual([]);
    const errors = watch(page);
    await page.route('https://meemoo.org/**', (route) =>
      route.fulfill({
        path: join(folder, new URL(route.request().url()).pathname),
        headers: {'Access-Control-Allow-Origin': '*'},
      })
    );
    // The tag of this version, as it will be
    const released = elementsUrl.replace(/mm-graph\.js$/, '');
    await page.route('https://cdn.jsdelivr.net/**', (route) => {
      const url = route.request().url();
      return url.startsWith(released)
        ? route.fulfill({
            path: join('elements', url.slice(released.length)),
            headers: {'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/javascript'},
          })
        : route.abort();
    });
    await serveChimera(page);
    await page.route('https://app.meemoo.org/**', (route) =>
      route.fulfill({contentType: 'text/html', body: 'editor'})
    );
    for (const name of featured) {
      await page.goto(`${site}examples/${name}.html`);
      await expectRunning(page);
    }
    expect(errors).toEqual([]);
    await page.locator('mm-viewsource a').click();
    await expect(page).toHaveURL(
      `https://app.meemoo.org/view-source?url=https://meemoo.org/examples/${featured.at(-1)}.html`
    );
  } finally {
    rmSync(folder, {recursive: true});
  }
});

test('an example has its pictures, the featured ones also in portrait [example-pages]', () => {
  for (const name of exampleNames) {
    expect(existsSync(pictureOf(name)), name).toBe(true);
    expect(existsSync(portraitOf(name)), name).toBe(featured.includes(name));
  }
});

const ownPage = (inside: string) => `<!doctype html><meta charset="utf-8">
<script type="module" src="${runs}examples/elements/mm-graph.js"></script>
<mm-graph layout="lid">${inside}</mm-graph>`;
const show = async (page: Page, inside: string) => {
  await page.route(`${runs}own.html`, (route) =>
    route.fulfill({contentType: 'text/html', body: ownPage(inside)})
  );
  await page.goto(`${runs}own.html`);
};

test('one script tag loads nodes, nodes written in the app, and boxes [page-loader] [box-kind] [node-code]', async ({
  page,
}) => {
  const errors = watch(page);
  // The first imports the second, which comes after it; the box is made of one of them
  await show(
    page,
    `<script type="text/mm-source" data-tag="my-double">
import {MmHalf} from './my-half.js';
import {
  kebab,
} from '../lib/types.js';
export class MyDouble extends MmHalf {
  static info = {title: kebab('myDouble'), description: 'x'};
  onX(x) { this.emit('y', x * 2); }
}
MyDouble.define('my-double');
</script>
<script type="text/mm-source" data-tag="my-half">
import {MmElement} from '../mm-element.js';
export class MmHalf extends MmElement {
  static info = {title: 'half', description: 'x'};
  static inputs = {x: {type: 'float'}};
  static outputs = {y: {type: 'float', retain: true}};
  onX(x) { this.emit('y', x / 2); }
}
MmHalf.define('my-half');
</script>
<template data-box="my-box" data-title="box" data-ports="in:d:x out:d:y"><my-double id="d"></my-double></template>
<mm-ui-hslider id="s" lid min="0" max="100" value="21"></mm-ui-hslider>
<my-box id="b"></my-box>
<mm-ui-number id="n" lid></mm-ui-number>
<mm-wire from="s" out="value" to="b" in="x"></mm-wire>
<mm-wire from="b" out="y" to="n" in="value"></mm-wire>`
  );
  await expectRunning(page);
  await expect.poll(() => page.locator('#n').evaluate((node: any) => node.values.value)).toBe(42);
  expect(errors).toEqual([]);
});

test('elements of another repository have our base, and one that is not there stops nothing [page-loader] [element-from-url]', async ({
  page,
}) => {
  const errors = watch(page);
  const ours: string[] = [];
  page.on('request', (request) => ours.push(request.url()));
  await serveElsewhere(page);
  await show(
    page,
    `<x-hum id="hum" data-module="${humAddress}"></x-hum><mm-audio-out id="out" lid></mm-audio-out>
<x-gone id="gone" data-module="${humAddress.replace('x-hum', 'x-gone')}"></x-gone>
<mm-wire from="hum" out="audio" to="out" in="audio"></mm-wire>`
  );
  await expectHum(page);
  for (const file of ['/mm-element.js', '/lib/sound.js'])
    expect(ours.filter((url) => url.endsWith(file))).toHaveLength(1);
  expect(errors.filter((error) => !/404|<x-gone>/.test(error))).toEqual([]);
});

test('a tag without a file stops nothing else [page-loader]', async ({page}) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  await show(
    page,
    `<mm-ui-hslider id="s" lid value="0.5"></mm-ui-hslider><mm-no-such id="a"></mm-no-such><other-thing id="b"></other-thing>
<mm-wire from="s" out="value" to="a" in="x"></mm-wire>`
  );
  await expect.poll(() => page.locator('#s').evaluate((node: any) => node.values?.value)).toBe(0.5);
  await expect(page.locator('mm-wire')).toHaveJSProperty('status', 'pending');
  // Only our own are in that folder
  expect(asked).toContain('/examples/elements/nodes/mm-no-such.js');
  expect(asked.filter((path) => path.includes('other-thing'))).toEqual([]);
});
