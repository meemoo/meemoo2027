import {app, expect, node, pair, redPng, test, wire} from './editor.ts';

const themes = ['meemoo-2012', 'mac-classic', 'windows-me', 'blender'];
const wired = app(
  ...pair,
  node('mm-image-tile', 'tile', 1050, 300),
  wire('hslider', 'value', 'circle', 'r'),
  wire('circle', 'image', 'tile', 'image')
);

for (const theme of themes) {
  test(`wires attach to their ports in ${theme} [theme-${theme}]`, async ({editor}) => {
    await editor.page.addInitScript((id) => localStorage.setItem('meemoo.theme', id), theme);
    await editor.load(wired);
    await expect(editor.page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(editor.wires()).toHaveCount(2);
    await expect.poll(async () => Math.max(...(await editor.wireGaps()))).toBeLessThan(5);
    expect(await editor.wireGaps()).toHaveLength(4);
    // Still attached after a move
    const at = await editor.center(editor.title('circle'));
    await editor.drag(at, {x: at.x + 40, y: at.y + 90});
    await expect.poll(async () => Math.max(...(await editor.wireGaps()))).toBeLessThan(5);
  });
}

test('the theme is changed in the menu and remembered [theme-switch]', async ({editor}) => {
  const {page} = editor;
  await editor.open();
  const view = await editor.openPanel('view');
  await view.getByRole('radio', {name: /Blender/}).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blender');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blender');
});

test('pictures are kept for the visit, and dragged to the canvas or a node [images-shelf]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(app(node('mm-image-tile', 'tile', 0, 0)));
  const panel = await editor.openPanel('images');
  await panel.locator('input[type=file]').setInputFiles({
    name: 'red.png',
    mimeType: 'image/png',
    buffer: await redPng(page),
  });
  const kept = panel.locator('.image-drop figure img');
  await expect(kept).toHaveJSProperty('naturalWidth', 40);
  await editor.drag(kept, editor.title('tile'));
  await expect(editor.port('tile', 'in', 'image').locator('.value-image')).toContainText('40×30');
  await editor.drag(kept, {x: 300, y: 700});
  await expect(editor.box('in').locator('canvas.mm-canvas')).toHaveJSProperty('width', 40);
  await panel.getByRole('button', {name: 'remove image'}).click();
  await expect(panel.locator('.image-drop figure')).toHaveCount(0);
});

test("a node's picture is dragged out to copy it [images-drag]", async ({editor}) => {
  const {page} = editor;
  await editor.load(app(node('mm-image-circle', 'circle', 0, 0)));
  const picture = editor.box('circle').locator('canvas.mm-canvas');
  await expect(picture).toHaveJSProperty('width', 100);
  const panel = await editor.openPanel('images');
  await editor.drag(picture, panel.locator('.image-drop'));
  await expect(panel.locator('.image-drop figure canvas')).toHaveJSProperty('width', 100);
  await editor.drag(picture, {x: 700, y: 650});
  await expect(editor.box('in').locator('canvas.mm-canvas')).toHaveJSProperty('width', 100);
  await expect(page.locator('.image-ghost')).toHaveCount(0);
});

test('pictures are made public on Imgur, listed and deleted [images-imgur]', async ({editor}) => {
  const {page} = editor;
  await editor.open();
  const png = await redPng(page);
  const requests: string[] = [];
  await page.route('https://api.imgur.com/**', (route) => {
    requests.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
    return route.fulfill({
      json: {
        success: true,
        data: {
          id: 'xyz',
          link: 'http://i.imgur.com/xyz.png',
          deletehash: 'gone',
        },
      },
    });
  });
  await page.route('https://i.imgur.com/**', (route) =>
    route.fulfill({
      body: png,
      contentType: 'image/png',
      headers: {'Access-Control-Allow-Origin': '*'},
    })
  );
  const panel = await editor.openPanel('images');
  await panel
    .locator('input[type=file]')
    .setInputFiles({name: 'red.png', mimeType: 'image/png', buffer: png});
  await expect(panel.locator('.image-drop img')).toHaveJSProperty('naturalWidth', 40);
  page.on('dialog', (dialog) => dialog.accept());
  await panel.getByRole('button', {name: 'public', exact: true}).click();
  await expect.poll(() => requests.length).toBe(1);
  await panel.getByRole('button', {name: 'your public images'}).click();
  const apps = editor.shell.getByRole('dialog');
  await expect(apps.locator('.image-list img')).toHaveAttribute('src', 'https://i.imgur.com/xyzs.png');
  await page.reload();
  await editor.apps();
  await apps.getByRole('button', {name: 'add to the app'}).click();
  await expect(editor.box('in')).toBeVisible();
  await editor.apps();
  await apps.getByRole('button', {name: 'delete public image'}).click();
  await expect(apps.locator('.image-list img')).toHaveCount(0);
  expect(requests).toEqual(['POST /3/image', 'DELETE /3/image/gone']);
});

test('nodes that work in a worker do so in the editor too [animation-gif] [image-palette] [image-monochrome]', async ({
  editor,
}) => {
  // Built, their code is minified: a worker must not depend on names in it
  await editor.load(
    app(
      node('mm-image-circle', 'dot', 0, 0, 'fill="#ff0000"'),
      node('mm-animation', 'film', 300, 0, '', 320, 480),
      node('mm-animation-export', 'files', 300, 700, '', 320, 300),
      node('mm-image-palette', 'colors', 700, 0, '', 260, 200),
      node('mm-image-monochrome', 'dither', 1050, 0),
      wire('dot', 'image', 'film', 'push'),
      wire('film', 'animation', 'files', 'animation'),
      wire('dot', 'image', 'colors', 'image'),
      wire('dot', 'image', 'dither', 'image')
    )
  );
  await editor.box('files').getByRole('button', {name: 'make gif'}).click();
  await expect(editor.box('files').locator('figure img')).toHaveJSProperty('naturalWidth', 100);
  await expect
    .poll(() => editor.page.locator('#colors').evaluate((node: any) => node.retained('palette')?.length))
    .toBeGreaterThan(0);
  await expect
    .poll(() => editor.page.locator('#dither').evaluate((node: any) => node.canvas.width))
    .toBe(100);
});

test('images, text and saved apps dropped on the canvas [drop-files]', async ({editor}) => {
  const {page} = editor;
  await editor.open();
  await editor.closePanel();
  const drop = async (name: string, type: string, data: Buffer) => {
    const transfer = await page.evaluateHandle(
      ([name, type, data]) => {
        const transfer = new DataTransfer();
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        transfer.items.add(new File([bytes], name, {type}));
        return transfer;
      },
      [name, type, data.toString('base64')]
    );
    await page.locator('.canvas').dispatchEvent('drop', {
      dataTransfer: transfer,
      clientX: 400,
      clientY: 400,
    });
  };
  await drop('red.png', 'image/png', await redPng(page));
  await expect(editor.box('in').locator('canvas.mm-canvas')).toHaveJSProperty('width', 40);
  await drop('note.txt', 'text/plain', Buffer.from('dear diary'));
  await expect(editor.box('textarea').getByRole('textbox', {name: 'value'}).first()).toHaveValue(
    'dear diary'
  );
  await drop(
    'clip.webm',
    'video/webm',
    Buffer.from(await (await page.request.get('/tests/assets/no-webcam.webm')).body())
  );
  await expect(editor.box('player')).toBeVisible();
  const questions: string[] = [];
  page.once('dialog', (dialog) => {
    questions.push(dialog.message());
    dialog.dismiss();
  });
  await drop('dots.html', 'text/html', Buffer.from(wired));
  await expect.poll(() => questions.length).toBe(1);
  await expect(editor.box('tile')).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await drop('dots.html', 'text/html', Buffer.from(wired));
  await expect(editor.nodes()).toHaveCount(3);
  await expect(editor.box('tile')).toBeVisible();
});

test("a node's picture is saved as PNG [image-save]", async ({editor}) => {
  await editor.load(
    app(node('mm-image-circle', 'circle', 0, 0)).replace('data-title="Test"', 'data-url="dots"')
  );
  const save = await editor.control('circle', 'save image');
  const file = await editor.download(() => save.click());
  expect(file.name).toMatch(/^meemoo-dots-circle-.*\.png$/);
  expect(file.data.subarray(1, 4).toString()).toBe('PNG');
});

test("a node's picture shows in a second window [image-popout]", async ({editor}) => {
  await editor.load(app(node('mm-image-circle', 'circle', 0, 0)));
  const button = await editor.control('circle', 'pop out');
  const [popup] = await Promise.all([editor.page.waitForEvent('popup'), button.click()]);
  editor.watch(popup);
  await expect
    .poll(() =>
      popup.evaluate(() => {
        const canvas = document.querySelector('canvas');
        return canvas && [canvas.width, canvas.getContext('2d')!.getImageData(50, 50, 1, 1).data[3]];
      })
    )
    .toEqual([100, 255]);
  const closed = popup.waitForEvent('close');
  await button.click();
  await closed;
});

test.describe('on a phone', () => {
  test.use({
    viewport: {width: 390, height: 844},
    hasTouch: true,
    isMobile: true,
  });

  test('add nodes, wire them, pan and pinch by touch [mobile] [canvas-pan-zoom]', async ({
    editor,
    context,
  }) => {
    const {page} = editor;
    // Phones start with the list
    await page.addInitScript(() => localStorage.setItem('meemoo.mode', 'canvas'));
    await editor.open();
    const library = page.locator('.menu-library');
    await expect(library).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await library.getByRole('button', {name: 'paint', exact: true}).tap();
    await page.getByRole('button', {name: 'close menu'}).tap();
    await expect(editor.box('paint')).toBeAttached();

    const cdp = await context.newCDPSession(page);
    const touch = async (from: {x: number; y: number}[], to: {x: number; y: number}[]) => {
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: {x: number; y: number}[]) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: points.map((p, id) => ({...p, id})),
        });
      await send('touchStart', from);
      for (let step = 1; step <= 5; step++) {
        await send(
          'touchMove',
          from.map((p, i) => ({
            x: p.x + ((to[i].x - p.x) * step) / 5,
            y: p.y + ((to[i].y - p.y) * step) / 5,
          }))
        );
      }
      await send('touchEnd', []);
    };
    const at = () =>
      editor
        .box('paint')
        .boundingBox()
        .then((b) => b!);
    // An empty part of the canvas, under the node
    const start = await at();
    await touch([{x: 100, y: 800}], [{x: 160, y: 740}]);
    await expect.poll(async () => Math.round((await at()).x - start.x)).toBe(60);
    const before = await at();
    await touch(
      [
        {x: 150, y: 780},
        {x: 250, y: 780},
      ],
      [
        {x: 100, y: 780},
        {x: 300, y: 780},
      ]
    );
    await expect.poll(async () => (await at()).width).toBeGreaterThan(before.width * 1.4);
  });

  test('a wire is drawn with a finger [mobile]', async ({editor, context}) => {
    const {page} = editor;
    await editor.load(
      app(
        node('mm-ui-hslider', 'hslider', 0, 0, '', 200, 50),
        node('mm-util-relay', 'relay', 0, 200, '', 100, 30)
      )
    );
    const from = await editor.center(editor.hole('hslider', 'out', 'value'));
    const to = await editor.center(editor.hole('relay', 'in', 'data'));
    const cdp = await context.newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: {x: number; y: number}[]) =>
      cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
    await send('touchStart', [from]);
    for (let i = 1; i <= 5; i++) {
      await send('touchMove', [
        {
          x: from.x + ((to.x - from.x) * i) / 5,
          y: from.y + ((to.y - from.y) * i) / 5,
        },
      ]);
    }
    await send('touchEnd', []);
    await expect.poll(() => editor.links()).toEqual(['hslider.value>relay.data']);
  });
});
