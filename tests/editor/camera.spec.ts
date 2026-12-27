// The camera of the library is a box of small parts. It takes the place of the cam
// of 2012, also in old apps, and is tried here in a saved page.
import type {Page} from '@playwright/test';
import {app, codeText, expect, node, test, wire, type Editor} from './editor.ts';

const camera = app(node('mm-camera', 'camera', 0, 0, 'resolution="320x240"', 300, 460));

/** Two drawn cameras: red on the left and blue on the right, 640 by 480. `ask` says how a request ends. */
const fakeCameras = (page: Page) =>
  page.addInitScript(() => {
    const state = ((window as any).cameras = {tracks: [] as any[], asked: [] as any[], ask: 'yes', wait: 0});
    const devices = {
      async getUserMedia(wanted: any) {
        state.asked.push(wanted.video.deviceId?.exact ?? 'any');
        await new Promise((done) => setTimeout(done, state.wait));
        if (state.ask !== 'yes') throw Object.assign(new Error(), {name: state.ask});
        const canvas = Object.assign(document.createElement('canvas'), {width: 640, height: 480});
        const context = canvas.getContext('2d')!;
        const draw = () => {
          context.fillStyle = '#ff0000';
          context.fillRect(0, 0, 320, 480);
          context.fillStyle = '#0000ff';
          context.fillRect(320, 0, 320, 480);
        };
        draw();
        const timer = setInterval(draw, 30);
        const stream = canvas.captureStream(30);
        const [track] = stream.getVideoTracks();
        const id = wanted.video.deviceId?.exact ?? 'front';
        track.getSettings = () => ({deviceId: id});
        const stop = track.stop.bind(track);
        const record = {id, live: true};
        track.stop = () => {
          stop();
          clearInterval(timer);
          record.live = false;
        };
        state.tracks.push(record);
        return stream;
      },
      enumerateDevices: async () => [
        {kind: 'videoinput', deviceId: 'front', label: 'Front'},
        {kind: 'videoinput', deviceId: 'back', label: 'Back'},
        {kind: 'audioinput', deviceId: 'mic', label: 'Mic'},
      ],
    };
    Object.defineProperty(navigator, 'mediaDevices', {value: devices, configurable: true});
  });

async function savedPage(editor: Editor, prepare?: (page: Page) => Promise<unknown>, html = camera) {
  await editor.load(html);
  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  const page = await editor.page.context().newPage();
  await fakeCameras(page);
  await prepare?.(page);
  await page.route('http://saved.example/', (route) =>
    route.fulfill({contentType: 'text/html', body: data.toString()})
  );
  await page.goto('http://saved.example/');
  await page.waitForFunction(() => customElements.get('mm-camera'));
  await page.evaluate(() => {
    const sent = ((window as any).sent = {image: [] as any[], stream: 0});
    const camera = document.getElementById('camera')!;
    /** Its size, and whether left and right are red (r), blue (b) or something else. */
    const look = (canvas: HTMLCanvasElement) => {
      const at = (x: number) => {
        const [r, , b] = canvas.getContext('2d')!.getImageData(x, 9, 1, 1).data;
        return r > 200 && b < 60 ? 'r' : b > 200 && r < 60 ? 'b' : '-';
      };
      return `${canvas.width}x${canvas.height} ${at(9)}${at(canvas.width - 9)}`;
    };
    (window as any).look = look;
    camera.addEventListener(
      'image',
      (event: any) => event.target === camera && sent.image.push(look(event.detail))
    );
    camera.addEventListener('stream', (event: any) => event.target === camera && sent.stream++);
  });
  const camera = page.locator('#camera');
  const button = (name: string) => camera.getByRole('button', {name, exact: true});
  const images = () => page.evaluate(() => (window as any).sent.image);
  const state = () => page.evaluate(() => (window as any).cameras);
  return {page, camera, button, images, state};
}
/** What someone sees in the preview: the colors at its sides. */
const preview = (page: Page) =>
  page.evaluate(() => {
    const camera = document.getElementById('camera')! as any;
    const canvas = camera.canvas as HTMLCanvasElement;
    const sides = (window as any).look(canvas).split(' ')[1];
    return sides;
  });

test('starts, streams in its size, sends and stops [camera]', async ({editor}) => {
  const {page, button, images, state} = await savedPage(editor);
  await expect(button('send')).toBeHidden();
  await expect(button('stop')).toBeHidden();
  await button('start camera').click();
  await expect(button('start camera')).toBeHidden();
  await expect(button('choose image')).toBeHidden();
  await expect.poll(() => page.evaluate(() => (window as any).sent.stream)).toBeGreaterThan(3);
  expect(await images()).toEqual([]);
  await expect.poll(() => preview(page)).toBe('rb');
  await button('send').click();
  await expect.poll(images).toEqual(['320x240 rb']);
  await button('stop').click();
  await expect(button('start camera')).toBeVisible();
  expect((await state()).tracks).toEqual([{id: 'front', live: false}]);
  // The last picture is still there to send
  await page.evaluate(() => (document.getElementById('camera') as any).send());
  await expect.poll(images).toHaveLength(2);
});

test('"send" waits for the first picture, and "stop" wins [camera]', async ({editor}) => {
  const {page, images, state} = await savedPage(editor);
  await page.evaluate(() => {
    (window as any).cameras.wait = 300;
    const camera = document.getElementById('camera') as any;
    camera.start();
    camera.send();
  });
  expect(await images()).toEqual([]);
  await expect.poll(images).toEqual(['320x240 rb']);
  await page.evaluate(() => {
    const camera = document.getElementById('camera') as any;
    camera.stop();
    camera.start();
    camera.stop();
  });
  await page.waitForTimeout(600);
  expect((await state()).tracks.filter(({live}: any) => live)).toEqual([]);
  expect(await images()).toHaveLength(1);
});

test('another camera is chosen, and the one before let go [camera]', async ({editor}) => {
  const {page, camera, button, state} = await savedPage(editor);
  const menu = camera.getByRole('combobox', {name: 'camera'});
  await expect(menu).toBeHidden();
  await button('start camera').click();
  await expect(menu.locator('option')).toHaveText(['Front', 'Back']);
  await expect(menu).toHaveValue('front');
  await menu.selectOption('back');
  await expect
    .poll(async () => (await state()).tracks)
    .toEqual([
      {id: 'front', live: false},
      {id: 'back', live: true},
    ]);
  await expect(menu).toHaveValue('back');
  // Which one is not saved: its id means nothing elsewhere
  expect(await camera.evaluate((element) => element.getAttributeNames().join())).not.toMatch(/device|which/);
  // Out of the page it stops, and back in it goes on
  await page.evaluate(() => {
    const camera = document.getElementById('camera')!;
    const parent = camera.parentElement!;
    camera.remove();
    (window as any).putBack = () => parent.append(camera);
  });
  expect((await state()).tracks[1].live).toBe(false);
  await page.evaluate(() => (window as any).putBack());
  await expect.poll(async () => (await state()).tracks.at(-1).live).toBe(true);
});

test('a chosen image takes the place of the camera, and is sent [camera]', async ({editor}) => {
  const {page, camera, images} = await savedPage(editor);
  const buffer = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), {width: 400, height: 240});
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#0000ff';
    context.fillRect(0, 0, 200, 240);
    context.fillStyle = '#ff0000';
    context.fillRect(200, 0, 200, 240);
    return canvas.toDataURL().split(',')[1];
  });
  await camera
    .locator('input[type=file]')
    .setInputFiles({name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(buffer, 'base64')});
  await expect.poll(images).toEqual(['320x240 br']);
  await expect.poll(() => preview(page)).toBe('br');
});

test('mirror and onion skin are for the eye only [camera]', async ({editor}) => {
  const {page, camera, button, images} = await savedPage(editor);
  await button('start camera').click();
  await expect.poll(() => preview(page)).toBe('rb');
  await camera.getByLabel('mirror preview').check();
  await expect.poll(() => preview(page)).toBe('br');
  await camera.getByLabel(/onion ?skin/).check();
  await expect(camera).toHaveAttribute('show-onionskin', 'true');
  await button('send').click();
  await button('send').click();
  await expect.poll(images).toEqual(['320x240 rb', '320x240 rb']);
});

test('says why there is no picture [camera]', async ({editor}) => {
  const denied = await savedPage(editor);
  await denied.page.evaluate(() => ((window as any).cameras.ask = 'NotAllowedError'));
  await denied.button('start camera').click();
  await expect(denied.camera).toContainText('(denied webcam access)');
  await expect(denied.button('start camera')).toBeVisible();
  await denied.page.close();
  await editor.closePanel();
  const none = await savedPage(editor, (page) =>
    page.addInitScript(() =>
      Object.defineProperty(navigator, 'mediaDevices', {value: undefined, configurable: true})
    )
  );
  await expect(none.camera).toContainText('No camera access available in this browser.');
  // The image chooser is still of use
  await expect(none.button('choose image')).toBeVisible();
  await none.camera.evaluate((camera: any) => camera.start());
  await expect(none.button('choose image')).toBeVisible();
});

test('the cam of an old app is this camera now, wired as it was [camera] [import-json]', async ({editor}) => {
  const {page} = editor;
  await fakeCameras(page);
  await editor.load(
    JSON.stringify({
      info: {title: 'old'},
      nodes: [
        {id: 1, src: 'meemoo:ui/button', x: 0, y: 100},
        {id: 2, src: 'meemoo:image/cam', x: 400, y: 100, state: {width: 480, height: 360, fps: 20}},
        {id: 3, src: 'meemoo:image/tile', x: 900, y: 100},
        {id: 4, src: 'meemoo:ui/number', x: 0, y: 400, state: {value: 200}},
        {id: 5, src: 'meemoo:image/cam', x: 400, y: 900},
      ],
      edges: [
        {source: [1, 'bang'], target: [2, 'start']},
        {source: [2, 'stream'], target: [3, 'image']},
        {source: [4, 'number'], target: [5, 'width']},
      ],
    }),
    'old.json'
  );
  await expect(page.locator('mm-camera')).toHaveCount(2);
  await expect.poll(() => editor.statuses()).toEqual(['connected', 'connected', 'connected']);
  await page
    .locator('mm-ui-button button', {hasText: 'bang'})
    .or(page.locator('#button button'))
    .first()
    .click();
  const size = (id: string) =>
    page.evaluate((id) => {
      const {width, height} = (document.getElementById(id) as any).graph.node('fit').values;
      return `${width}x${height}`;
    }, id);
  await expect.poll(() => page.locator('#tile').evaluate((tile: any) => tile.values.image?.width)).toBe(480);
  expect(await size('camera')).toBe('480x360');
  // It was square, and a wire to its width still works
  await editor.value('number', 'value').fill('240');
  await editor.value('number', 'value').press('Enter');
  await expect.poll(() => size('camera-2')).toBe('240x500');
  // The same in markup
  page.on('dialog', (dialog) => dialog.accept());
  await editor.load(app(node('mm-image-cam', 'cam', 0, 0, 'width="80" height="60" fps="9"')));
  await expect(page.locator('mm-camera#cam')).toHaveAttribute('resolution', '80x60');
  await expect(page.locator('mm-camera#cam')).toHaveAttribute('fps', '9');
});

/** The camera, from the library. */
async function fromLibrary(editor: Editor) {
  const {page} = editor;
  const library = await editor.openPanel('library');
  await library.getByRole('textbox', {name: 'search or url'}).fill('camera');
  await library.getByRole('button', {name: 'camera', exact: true}).click();
  await library.getByRole('textbox', {name: 'search or url'}).fill('');
  await editor.closePanel();
  await expect(page.locator('mm-camera').last()).toBeVisible();
}
const sourceOf = async (editor: Editor) => {
  await editor.openPanel('source');
  await expect.poll(() => codeText(editor.page)).toContain('<mm-graph');
  const text = await codeText(editor.page);
  await editor.closePanel();
  return text;
};
const path = (editor: Editor) => editor.page.getByRole('navigation', {name: 'boxes around this one'});

test('an app uses the camera of the library by its tag, whatever is in it [box-library] [node-add]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.open();
  await fromLibrary(editor);
  await fromLibrary(editor);
  await expect(page.locator('mm-camera')).toHaveCount(2);
  await editor.settle();
  // Nothing but two lines: no definition, no copies
  const source = await sourceOf(editor);
  expect(source.match(/<mm-camera /g)).toHaveLength(2);
  expect(source).not.toMatch(/template|mm-wire|mm-image-blend/);
  // Its picture can be saved and shown in a window, as before
  await editor.select('camera-2');
  const [id] = await editor.selected();
  await expect(await editor.control(id, 'save image')).toBeVisible();
});

test('the insides of the camera are to look at and to try, not to change [box-library]', async ({editor}) => {
  const {page} = editor;
  await fakeCameras(page);
  await editor.load(app(node('mm-camera', 'cam', 0, 0, 'lid', 300, 460)));
  const before = await sourceOf(editor);
  await page.getByRole('button', {name: 'take the lid off cam', exact: true}).click();
  await expect(path(editor)).toContainText('to look at and try');
  await expect(editor.title('source')).toHaveText('source');
  await expect(page.locator('.node[data-node]:not(.bare)')).toHaveCount(13);

  // It works: buttons, and values to try
  await page.locator('#start button').click();
  await expect
    .poll(() => page.locator('#source').evaluate((source: any) => Boolean(source.stream)))
    .toBe(true);
  await editor.value('skin', 'value').fill('0.9');
  await editor.value('skin', 'value').press('Enter');
  await expect(page.locator('#screen')).toHaveJSProperty('values.opacity', 0.9);

  // But nothing can be moved, removed, wired, renamed or added
  const place = await editor.box('fit').boundingBox();
  await editor.drag(editor.title('fit'), {x: place!.x + 200, y: place!.y + 200});
  await expect(page.getByRole('status').filter({hasText: 'Make a variation'})).toBeVisible();
  expect(await editor.box('fit').boundingBox()).toEqual(place);
  await editor.select('fit');
  for (const keys of ['Delete', 'ControlOrMeta+d', 'ArrowDown', 'ControlOrMeta+g', 'l'])
    await page.keyboard.press(keys);
  await editor.title('fit').dblclick();
  await page.getByRole('textbox', {name: 'node name'}).fill('other');
  await page.keyboard.press('Enter');
  await page.getByRole('button', {name: 'fit on the lid', exact: true}).click();
  await fromLibraryNothing(editor);
  await expect(page.locator('.node[data-node]:not(.bare)')).toHaveCount(13);
  await expect(editor.title('fit')).toHaveText('fit');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(path(editor)).toHaveCount(0);
  expect(await sourceOf(editor)).toBe(before);
});
async function fromLibraryNothing(editor: Editor) {
  const library = await editor.openPanel('library');
  await library.getByRole('textbox', {name: 'search or url'}).fill('circle');
  await library.getByRole('button', {name: 'circle', exact: true}).click();
  await library.getByRole('textbox', {name: 'search or url'}).fill('');
  await editor.closePanel();
}

test('a variation is one\u2019s own, in the source and to change; the other camera stays [box-library] [box-kind-edit]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(
    app(
      node('mm-camera', 'one', 0, 0, 'lid resolution="320x240"', 300, 460),
      node('mm-camera', 'two', 600, 0, 'lid', 300, 460),
      // A name that is in the camera too
      node('mm-ui-button', 'start', 0, 700, 'lid', 160, 50),
      wire('start', 'bang', 'one', 'start')
    )
  );
  await page.getByRole('button', {name: 'take the lid off one', exact: true}).click();
  await page.getByRole('button', {name: 'make variation'}).click();
  await expect(path(editor)).not.toContainText('to look at');
  await expect(path(editor).getByRole('button')).toHaveText(['Test', 'one']);
  await expect(page.locator('my-camera')).toHaveCount(1);
  await expect(page.locator('mm-camera')).toHaveCount(1);
  // Now it can be changed, and everything in it has kept its name
  await expect(editor.title('source')).toBeVisible();
  await editor.select('mirror');
  await page.keyboard.press('Delete');
  await expect(page.locator('my-camera #mirror')).toHaveCount(0);
  const source = await sourceOf(editor);
  expect(source).toMatch(/<template data-box="my-camera" data-title="camera"/);
  expect(source).toMatch(/<my-camera id="one" lid resolution="320x240"/);
  expect(source).toMatch(/<mm-camera id="two" lid/);
  expect(source).toMatch(/<mm-ui-button id="start" lid label="start camera"/);
  expect(source).not.toMatch(/id="[\w-]+-2"/);
  await page.keyboard.press('Escape');
  await expect.poll(() => editor.statuses()).toEqual(expect.arrayContaining(['connected']));
  expect(await editor.links()).toContain('start.bang>one.start');
  await expect(page.locator('mm-camera #mirror')).toHaveCount(1);
  // One step back it is the camera of the library again
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('mm-camera')).toHaveCount(2);
  expect(await sourceOf(editor)).not.toMatch(/template/);
});
