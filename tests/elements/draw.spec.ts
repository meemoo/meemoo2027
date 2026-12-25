import {test, expect, type Harness} from './harness.ts';

const red = [255, 0, 0, 255];
const green = [0, 255, 0, 255];
const blue = [0, 0, 255, 255];
const empty = [0, 0, 0, 0];

/** Feeds an input a new canvas painted with [color, x, y, w, h] rectangles. */
async function feed(
  h: Harness,
  id: string,
  input: string,
  width: number,
  height: number,
  ...rects: [string, number, number, number, number][]
) {
  await h.page.locator('#' + id).evaluate(
    (element: any, [input, width, height, rects]: any) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d')!;
      for (const [color, ...box] of rects) {
        context.fillStyle = color;
        context.fillRect(...(box as [number, number, number, number]));
      }
      element[input] = canvas;
    },
    [input, width, height, rects]
  );
  await h.frames();
}

const solid = (h: Harness, id: string, input: string, color: string, width: number, height: number) =>
  feed(h, id, input, width, height, [color, 0, 0, width, height]);

const size = (h: Harness, id: string) => h.run(id, (el) => [el.canvas.width, el.canvas.height]);

test('loads a url, holds a canvas, and reports a failed load [image-in]', async ({h}) => {
  await h.mount(
    '<mm-image-in id="a" url="/tests/assets/color-test.jpg"></mm-image-in><mm-image-in id="b"></mm-image-in>'
  );
  await expect.poll(() => h.sent('a.image')).toEqual(['canvas 400x300']);
  expect((await h.pixel('a', 10, 10))[3]).toBe(255);

  await solid(h, 'b', 'image', '#ff0000', 20, 10);
  expect(await size(h, 'b')).toEqual([20, 10]);
  expect(await h.pixel('b', 5, 5)).toEqual(red);
  await h.run('b', (el) => el.send());
  expect(await h.sent('b.image')).toHaveLength(2);

  // A load that is overtaken by an image is ignored
  await h.run('b', (el) => {
    el.url = '/tests/assets/color-test.jpg';
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 7;
    el.image = canvas;
  });
  await h.page.waitForTimeout(300);
  expect(await size(h, 'b')).toEqual([7, 7]);

  await h.run('b', (el) => (el.url = 'data:image/png;base64,AAAA'));
  await expect(h.page.locator('#b .mm-info')).toHaveText(/^Could not load image/);
});

test('draws a rectangle from values, a rect array and a background [image-rectangle]', async ({h}) => {
  await h.mount(`
    <mm-image-rectangle id="a"></mm-image-rectangle>
    <mm-image-rectangle id="b" rect="10, 20, 30, 40" fill="#ff0000" stroke=""></mm-image-rectangle>`);
  expect(await size(h, 'a')).toEqual([500, 500]);
  expect(await h.pixel('a', 200, 200)).toEqual(empty);
  expect((await h.pixel('a', 75, 200))[3]).toBeGreaterThan(0);
  expect(await size(h, 'b')).toEqual([50, 80]);
  expect(await h.pixel('b', 11, 21)).toEqual(red);
  expect(await h.pixel('b', 9, 19)).toEqual(empty);

  await solid(h, 'b', 'background', '#0000ff', 100, 90);
  expect(await size(h, 'b')).toEqual([100, 90]);
  expect(await h.pixel('b', 90, 80)).toEqual(blue);
  expect(await h.pixel('b', 11, 21)).toEqual(red);
  await h.run('b', (el) => el.unplugged('background'));
  await h.frames();
  expect(await size(h, 'b')).toEqual([50, 80]);
});

test('draws a triangle and cuts a matte with it [image-triangle]', async ({h}) => {
  await h.mount(
    '<mm-image-triangle id="t" point0="20, 40" point1="100, 40" point2="60, 100"></mm-image-triangle>'
  );
  expect(await size(h, 't')).toEqual([120, 140]);
  expect(await h.pixel('t', 60, 60)).toEqual([0, 0, 0, 255]);
  expect(await h.pixel('t', 25, 90)).toEqual(empty);
  await solid(h, 't', 'matte', '#00ff00', 120, 140);
  expect(await h.pixel('t', 60, 60)).toEqual(green);
  expect(await h.pixel('t', 25, 90)).toEqual(empty);
});

test('sizes the canvas to the text and draws it [image-text]', async ({h}) => {
  await h.mount('<mm-image-text id="t" text="i" fill="#ff0000" stroke=""></mm-image-text>');
  const [narrow, height] = await size(h, 't');
  expect(height).toBe(60);
  const count = () =>
    h.run('t', (el) => {
      const {data} = el.context.getImageData(0, 0, el.canvas.width, el.canvas.height);
      let red = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 3] > 200) red++;
      return red;
    });
  const ink = await count();
  expect(ink).toBeGreaterThan(10);
  await h.run('t', (el) => (el.text = 'iiiiiiiiii'));
  await h.frames();
  expect((await size(h, 't'))[0]).toBeGreaterThan(narrow + 40);
  expect(await count()).toBeGreaterThan(ink * 5);
});

test('fits an image by cropping the longer side [image-fit]', async ({h}) => {
  await h.mount('<mm-image-fit id="f" width="50" height="50"></mm-image-fit>');
  expect(await h.sent('f.image')).toEqual([]);
  await feed(
    h,
    'f',
    'image',
    200,
    100,
    ['#ff0000', 0, 0, 50, 100],
    ['#00ff00', 50, 0, 100, 100],
    ['#ff0000', 150, 0, 50, 100]
  );
  expect(await size(h, 'f')).toEqual([50, 50]);
  expect(await h.pixel('f', 1, 25)).toEqual(green);
  expect(await h.pixel('f', 48, 25)).toEqual(green);
  await expect(h.page.locator('#f .mm-info')).toHaveText('input: 200x100, output: 50x50');
});

test('crops by values and by a rect [image-crop]', async ({h}) => {
  await h.mount('<mm-image-crop id="c" x="10" width="20" height="20"></mm-image-crop>');
  await feed(h, 'c', 'image', 100, 100, ['#ff0000', 0, 0, 50, 100], ['#0000ff', 50, 0, 50, 100]);
  expect(await size(h, 'c')).toEqual([20, 20]);
  expect(await h.pixel('c', 19, 19)).toEqual(red);
  await h.run('c', (el) => (el.rect = [45, 0, 10, 30]));
  await h.frames();
  expect(await size(h, 'c')).toEqual([10, 30]);
  expect(await h.pixel('c', 4, 0)).toEqual(red);
  expect(await h.pixel('c', 5, 0)).toEqual(blue);
});

test('tiles with and without mirroring, from an offset [image-tile]', async ({h}) => {
  await h.mount('<mm-image-tile id="t" width="40" height="40" mirror="none"></mm-image-tile>');
  // left half red, right half blue, bottom row green
  await feed(
    h,
    't',
    'image',
    10,
    10,
    ['#ff0000', 0, 0, 5, 10],
    ['#0000ff', 5, 0, 5, 10],
    ['#00ff00', 0, 9, 10, 1]
  );
  expect(await size(h, 't')).toEqual([40, 40]);
  expect(await h.pixel('t', 31, 31)).toEqual(red);
  expect(await h.pixel('t', 17, 0)).toEqual(blue);
  await h.run('t', (el) => (el.mirror = 'xy'));
  await h.frames();
  expect(await h.pixel('t', 12, 0)).toEqual(blue);
  expect(await h.pixel('t', 17, 0)).toEqual(red);
  expect(await h.pixel('t', 0, 10)).toEqual(green);
  expect(await h.pixel('t', 0, 19)).toEqual(red);
  await h.run('t', (el) => (el.x = 3));
  await h.frames();
  expect(await h.pixel('t', 0, 0)).toEqual(red);
  expect(await h.pixel('t', 8, 0)).toEqual(blue);
});

test('centers, scales, turns and composites an image [image-transform]', async ({h}) => {
  await h.mount(
    '<mm-image-transform id="t" width="100" height="100" scale="2" translate-x="10" rotate="0.25"></mm-image-transform>'
  );
  // 20x10, scaled and turned a quarter: 20 wide, 40 high, around (60, 50)
  await solid(h, 't', 'image', '#ff0000', 20, 10);
  expect(await h.pixel('t', 60, 32)).toEqual(red);
  expect(await h.pixel('t', 75, 50)).toEqual(empty);
  await solid(h, 't', 'background', '#0000ff', 100, 100);
  expect(await h.pixel('t', 75, 50)).toEqual(blue);
  await h.run('t', (el) => (el.composite = 'destination-over'));
  await h.frames();
  expect(await h.pixel('t', 60, 50)).toEqual(blue);
  await h.run('t', (el) => {
    el.composite = 'source-over';
    el.unplugged('background');
    el.unplugged('image');
  });
  await h.frames();
  expect(await h.pixel('t', 60, 50)).toEqual(empty);
});

test('leaves trails until cleared [image-trails]', async ({h}) => {
  await h.mount('<mm-image-trails id="t"></mm-image-trails>');
  await feed(h, 't', 'image', 20, 10, ['#ff0000', 0, 0, 5, 10]);
  await feed(h, 't', 'image', 20, 10, ['#0000ff', 10, 0, 5, 10]);
  expect(await h.pixel('t', 2, 2)).toEqual(red);
  expect(await h.pixel('t', 12, 2)).toEqual(blue);
  await h.run('t', (el) => el.clear());
  expect(await h.pixel('t', 2, 2)).toEqual(empty);
  await h.run('t', (el) => (el.composite = 'lighter'));
  await solid(h, 't', 'image', '#ff0000', 20, 10);
  await solid(h, 't', 'image', '#0000ff', 20, 10);
  expect(await h.pixel('t', 2, 2)).toEqual([255, 0, 255, 255]);
  expect((await h.sent('t.image')).length).toBe(4);
});

test('interlaces strips and sends after the last image [image-interlace]', async ({h}) => {
  await h.mount('<mm-image-interlace id="i" count="2" size="5"></mm-image-interlace>');
  await solid(h, 'i', 'image', '#ff0000', 20, 10);
  expect(await h.sent('i.image')).toEqual([]);
  await solid(h, 'i', 'image', '#0000ff', 20, 10);
  expect(await h.sent('i.image')).toEqual(['canvas 40x10']);
  for (const [x, color] of [
    [2, red],
    [7, blue],
    [32, red],
    [37, blue],
  ] as const) {
    expect(await h.pixel('i', x, 5)).toEqual(color);
  }
  const download = h.page.waitForEvent('download');
  await h.page.locator('#i button').click();
  expect((await download).suggestedFilename()).toMatch(/^meemoo-i-.*\.png$/);
  await h.run('i', (el) => el.clear());
  expect(await size(h, 'i')).toEqual([10, 10]);
  // Clearing keeps the count
  await solid(h, 'i', 'image', '#ff0000', 20, 10);
  await solid(h, 'i', 'image', '#0000ff', 20, 10);
  expect(await h.sent('i.image')).toHaveLength(2);
});

test('stacks images in a grid, in either order [image-grid]', async ({h}) => {
  await h.mount('<mm-image-grid id="g" width="20" height="20" rows="2" columns="2"></mm-image-grid>');
  for (const color of ['#ff0000', '#00ff00', '#0000ff']) await solid(h, 'g', 'image', color, 30, 30);
  expect(await h.pixel('g', 5, 5)).toEqual(red);
  expect(await h.pixel('g', 15, 5)).toEqual(green);
  expect(await h.pixel('g', 5, 15)).toEqual(blue);
  expect(await h.pixel('g', 15, 15)).toEqual(empty);
  await h.run('g', (el) => (el.reverse = true));
  await h.frames();
  expect(await h.pixel('g', 5, 5)).toEqual(blue);
  // A full grid drops the oldest
  await solid(h, 'g', 'image', '#ffffff', 30, 30);
  await solid(h, 'g', 'image', '#000000', 30, 30);
  expect(await h.pixel('g', 5, 5)).toEqual([0, 0, 0, 255]);
  expect(await h.pixel('g', 15, 15)).toEqual(green);
  await h.run('g', (el) => el.clear());
  await h.frames();
  expect(await h.pixel('g', 5, 5)).toEqual(empty);
});

test('scans one line per frame and sends when done [image-slitscan]', async ({h}) => {
  await h.mount('<mm-image-slitscan id="s" width="8" height="4" speed="2"></mm-image-slitscan>');
  await solid(h, 's', 'stream', '#ff0000', 8, 4);
  expect(await h.pixel('s', 0, 0)).toEqual(empty);
  await h.page.locator('#s button', {hasText: 'start'}).click();
  await solid(h, 's', 'stream', '#ff0000', 8, 4);
  await solid(h, 's', 'stream', '#0000ff', 8, 4);
  expect(await h.pixel('s', 1, 0)).toEqual(red);
  expect(await h.pixel('s', 2, 0)).toEqual(blue);
  expect(await h.pixel('s', 4, 0)).toEqual(empty);
  for (let i = 0; i < 3; i++) await solid(h, 's', 'stream', '#00ff00', 8, 4);
  expect(await h.sent('s.image')).toEqual(['canvas 8x4']);
  expect(await h.run('s', (el) => el.scanning)).toBe(false);

  // Fixed: a continuous scan that reaches the far edge
  await h.run('s', (el) => {
    el.clear();
    el.fixed = true;
    el.direction = 'left';
    el.start();
  });
  await solid(h, 's', 'stream', '#ff0000', 8, 4);
  expect(await h.pixel('s', 7, 0)).toEqual(red);
  await solid(h, 's', 'stream', '#0000ff', 8, 4);
  expect(await h.pixel('s', 7, 0)).toEqual(blue);
  expect(await h.pixel('s', 5, 0)).toEqual(red);
});
