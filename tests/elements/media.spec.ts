import {test, expect, type Harness} from './harness.ts';

const red = [255, 0, 0, 255];
const blue = [0, 0, 255, 255];
const clear = [0, 0, 0, 0];

// 100x100 canvases with a disc in the middle
const discs = `
  <mm-image-circle id="a" fill="#ff0000"></mm-image-circle>
  <mm-image-circle id="b" fill="#0000ff"></mm-image-circle>`;

const saved = (h: Harness, id: string) => h.run(id, (el) => JSON.parse(el.getAttribute('layers')));

/** The mouse in the canvas pixels of a canvas, however it is shown. */
async function at(h: Harness, selector: string, x: number, y: number) {
  const canvas = h.page.locator(selector);
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const [width, height] = await canvas.evaluate((c: any) => [c.width, c.height]);
  return [box.x + (x * box.width) / width, box.y + (y * box.height) / height] as const;
}

async function stroke(h: Harness, selector: string, from: number[], to: number[]) {
  await h.page.mouse.move(...(await at(h, selector, from[0], from[1])));
  await h.page.mouse.down();
  await h.page.mouse.move(...(await at(h, selector, to[0], to[1])), {steps: 4});
  await h.page.mouse.up();
}

test('camera streams at its fps, sends snapshots and lets go of the camera [image-cam]', async ({h}) => {
  await h.mount('<mm-image-cam id="c" width="200" height="100" fps="10"></mm-image-cam>');
  await h.page.getByRole('button', {name: 'start camera'}).click();
  await expect.poll(async () => (await h.sent('c.stream')).length).toBeGreaterThan(1);
  expect((await h.sent('c.stream'))[0]).toBe('canvas 200x100');
  expect((await h.pixel('c', 100, 50))[3]).toBe(255);
  await expect(h.page.locator('#c .mm-info')).toContainText('output: 200x100');
  await expect(h.page.locator('#c select option')).not.toHaveCount(0);

  const before = (await h.sent('c.stream')).length;
  await h.page.waitForTimeout(1000);
  const frames = (await h.sent('c.stream')).length - before;
  expect(frames).toBeGreaterThanOrEqual(8);
  expect(frames).toBeLessThanOrEqual(12);

  expect(await h.sent('c.image')).toEqual([]);
  await h.page.getByRole('button', {name: 'send'}).click();
  expect(await h.sent('c.image')).toEqual(['canvas 200x100']);
  expect(await h.run('c', (el) => el.ui.onionskin.getContext('2d').getImageData(100, 50, 1, 1).data[3])).toBe(
    255
  );
  await h.page.getByLabel('show onionskin').check();
  await expect(h.page.locator('#c .mm-onionskin')).toBeVisible();
  expect(await h.run('c', (el) => el.getAttribute('show-onionskin'))).toBe('true');
  await h.page.getByLabel('mirror preview').check();
  await expect(h.page.locator('#c .mm-cam-stack')).toHaveClass(/mm-mirror/);

  // Switching cameras and leaving the page both stop the old tracks
  const states = await h.run('c', async (el) => {
    const first = el.stream.getTracks()[0];
    await el.onStart();
    const second = el.stream.getTracks()[0];
    const parent = el.parentNode;
    el.remove();
    const states = [first.readyState, second.readyState, el.stream];
    parent.append(el);
    return states;
  });
  expect(states).toEqual(['ended', 'ended', null]);
  await expect.poll(() => h.run('c', (el) => el.stream?.getTracks()[0].readyState)).toBe('live');

  // A stop while the camera is still opening wins
  await h.run('c', async (el) => {
    const opening = el.onStart();
    el.stop();
    await opening;
  });
  expect(await h.run('c', (el) => [el.stream, el.video.srcObject])).toEqual([null, null]);
  await expect(h.page.getByRole('button', {name: 'start camera'})).toBeVisible();
});

test('a chosen image is cropped to cover, sent, and redrawn on resize [image-cam]', async ({h}) => {
  await h.mount('<mm-image-cam id="c" width="100" height="100"></mm-image-cam>');
  const png = await h.page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), {
      width: 300,
      height: 100,
    });
    const context = canvas.getContext('2d')!;
    ['#ff0000', '#0000ff', '#ff0000'].forEach((color, i) => {
      context.fillStyle = color;
      context.fillRect(i * 100, 0, 100, 100);
    });
    return canvas.toDataURL().split(',')[1];
  });
  await h.page.locator('#c input[type=file]').setInputFiles({
    name: 'a.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await expect.poll(() => h.sent('c.image')).toEqual(['canvas 100x100']);
  expect(await h.pixel('c', 2, 50)).toEqual(blue);
  expect(await h.pixel('c', 97, 50)).toEqual(blue);
  await h.run('c', (el) => (el.width = 300));
  expect(await h.pixel('c', 2, 50)).toEqual(red);
  await h.run('c', (el) => el.send());
  expect((await h.sent('c.image')).at(-1)).toBe('canvas 300x100');
});

test('video plays, seeks, steps, sends and reports its end [video-player]', async ({h}) => {
  await h.mount('<mm-video-player id="v" url="/tests/assets/no-webcam.webm" muted="true"></mm-video-player>');
  await expect.poll(async () => (await h.sent('v.stream')).length).toBeGreaterThan(0);
  const size = await h.run('v', (el) => `canvas ${el.video.videoWidth}x${el.video.videoHeight}`);
  expect((await h.sent('v.stream'))[0]).toBe(size);
  const duration = await h.run('v', (el) => el.video.duration);

  await h.run('v', (el) => (el.time = el.video.duration / 2));
  await expect.poll(async () => (await h.sent('v.time')).at(-1)).toBeCloseTo(duration / 2, 1);
  await h.page.getByRole('button', {name: 'forward'}).click();
  await expect.poll(async () => (await h.sent('v.time')).at(-1)).toBeCloseTo(duration / 2 + 1 / 30, 2);
  await h.page.getByRole('button', {name: 'back'}).click();
  await expect.poll(async () => (await h.sent('v.time')).at(-1)).toBeCloseTo(duration / 2, 2);

  await expect.poll(() => h.run('v', (el) => el.video.seeking)).toBe(false);
  await h.run('v', (el) => el.send());
  expect(await h.sent('v.image')).toEqual([size]);

  await h.run('v', (el) => {
    el.time = el.video.duration - 0.2;
    el.play();
  });
  await expect.poll(() => h.sent('v.ended')).toEqual([true]);

  // Out of the page it stops; back in it goes on
  const paused = await h.run('v', (el) => {
    el.loop = true;
    el.time = 0;
    el.play();
    const parent = el.parentNode;
    el.remove();
    const paused = el.video.paused;
    parent.append(el);
    return paused;
  });
  expect(paused).toBe(true);
  await expect.poll(() => h.run('v', (el) => el.video.paused)).toBe(false);
});

test('video takes a chosen file or a list of sources [video-player]', async ({h}) => {
  await h.mount(
    '<mm-video-player id="v" url="/tests/assets/no-webcam.webm /tests/assets/no-webcam.mp4" muted="true"></mm-video-player>'
  );
  await expect.poll(async () => (await h.sent('v.stream')).length).toBe(1);
  await expect(h.page.locator('#v source')).toHaveCount(2);
  await h.page.locator('#v input[type=file]').setInputFiles('tests/assets/no-webcam.webm');
  await expect.poll(async () => (await h.sent('v.stream')).length).toBe(2);
  expect(await h.run('v', (el) => el.video.currentSrc.slice(0, 5))).toBe('blob:');
  // The file is let go while the node is away, and reopened when it returns
  await h.run('v', async (el) => {
    const parent = el.parentNode;
    el.remove();
    await null;
    if (el.fileUrl) throw new Error('file still open');
    parent.append(el);
  });
  await expect.poll(async () => (await h.sent('v.stream')).length).toBe(3);
});

test('painting with the four tools, zoomed [image-paint]', async ({h}) => {
  await h.mount(`
    <mm-image-circle id="s" x="10" y="10" r="10" fill="#0000ff"></mm-image-circle>
    <mm-image-paint id="p" width="200" height="100" strokewidth="6" style="zoom: 2"></mm-image-paint>
    <mm-wire from="s" out="image" to="p" in="stamp"></mm-wire>`);
  const surface = '#p .mm-stroke';
  await stroke(h, surface, [20, 50], [80, 50]);
  expect(await h.pixel('p', 50, 50)).toEqual([0, 0, 0, 255]);
  expect(await h.pixel('p', 50, 60)).toEqual(clear);

  for (const [tool, y] of [
    ['pixelPencil', 70],
    ['pixelBrush', 85],
  ] as const) {
    await h.run('p', (el) => (el.stroke = '#ff0000'));
    await h.page.locator('#p').evaluate((el: any, tool) => (el.tool = tool), tool);
    await stroke(h, surface, [20, y], [80, y]);
    expect(await h.pixel('p', 21, y + 1)).toEqual(red);
  }

  await h.run('p', (el) => (el.tool = 'stamp'));
  await stroke(h, surface, [150, 50], [150, 50]);
  expect(await h.pixel('p', 150, 50)).toEqual(blue);

  await h.run('p', (el) => el.clear());
  expect(await h.pixel('p', 50, 50)).toEqual(clear);
});

test('paint modes combine strokes and image, and send each stroke [image-paint]', async ({h}) => {
  await h.mount(`
    <mm-image-circle id="s" fill="#0000ff"></mm-image-circle>
    <mm-image-paint id="p" width="100" height="100" strokewidth="10"></mm-image-paint>
    <mm-wire id="w" from="s" out="image" to="p" in="image"></mm-wire>`);
  const sentPixel = (x: number, y: number) =>
    h.page.evaluate(
      ([x, y]) => {
        const canvas = (window as any).sent['p.image'].at(-1);
        return [...canvas.getContext('2d').getImageData(x, y, 1, 1).data];
      },
      [x, y]
    );
  await h.run('p', (el) => (el.sendEvery = true));
  await h.run('p', (el) => (el.stroke = '#ff0000'));
  await stroke(h, '#p .mm-stroke', [30, 50], [70, 50]);
  expect((await h.sent('p.image')).length).toBe(1);
  expect(await sentPixel(50, 50)).toEqual(red);
  expect(await sentPixel(50, 20)).toEqual(blue);

  await h.run('p', (el) => {
    el.mode = 'cutout';
    el.send();
  });
  expect(await sentPixel(50, 50)).toEqual(blue);
  expect(await sentPixel(50, 20)).toEqual(clear);

  await h.run('p', (el) => {
    el.mode = 'trace';
    el.send();
  });
  expect(await sentPixel(50, 50)).toEqual(red);
  expect(await sentPixel(50, 20)).toEqual(clear);

  // Resizing clears the strokes but keeps the traced image
  await h.run('p', (el) => (el.width = 120));
  expect(await h.run('p', (el) => el.trace.getContext('2d').getImageData(50, 20, 1, 1).data[2])).toBe(255);
  await h.run('w', (el) => el.remove());
  expect(await h.run('p', (el) => el.trace.getContext('2d').getImageData(50, 20, 1, 1).data[3])).toBe(0);
});

test('layers stack wired images, are sorted, placed and saved [image-layers]', async ({h}) => {
  await h.mount(`${discs}
    <mm-image-layers id="l" width="200" height="200"></mm-image-layers>
    <mm-wire from="a" out="image" to="l" in="image"></mm-wire>
    <mm-wire id="wb" from="b" out="image" to="l" in="image"></mm-wire>`);
  expect(await h.pixel('l', 50, 50)).toEqual(blue);
  const first = {name: 'a', visible: true, x: 0, y: 0, alpha: 1};
  expect(await saved(h, 'l')).toEqual([
    {...first, sort: 10},
    {...first, name: 'b', sort: 11},
  ]);
  const names = h.page.locator('#l .mm-name');
  await expect(names).toHaveText(['b', 'a']);

  await h.page.locator('#l li').first().getByTitle('move down').click();
  await h.frames();
  expect(await h.pixel('l', 50, 50)).toEqual(red);
  expect((await saved(h, 'l')).map((layer: any) => [layer.name, layer.sort])).toEqual([
    ['b', 1],
    ['a', 2],
  ]);

  // Drag the bottom row to the top
  const rows = h.page.locator('#l li');
  const from = (await rows.nth(1).locator('.mm-preview').boundingBox())!;
  const to = (await rows.nth(0).boundingBox())!;
  await h.page.mouse.move(from.x + 10, from.y + 10);
  await h.page.mouse.down();
  await h.page.mouse.move(from.x + 10, to.y + 2, {steps: 5});
  await h.page.mouse.up();
  await expect(names).toHaveText(['b', 'a']);
  await h.frames();
  expect(await h.pixel('l', 50, 50)).toEqual(blue);

  // Move the selected (top) layer by dragging on the picture, then by arrows
  await rows.nth(0).locator('.mm-name').click();
  await stroke(h, '#l .mm-canvas', [50, 50], [80, 60]);
  await h.page.keyboard.press('ArrowRight');
  await h.frames();
  expect(await saved(h, 'l')).toMatchObject([
    {name: 'a', x: 0, y: 0},
    {name: 'b', x: 31, y: 10},
  ]);
  expect(await h.pixel('l', 120, 60)).toEqual(blue);
  expect(await h.pixel('l', 10, 50)).toEqual(red);

  await rows.nth(0).locator('.mm-alpha').fill('0.5');
  await rows.nth(1).locator('.mm-visible').uncheck();
  await h.frames();
  expect((await h.pixel('l', 80, 60))[3]).toBeCloseTo(128, -1);
  expect((await saved(h, 'l')).map((layer: any) => [layer.visible, layer.alpha])).toEqual([
    [false, 1],
    [true, 0.5],
  ]);

  // Unplugging everything drops the layers and keeps their settings
  await h.run('wb', (el) => {
    for (const wire of el.parentNode.querySelectorAll('mm-wire')) wire.remove();
  });
  await h.frames();
  await expect(rows).toHaveCount(0);
  expect((await h.pixel('l', 80, 60))[3]).toBe(0);
  expect((await saved(h, 'l')).length).toBe(2);
});

test('saved layers go to sources in order of arrival, tile, and can be deleted [image-layers]', async ({
  h,
}) => {
  const layers = JSON.stringify([
    {name: 'canvas-7', visible: true, sort: 1, x: 100, y: 0, alpha: 1},
    {name: 'canvas-9', visible: true, sort: 2, x: 0, y: 100, alpha: 1},
  ]);
  await h.mount(`${discs}
    <mm-image-layers id="l" width="200" height="200" layers='${layers}'></mm-image-layers>
    <mm-wire from="a" out="image" to="l" in="image"></mm-wire>
    <mm-wire from="b" out="image" to="l" in="image"></mm-wire>`);
  expect(await h.pixel('l', 150, 50)).toEqual(red);
  expect(await h.pixel('l', 50, 150)).toEqual(blue);
  expect(await h.pixel('l', 50, 50)).toEqual(clear);
  await expect(h.page.locator('#l .mm-name')).toHaveText(['canvas-9', 'canvas-7']);
  expect(await saved(h, 'l')).toEqual(JSON.parse(layers));

  await h.run('l', (el) => (el.tile = true));
  await h.run('l', (el) => (el.width = 100));
  await h.frames();
  expect(await h.pixel('l', 50, 50)).toEqual(red);

  await h.page.locator('#l li').first().getByTitle('delete layer').click();
  await h.frames();
  expect((await saved(h, 'l')).map((layer: any) => layer.name)).toEqual(['canvas-7']);
});

test('view layers stacks the canvases of other nodes [view-layers]', async ({h}) => {
  await h.mount(`${discs}<mm-view-layers id="v"></mm-view-layers>`);
  const rows = h.page.locator('#v li');
  await expect(rows).toHaveCount(2); // listed after a second
  await rows.nth(0).locator('input').check();
  await rows.nth(1).locator('input').check();
  expect(await h.pixel('v', 50, 50)).toEqual(blue);
  await rows.nth(0).getByTitle('move down').click();
  expect(await h.pixel('v', 50, 50)).toEqual(red);
  // Follows its sources
  await h.run('a', (el) => (el.fill = '#00ff00'));
  await h.frames();
  expect(await h.pixel('v', 50, 50)).toEqual([0, 255, 0, 255]);
  await rows.nth(1).locator('input').uncheck();
  expect(await h.pixel('v', 50, 50)).toEqual(blue);
});

test('mapper warps layers by their corners and saves them [image-mapper]', async ({h}) => {
  await h.mount(`
    <mm-image-circle id="a" fill="#ff0000"></mm-image-circle>
    <mm-image-mapper id="m" style="height: 600px"></mm-image-mapper>
    <mm-wire from="a" out="image" to="m" in="image"></mm-wire>`);
  expect(await h.pixel('m', 50, 50)).toEqual(red);
  expect(await h.pixel('m', 150, 50)).toEqual(clear);
  expect(await saved(h, 'm')).toEqual([
    {
      name: 'a',
      visible: true,
      sort: 10,
      x0: 0,
      y0: 0,
      x1: 100,
      y1: 0,
      x2: 0,
      y2: 100,
      x3: 100,
      y3: 100,
    },
  ]);

  // Drag the bottom right corner out
  const handle = (await h.page.locator('#m [title="bottom-right"]').boundingBox())!;
  const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2];
  await h.page.mouse.move(x, y);
  await h.page.mouse.down();
  await h.page.mouse.move(x + 200, y + 100, {steps: 4});
  await h.page.mouse.up();
  await h.frames();
  expect(await saved(h, 'm')).toMatchObject([{x3: 300, y3: 200}]);
  expect(await h.pixel('m', 150, 100)).toEqual(red);

  // Arrows nudge the selected corner, or the whole layer without one
  await h.page.keyboard.press('ArrowDown');
  expect(await saved(h, 'm')).toMatchObject([{y0: 0, y3: 201}]);
  await h.page.locator('#m button', {hasText: 'deselect'}).click();
  await expect(h.page.locator('#m [title="bottom-right"]')).toBeHidden();
  await h.page.mouse.click(...(await at(h, '#m .mm-canvas', 40, 40)));
  await expect(h.page.locator('#m [title="bottom-right"]')).toBeVisible();
  await h.page.keyboard.press('ArrowRight');
  expect(await saved(h, 'm')).toMatchObject([{x0: 1, x3: 301}]);

  // Perspective, not a stretched pair of triangles: in a trapezoid the middle
  // of the source lands where the diagonals cross
  const corner = await h.run('m', async (el) => {
    const source = document.createElement('canvas');
    source.width = source.height = 100;
    const context = source.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 100, 50);
    context.fillStyle = '#0000ff';
    context.fillRect(0, 50, 100, 50);
    el.selected.canvas = source;
    Object.assign(el.selected, {
      x0: 150,
      y0: 0,
      x1: 250,
      y1: 0,
      x2: 0,
      y2: 400,
      x3: 400,
      y3: 400,
    });
    el.requestUpdate();
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const pixel = (y: number) => [...el.canvas.getContext('2d').getImageData(200, y, 1, 1).data];
    return [pixel(70), pixel(90)];
  });
  expect(corner).toEqual([red, blue]);
});
