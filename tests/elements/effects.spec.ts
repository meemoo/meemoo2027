import {readFileSync} from 'node:fs';
import {test, expect, type Harness} from './harness.ts';

type Rect = [number, number, number, number, string];

/** Gives an input a canvas painted with rectangles. */
const feed = (h: Harness, id: string, input: string, width: number, height: number, rects: Rect[]) =>
  h.page.evaluate(
    ([id, input, width, height, rects]) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d')!;
      for (const [x, y, w, h, color] of rects) {
        context.fillStyle = color;
        context.fillRect(x, y, w, h);
      }
      (document.getElementById(id) as any)[input] = canvas;
    },
    [id, input, width, height, rects] as const
  );

const gray = (value: number) => `rgb(${value},${value},${value})`;
const pixel = (h: Harness, id: string, x: number, y: number) => () => h.pixel(id, x, y);
const last = async (h: Harness, port: string) => (await h.sent(port)).at(-1);

test('monochrome dithers exactly as before [image-monochrome]', async ({h}) => {
  await h.mount('<mm-image-monochrome id="m"></mm-image-monochrome>');
  // Six grays from 20 to 220, repeating row after row
  const ramp: Rect[] = Array.from({length: 24}, (_, i) => [
    i % 6,
    Math.floor(i / 6),
    1,
    1,
    gray((i % 6) * 40 + 20),
  ]);
  await feed(h, 'm', 'image', 6, 4, ramp);
  const bits = () =>
    h.run('m', (el) => {
      const {data} = el.context.getImageData(0, 0, 6, 4);
      const all = Array.from({length: 24}, (_, i) => (data[i * 4] ? 1 : 0)).join('');
      return all.match(/.{6}/g);
    });
  const expected = {
    atkinson: ['000111', '000111', '001011', '000111'],
    bayer: ['010101', '001111', '010101', '000011'],
    floydsteinberg: ['000111', '001011', '000101', '001011'],
    none: ['000111', '000111', '000111', '000111'],
  };
  for (const [type, pattern] of Object.entries(expected)) {
    await h.page.locator('#m').evaluate((el, type) => el.setAttribute('type', type), type);
    await expect.poll(bits, {message: type}).toEqual(pattern);
  }
  const count = (await h.sent('m.image')).length;
  await h.run('m', (el) => el.send());
  expect((await h.sent('m.image')).length).toBe(count + 1);

  // Removed and back again, the worker starts anew
  await h.run('m', (el) => {
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
    el.threshold = 1;
  });
  await expect.poll(async () => (await bits())!.join('')).toBe('0'.repeat(24));
});

test('chromakey makes the chosen hue transparent [image-chromakey]', async ({h}) => {
  await h.mount('<mm-image-chromakey id="k"></mm-image-chromakey>');
  await feed(h, 'k', 'image', 20, 10, [
    [0, 0, 10, 10, '#20e020'],
    [10, 0, 10, 10, '#e02020'],
  ]);
  await expect.poll(pixel(h, 'k', 15, 5)).toEqual([224, 32, 32, 255]);
  expect((await h.pixel('k', 5, 5))[3]).toBe(0);
  expect(await last(h, 'k.image')).toBe('canvas 20x10');
  // Turn to red
  await h.run('k', (el) => (el.hue = 0));
  await expect.poll(async () => (await h.pixel('k', 15, 5))[3]).toBe(0);
  expect((await h.pixel('k', 5, 5))[3]).toBe(255);
  await h.run('k', (el) => el.unplugged('image'));
  await expect.poll(pixel(h, 'k', 5, 5)).toEqual([0, 0, 0, 0]);
});

test('lumakey cuts white, or black when inverted [image-lumakey]', async ({h}) => {
  await h.mount('<mm-image-lumakey id="k"></mm-image-lumakey>');
  await feed(h, 'k', 'image', 20, 10, [
    [0, 0, 10, 10, 'white'],
    [10, 0, 10, 10, gray(40)],
  ]);
  await expect.poll(pixel(h, 'k', 15, 5)).toEqual([40, 40, 40, 255]);
  expect((await h.pixel('k', 5, 5))[3]).toBe(0);
  await h.run('k', (el) => (el.invert = true));
  await expect.poll(async () => (await h.pixel('k', 5, 5))[3]).toBe(255);
  expect((await h.pixel('k', 15, 5))[3]).toBe(0);
});

test('ascii turns an image into characters [image-ascii]', async ({h}) => {
  await h.mount('<mm-image-ascii id="a" width="4" height="2" characters="#<."></mm-image-ascii>');
  await feed(h, 'a', 'image', 40, 20, [
    [0, 0, 20, 20, 'black'],
    [20, 0, 20, 20, 'white'],
  ]);
  await expect.poll(() => last(h, 'a.text')).toBe('##..\n##..\n');
  await expect(h.page.locator('#a pre')).toHaveText('##..\n##..\n', {
    useInnerText: false,
  });

  await h.run('a', (el) => (el.color = true));
  await expect.poll(() => last(h, 'a.text')).toContain('<span style="color: rgb(255, 255, 255);">.</span>');
  expect(await last(h, 'a.text')).toMatch(/^<pre>.*<\/pre>$/s);

  await h.run('a', (el) => (el.color = false));
  await h.page.getByRole('button', {name: 'ansi'}).click();
  await expect.poll(() => last(h, 'a.text')).toBe('██  \n██  \n');
  expect(await h.run('a', (el) => [el.getAttribute('characters'), el.output.style.lineHeight])).toEqual([
    '█ ',
    '90%',
  ]);
});

test('palette finds the colors, sends them and saves them [image-palette]', async ({h}) => {
  await h.mount('<mm-image-palette id="p" max="4"></mm-image-palette>');
  // Shades of red and of blue, three reds to one blue
  await feed(h, 'p', 'image', 40, 10, [
    [0, 0, 15, 10, 'rgb(200,20,20)'],
    [15, 0, 15, 10, 'rgb(240,20,20)'],
    [30, 0, 10, 10, 'rgb(20,20,200)'],
  ]);
  await expect.poll(async () => (await h.sent('p.palette')).length).toBe(1);
  const palette: string[] = await last(h, 'p.palette');
  // What median cut made of it in 2012: most common box times size first
  expect(palette).toEqual(['rgb(20,20,204)', 'rgb(224,20,20)', 'rgb(60,20,208)', 'rgb(176,20,116)']);
  const saved = await h.run('p', (el) => el.getAttribute('palette'));
  expect(JSON.parse(saved!)).toEqual(palette);

  await h.run('p', (el) => {
    el.sendOne = 1;
    el.random();
    el.send();
  });
  const colors = await h.sent('p.color');
  expect(colors[0]).toBe(palette[1]);
  expect(palette).toContain(colors[1]);
  expect(await h.sent('p.palette')).toHaveLength(2);
  await h.page.locator('#p .mm-swatches button').first().click();
  expect(await last(h, 'p.color')).toBe(palette[0].replaceAll(',', ', '));

  const downloading = h.page.waitForEvent('download');
  await h.page.getByRole('button', {name: 'export hex'}).click();
  const hex = JSON.parse(readFileSync(await (await downloading).path(), 'utf8'));
  expect(hex[0]).toBe('#1414cc');

  // A saved app shows its palette without an image
  await h.mount(`<mm-image-palette id="q" palette='["#ff0000","rgb(0,0,255)"]'></mm-image-palette>`);
  await expect(h.page.locator('#q .mm-swatches button')).toHaveCount(2);
  await h.run('q', (el) => (el.sendOne = 0));
  expect(await h.sent('q.color')).toEqual(['#ff0000']);
});

test('particles spawn, move, respect the maximum and stop [image-particles]', async ({h}) => {
  await h.mount(`<mm-image-particles id="p" width="100" height="100" x="50" y="50"
    speed="0" accel-speed="0" angle-spread="0" life="0" spawn-rate="100" max-particles="3"></mm-image-particles>`);
  await h.frames();
  expect(await h.sent('p.image')).toEqual([]);
  await h.page.getByRole('button', {name: 'start'}).click();
  await expect.poll(() => h.run('p', (el) => el.particles.length)).toBe(3);
  await expect.poll(pixel(h, 'p', 50, 50)).toEqual([0, 0, 0, 255]);
  expect((await h.pixel('p', 20, 20))[3]).toBe(0);
  // Angle 0 is up
  await h.run('p', (el) => {
    el.stop();
    el.speed = 2;
    el.maxParticles = 1;
    el.start();
  });
  await expect.poll(() => h.run('p', (el) => el.particles[0]?.y)).toBeLessThan(30);
  expect(await h.run('p', (el) => [el.particles.length, el.particles[0].x])).toEqual([
    1,
    expect.closeTo(50, 5),
  ]);

  // Nothing runs while removed, and it carries on when back
  const [before, after] = await h.run('p', async (el) => {
    const parent = el.parentNode;
    let count = 0;
    el.addEventListener('image', () => count++);
    const wait = () => new Promise((resolve) => setTimeout(resolve, 100));
    el.remove();
    await wait();
    const before = count;
    parent.append(el);
    await wait();
    return [before, count];
  });
  expect(before).toBe(0);
  expect(after).toBeGreaterThan(1);

  await h.run('p', (el) => el.stop());
  await h.frames();
  const count = (await h.sent('p.image')).length;
  await h.frames();
  expect((await h.sent('p.image')).length).toBe(count);
  expect(await h.run('p', (el) => el.particles.length)).toBe(0);
});

test('particles draw an animation and live only as long as told [image-particles]', async ({h}) => {
  await h.mount(`<mm-image-particles id="p" width="100" height="100" x="55" y="55"
    speed="0" accel-speed="0" life="0.3" spawn-rate="0"></mm-image-particles>`);
  await h.run('p', (el) => {
    const frame = document.createElement('canvas');
    frame.width = frame.height = 10;
    const context = frame.getContext('2d')!;
    context.fillStyle = '#00ff00';
    context.fillRect(0, 0, 10, 10);
    el.animation = {width: 10, height: 10, fps: 10, frames: [frame]};
    el.start();
    el.spawn = 2;
  });
  // Spawned at x - half a sprite and drawn centered there: 45 to 55
  await expect.poll(pixel(h, 'p', 47, 47)).toEqual([0, 255, 0, 255]);
  expect(await h.run('p', (el) => el.particles.length)).toBe(1);
  await h.page.waitForTimeout(500);
  expect(await h.run('p', (el) => el.particles.length)).toBe(0);
});

test('exposure brightens an image [seriously-exposure]', async ({h}) => {
  await h.mount('<mm-seriously-exposure id="e"></mm-seriously-exposure>');
  await feed(h, 'e', 'image', 8, 4, [[0, 0, 8, 4, gray(80)]]);
  await expect.poll(pixel(h, 'e', 4, 2)).toEqual([80, 80, 80, 255]);
  await h.run('e', (el) => (el.exposure = 1));
  // log2((1 + √2)²) = 2.543
  await expect.poll(async () => Math.abs((await h.pixel('e', 4, 2))[0] - 203)).toBeLessThanOrEqual(1);
  expect(await last(h, 'e.image')).toBe('canvas 8x4');
});

test('vignette darkens toward the corners, the right way up [seriously-vignette]', async ({h}) => {
  await h.mount('<mm-seriously-vignette id="v"></mm-seriously-vignette>');
  await feed(h, 'v', 'image', 100, 100, [
    [0, 0, 100, 50, gray(200)],
    [0, 50, 100, 50, gray(100)],
  ]);
  await expect.poll(async () => (await h.pixel('v', 50, 49))[0]).toBeGreaterThan(197);
  // 1 - 2 × 0.495² = 0.51
  expect(Math.abs((await h.pixel('v', 0, 0))[0] - 102)).toBeLessThanOrEqual(2);
  expect(Math.abs((await h.pixel('v', 0, 99))[0] - 51)).toBeLessThanOrEqual(2);
  await h.run('v', (el) => (el.amount = 0));
  await expect.poll(pixel(h, 'v', 0, 0)).toEqual([200, 200, 200, 255]);
});

test('noise changes pixels by the amount, and differs with the timer [seriously-noise]', async ({h}) => {
  await h.mount('<mm-seriously-noise id="n" amount="0"></mm-seriously-noise>');
  await feed(h, 'n', 'image', 32, 32, [[0, 0, 32, 32, gray(128)]]);
  const reds = () =>
    h.run('n', (el) => [...el.context.getImageData(0, 0, 32, 32).data].filter((_, i) => i % 4 === 0));
  await expect.poll(async () => new Set(await reds())).toEqual(new Set([128]));
  await h.run('n', (el) => (el.amount = 1));
  await expect.poll(async () => new Set(await reds()).size).toBeGreaterThan(20);
  const first = await reds();
  await h.run('n', (el) => (el.timer = 7));
  await expect.poll(async () => String(await reds()) !== String(first)).toBe(true);
});

test('sphere wraps the texture, turns by value and by hand [webgl-sphere]', async ({h}) => {
  await h.mount('<mm-webgl-sphere id="s"></mm-webgl-sphere>');
  await expect.poll(pixel(h, 's', 400, 300)).toEqual([0, 0, 0, 255]);
  const red = [255, 0, 0, 255],
    lime = [0, 255, 0, 255],
    blue = [0, 0, 255, 255],
    white = [255, 255, 255, 255];
  // Quarters of the texture from left to right
  await feed(h, 's', 'texture', 1024, 512, [
    [0, 0, 256, 512, 'red'],
    [256, 0, 256, 512, 'lime'],
    [512, 0, 256, 512, 'blue'],
    [768, 0, 256, 512, 'white'],
  ]);
  // The front shows three quarters along, unmirrored
  await expect.poll(pixel(h, 's', 350, 300)).toEqual(blue);
  expect(await h.pixel('s', 450, 300)).toEqual(white);
  expect(await h.pixel('s', 5, 5)).toEqual([0, 0, 0, 255]);
  await h.run('s', (el) => (el.x = 0.25));
  await expect.poll(pixel(h, 's', 350, 300)).toEqual(lime);
  expect(await h.pixel('s', 450, 300)).toEqual(blue);

  // Dragging 900px right is 90 degrees: a quarter turn further
  await h.run('s', (el) => (el.canvas.style.width = '800px'));
  const box = (await h.page.locator('#s canvas').boundingBox())!;
  await h.page.mouse.move(box.x, box.y + 300);
  await h.page.mouse.down();
  await h.page.mouse.move(box.x + 900, box.y + 300);
  await h.page.mouse.up();
  await expect.poll(pixel(h, 's', 350, 300)).toEqual(red);
  expect(await h.pixel('s', 450, 300)).toEqual(lime);

  await h.run('s', (el) => (el.distance = -40));
  await expect.poll(pixel(h, 's', 350, 300)).toEqual([0, 0, 0, 255]);
});
