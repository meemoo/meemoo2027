// Named boxes: a group becomes an element, <my-camera>, that is used more than
// once. Also run in Firefox and WebKit.
import type {Page} from '@playwright/test';
import {app, codeText, Editor, expect, node, test, wire} from './editor.ts';

const css = '@scope {\n:scope { background: rgb(2, 2, 2); }\nmm-ui-button button { color: rgb(3, 3, 3); }\n}';
const group = `<mm-graph layout="lid" data-title="Test">
  <mm-ui-button id="shoot" lid label="shoot" data-at="0,0" data-size="160,50"></mm-ui-button>
  <mm-group id="camera" label="camera" lid data-ports="in:fit:width">
    <style>${css}</style>
    <mm-ui-button id="start" lid label="start" data-at="300,0" data-size="160,50"></mm-ui-button>
    <mm-camera id="source" resolution="80x60" data-at="600,0" data-size="200,200"></mm-camera>
    <mm-image-fit id="fit" lid width="40" height="30" data-at="900,0" data-size="160,100"></mm-image-fit>
  </mm-group>
  <mm-animation id="film" lid data-at="1300,0" data-size="260,300"></mm-animation>
  <mm-wire from="start" out="bang" to="source" in="start"></mm-wire>
  <mm-wire from="source" out="stream" to="fit" in="image"></mm-wire>
  <mm-wire from="shoot" out="bang" to="source" in="send"></mm-wire>
  <mm-wire from="source" out="image" to="film" in="push"></mm-wire>
</mm-graph>`;

const fakeCamera = (page: Page) =>
  page.addInitScript(() => {
    const state = ((window as any).camera = {started: 0});
    const devices = {
      async getUserMedia() {
        state.started++;
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = [80, 60];
        const context = canvas.getContext('2d')!;
        setInterval(() => context.fillRect(0, 0, 80, 60), 30);
        return canvas.captureStream(30);
      },
      enumerateDevices: async () => [],
    };
    Object.defineProperty(navigator, 'mediaDevices', {value: devices, configurable: true});
  });

const button = (editor: Editor, name: string) => editor.page.getByRole('button', {name, exact: true});
const steps = (editor: Editor) =>
  editor.page.getByRole('navigation', {name: 'boxes around this one'}).getByRole('button');

/** The app above, with the camera made an element, and a second one. */
async function twoCameras(editor: Editor) {
  const {page} = editor;
  await fakeCamera(page);
  await editor.load(group);
  await expect.poll(() => editor.statuses()).toEqual(Array(4).fill('connected'));
  await button(editor, 'make an element of camera').click();
  await expect(page.locator('my-camera')).toHaveCount(1);
  const library = await editor.openPanel('library');
  await library.getByText('your own', {exact: true}).click();
  await library.getByRole('button', {name: 'camera', exact: true}).click();
  await editor.closePanel();
  await expect(page.locator('my-camera')).toHaveCount(2);
  await expect.poll(() => editor.statuses()).toEqual(Array(6).fill('connected'));
}
/** What runs in each camera. */
const cameras = (page: Page) =>
  page.evaluate(() => ({
    started: (window as any).camera.started,
    each: [...document.querySelectorAll('my-camera')].map((camera: any) => ({
      live: Boolean(camera.graph.node('source')?.graph?.node('source')?.stream),
      width: camera.graph.node('fit')?.values.width,
    })),
  }));

test('a group becomes an element, wired as before and used again [box-kind]', async ({editor}) => {
  const {page} = editor;
  await twoCameras(editor);
  // The first took the place of the group, its wires with it
  await expect(editor.port('camera', 'in', 'send')).toBeVisible();
  await expect(editor.port('camera', 'in', 'width')).toBeVisible();
  await expect(editor.port('camera', 'out', 'image')).toBeVisible();
  expect(await editor.links()).toEqual(
    expect.arrayContaining(['shoot.bang>camera.send', 'camera.image>film.push'])
  );
  // Each runs by itself
  const ids = await page.locator('my-camera').evaluateAll((all) => all.map((one) => one.id));
  expect(ids[0]).toBe('camera');
  await page.locator('my-camera').first().getByRole('button', {name: 'start', exact: true}).click();
  await expect.poll(() => cameras(page)).toMatchObject({started: 1, each: [{live: true}, {live: false}]});
  await editor.value(ids[1], 'width').fill('20');
  await editor.value(ids[1], 'width').press('Enter');
  await expect.poll(() => cameras(page)).toMatchObject({each: [{width: 40}, {width: 20}]});
  await button(editor, 'shoot').click();
  await expect
    .poll(() => page.locator('#film').evaluate((film: any) => film.retained('animation').length))
    .toBe(1);
  // Undo makes it a group again
  for (const _ of Array(3)) await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('my-camera')).toHaveCount(0);
  await expect(page.locator('.group-frame')).toHaveCount(1);
});

test('all of a kind follow its wiring, and none of them restarts [box-kind-edit]', async ({editor}) => {
  const {page} = editor;
  await twoCameras(editor);
  for (const one of [0, 1])
    await page.locator('my-camera').nth(one).getByRole('button', {name: 'start', exact: true}).click();
  await expect.poll(() => cameras(page)).toMatchObject({started: 2, each: [{live: true}, {live: true}]});
  await page.evaluate(() => {
    (window as any).before = [...document.querySelectorAll('my-camera')].map((camera: any) => ({
      source: camera.graph.node('source'),
      stream: camera.graph.node('source').graph.node('source').stream,
    }));
  });

  await button(editor, 'take the lid off camera').click();
  await expect(steps(editor)).toHaveText(['Test', 'camera']);
  await expect(editor.title('source')).toBeVisible();
  await expect(editor.title('film')).toBeHidden();
  expect(await editor.bay('in')).toEqual(['width', 'send']);
  // The picture in here is that of the box itself, laid over its node
  const [content, live] = [
    (await editor.box('fit').locator('.node-content').boundingBox())!,
    (await page.locator('my-camera').first().locator('> mm-graph > #fit').boundingBox())!,
  ];
  expect(live.x).toBeCloseTo(content.x, 0);
  expect(live.y).toBeCloseTo(content.y, 0);
  await expect(editor.port('fit', 'in', 'image').locator('canvas')).toBeVisible();

  // Another value, another node, another wire
  await editor.value('fit', 'height').fill('12');
  await editor.value('fit', 'height').press('Enter');
  const library = await editor.openPanel('library');
  await library.getByRole('textbox', {name: 'search or url'}).fill('circle');
  await library.getByRole('button', {name: 'circle', exact: true}).click();
  await editor.closePanel();
  await page.keyboard.press('f');
  await editor.drag(
    editor.hole('source', 'out', 'stream'),
    await editor.center(editor.hole('circle', 'in', 'matte'))
  );
  const all = () =>
    page.locator('my-camera').evaluateAll((boxes: any[]) =>
      boxes.map(({graph}) => ({
        height: graph.node('fit').values.height,
        matte: graph.node('circle')?.values?.matte?.localName,
        wires: [...graph.querySelectorAll(':scope > mm-wire')].map((wire: any) => wire.status),
      }))
    );
  const changed = {height: 12, matte: 'canvas', wires: ['connected', 'connected', 'connected']};
  await expect.poll(all).toEqual([changed, changed]);

  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(steps(editor)).toHaveCount(0);
  await expect(editor.title('film')).toBeVisible();
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll('my-camera')].map((camera: any, i) => {
        const was = (window as any).before[i];
        const source = camera.graph.node('source');
        return (
          source === was.source && source.graph.node('source').stream === was.stream && was.stream.active
        );
      })
    )
  ).toEqual([true, true]);
  expect((await cameras(page)).started).toBe(2);
  // Out here it is a box with its lid on again
  await expect(page.locator('my-camera').first().locator('> mm-graph > #source')).toBeHidden();
  await expect(page.locator('my-camera').first()).toHaveCSS('background-color', 'rgb(2, 2, 2)');
});

test('in the file it is an element, and the saved page runs it [box-kind] [export-html]', async ({
  editor,
  browser,
}) => {
  const {page} = editor;
  await twoCameras(editor);
  const second = await page.locator('my-camera').nth(1).getAttribute('id');
  await editor.value(second!, 'width').fill('24');
  await editor.value(second!, 'width').press('Enter');
  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  const html = data.toString();
  expect(html).toMatch(/<template data-box="my-camera"/);
  expect(html).toMatch(/<my-camera id="camera" lid data-at/);
  expect(html).toMatch(/<my-camera id="[\w-]+" lid width="24"/);

  const alone = await browser.newPage();
  await fakeCamera(alone);
  await alone.setContent(html);
  // An init script needs a page that was gone to
  await alone.route('http://saved.example/', (route) =>
    route.fulfill({contentType: 'text/html', body: html})
  );
  await alone.goto('http://saved.example/');
  await expect.poll(() => cameras(alone)).toMatchObject({each: [{width: 40}, {width: 24}]});
  await alone.locator('my-camera').first().getByRole('button', {name: 'start', exact: true}).click();
  await expect.poll(() => cameras(alone)).toMatchObject({started: 1, each: [{live: true}, {live: false}]});
  await expect(alone.locator('my-camera').first()).toHaveCSS('background-color', 'rgb(2, 2, 2)');
  await expect(alone.locator('my-camera').first().locator('> mm-graph > #start button')).toHaveCSS(
    'color',
    'rgb(3, 3, 3)'
  );
  await expect(alone.locator('my-camera').first().locator('> mm-graph > #source')).toBeHidden();
  // As an element, for whoever writes code
  expect(
    await alone.evaluate(async () => {
      const camera = Object.assign(document.createElement('my-camera') as any, {id: 'mine'});
      camera.setAttribute('width', '10');
      document.body.append(camera);
      const start = camera.width;
      camera.width = 16;
      const pictures: number[] = [];
      camera.addEventListener('image', ({detail}: any) => pictures.push(detail.width));
      camera.graph.node('source').start();
      await new Promise((done) => setTimeout(done, 600));
      camera.send();
      return {start, now: camera.graph.node('fit').values.width, pictures};
    })
  ).toEqual({start: 10, now: 16, pictures: [80]});
  await alone.close();

  // And it opens again
  await editor.load(html);
  await expect(page.locator('my-camera')).toHaveCount(2);
  await editor.openPanel('source');
  await expect.poll(() => codeText(page)).toMatch(/<template data-box="my-camera"/);
});

test('boxes in boxes: one element is made of another [box-kind] [box-inside]', async ({editor}) => {
  const {page} = editor;
  await editor.load(
    app(
      `<template data-box="my-eye" id="eye" data-title="eye" data-ports="in:dot:r">
        <mm-image-circle id="dot" lid r="5" data-at="0,0" data-size="100,100"></mm-image-circle>
      </template>
      <template data-box="my-face" id="face" data-title="face" data-ports="in:left:r:left%20eye">
        <my-eye id="left" lid data-at="0,0" data-size="180,160"></my-eye>
        <my-eye id="right" lid r="9" data-at="400,0" data-size="180,160"></my-eye>
      </template>`,
      node('mm-ui-hslider', 'size', 0, 0, 'value="7" max="20"', 220, 50),
      node('my-face', 'me', 400, 0, 'lid', 240, 360),
      wire('size', 'value', 'me', 'leftEye')
    )
  );
  const radii = () =>
    page.locator('my-eye').evaluateAll((eyes: any[]) => eyes.map((eye) => eye.graph.node('dot')?.values?.r));
  await expect.poll(radii).toEqual([7, 9]);
  await button(editor, 'take the lid off me').click();
  await expect(steps(editor)).toHaveText(['Test', 'me']);
  await button(editor, 'take the lid off right').click();
  await expect(steps(editor)).toHaveText(['Test', 'me', 'right']);
  await expect(page.locator('my-eye#right #dot')).toBeVisible();
  await expect(page.locator('my-eye#left #dot')).toBeHidden();
  await expect(editor.value('dot', 'r')).toHaveValue('9');
  // Its lid alone
  await button(editor, 'put the lid on').click();
  await expect(page.locator('my-eye#right #dot')).toBeVisible();
  await expect(page.locator('my-eye#left')).toBeHidden();
  await editor.page.getByRole('link', {name: 'take the lid off'}).click();
  await steps(editor).first().click();
  await expect(page.locator('my-eye#left #dot')).toBeVisible();
  await expect(page.locator('my-eye#right #dot')).toBeVisible();
});

test('a box is saved as a module, for any page [box-module]', async ({editor, browser}) => {
  const {page} = editor;
  await twoCameras(editor);
  // Its ports are its interface: names can be changed, and whoever uses them follows
  await button(editor, 'take the lid off camera').click();
  await page.getByRole('textbox', {name: 'name of send'}).fill('take picture');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', {name: 'name of takePicture'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor.port('camera', 'in', 'takePicture')).toBeVisible();
  await expect.poll(() => editor.links()).toContain('shoot.bang>camera.takePicture');
  await expect.poll(() => editor.statuses()).toEqual(Array(6).fill('connected'));

  const panel = await editor.openPanel('source');
  await panel.getByRole('combobox', {name: 'file'}).selectOption({label: '<my-camera> (style.css)'});
  const file = await editor.download(() => panel.getByRole('button', {name: 'save my-camera.js'}).click());
  expect(file.name).toBe('my-camera.js');
  const alone = await browser.newPage();
  const errors: string[] = [];
  alone.on('pageerror', (error) => errors.push(error.message));
  await fakeCamera(alone);
  await alone.route('http://elsewhere.example/**', (route) =>
    route.request().url().endsWith('.js')
      ? route.fulfill({contentType: 'text/javascript', body: file.data.toString()})
      : route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><script type="module" src="my-camera.js"></script><my-camera width="33"></my-camera>',
        })
  );
  await alone.goto('http://elsewhere.example/');
  const camera = alone.locator('my-camera');
  await expect(camera.getByRole('button', {name: 'start', exact: true})).toBeVisible();
  await expect(camera).toHaveJSProperty('width', 33);
  await expect(camera).toHaveCSS('background-color', 'rgb(2, 2, 2)');
  expect(await camera.evaluate((element: any) => typeof element.takePicture)).toBe('function');
  expect(errors).toEqual([]);
  await alone.close();
});

test('a copied box brings its definition; an equal one is not doubled [box-kind] [clipboard]', async ({
  editor,
}) => {
  const {page} = editor;
  await page
    .context()
    .grantPermissions(['clipboard-read', 'clipboard-write'])
    .catch(() => {});
  await twoCameras(editor);
  await editor.select('camera');
  await page.keyboard.press('ControlOrMeta+d');
  await expect(page.locator('my-camera')).toHaveCount(3);
  await editor.openPanel('source');
  const count = async () => (await codeText(page)).match(/<template data-box/g)?.length;
  await expect.poll(count).toBe(1);
  // Going into a kind, that kind can't be put into itself
  await editor.closePanel();
  // On top of its copy
  await editor.select('camera');
  await button(editor, 'take the lid off camera').click();
  const library = await editor.openPanel('library');
  await library.getByText('your own', {exact: true}).click();
  await library.getByRole('button', {name: 'camera', exact: true}).click();
  await expect(page.locator('.message')).toContainText('can’t be made of itself');
  await expect(page.locator('my-camera')).toHaveCount(3);
});
