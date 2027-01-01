import {readFile} from 'node:fs/promises';
// The animation of the library, a box of small parts. Then the parts by themselves.
import {test, expect, type Harness} from './harness.ts';

/** Sends a solid canvas of this color into an input. */
const paint = (h: Harness, id: string, input: string, color: string, size = 20) =>
  h.page.locator('#' + id).evaluate(
    (element: any, [name, fill, side]: any) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = side;
      const context = canvas.getContext('2d')!;
      context.fillStyle = fill;
      context.fillRect(0, 0, side, side);
      element[name] = canvas;
      // the sender reuses its canvas
      context.clearRect(0, 0, side, side);
    },
    [input, color, size] as const
  );
const count = (h: Harness) => h.run('a', (el) => el.retained('animation').length);

test('stacks frames, steps through them and keeps a maximum [animation]', async ({h}) => {
  await h.mount(`<mm-animation id="a"></mm-animation>`);
  for (const color of ['#ff0000', '#00ff00', '#0000ff']) await paint(h, 'a', 'push', color);
  expect(await h.pixel('a', 5, 5)).toEqual([0, 0, 255, 255]);
  expect(
    await h.run('a', (el) => {
      el.send();
      const {length, width, fps} = el.retained('animation');
      return [length, width, fps];
    })
  ).toEqual([3, 20, 12]);
  await h.run('a', (el) => el.next());
  expect(await h.pixel('a', 5, 5)).toEqual([255, 0, 0, 255]);
  await h.run('a', (el) => el.prev());
  expect(await h.pixel('a', 5, 5)).toEqual([0, 0, 255, 255]);
  await h.run('a', (el) => (el.sendOne = 1));
  expect(await h.pixel('a', 5, 5)).toEqual([0, 255, 0, 255]);

  await h.page.locator('#a canvas').first().hover();
  await h.page.mouse.wheel(0, 100);
  await expect(h.page.locator('#a')).toContainText('frame 1/3');

  await h.page.getByRole('button', {name: 'delete frame'}).click();
  await expect(h.page.locator('#a')).toContainText('frame 1/2');
  expect(await h.pixel('a', 5, 5)).toEqual([0, 255, 0, 255]);
  await h.run('a', (el) => (el.length = 1));
  expect(await count(h)).toBe(1);
  await paint(h, 'a', 'push', '#ffff00');
  expect(await count(h)).toBe(1);
  expect(await h.pixel('a', 5, 5)).toEqual([255, 255, 0, 255]);
  await h.run('a', (el) => el.clear());
  await expect(h.page.locator('#a')).toContainText('frame 0/0');
  expect(await h.pixel('a', 5, 5)).toEqual([0, 0, 0, 0]);
});

test('plays at its fps, also back and forth, and saves pingpong [animation]', async ({h}) => {
  await h.mount(`<mm-animation id="a" fps="20"></mm-animation>`);
  for (const color of ['#ff0000', '#00ff00', '#0000ff']) await paint(h, 'a', 'push', color);
  await h.page.getByLabel('pingpong').check();
  await expect(h.page.locator('#a')).toHaveAttribute('pingpong', 'true');
  const seen = await h.run('a', async (el) => {
    const shown: number[] = [];
    el.addEventListener('image', () => shown.push(parseInt(el.textContent.match(/frame (\d+)/)[1]) - 1));
    el.play();
    await new Promise((done) => setTimeout(done, 520));
    el.pause();
    return shown;
  });
  expect(seen.length).toBeGreaterThanOrEqual(6);
  expect(seen.length).toBeLessThanOrEqual(12);
  expect(seen.slice(0, 5)).toEqual([1, 0, 1, 2, 1]);
  await h.frames(10);
  await h.run('a', (el) => (el.pingpong = false));
  await expect(h.page.getByLabel('pingpong')).not.toBeChecked();
});

test('a gif and a spritesheet are made of any animation [animation-export]', async ({h}) => {
  await h.mount(`<mm-animation id="a" fps="10"></mm-animation><mm-animation-export id="e"></mm-animation-export>
    <mm-wire from="a" out="animation" to="e" in="animation"></mm-wire>`);
  // Nothing to make them of yet
  const button = (name: string) => h.page.getByRole('button', {name});
  for (const name of ['make gif', 'make spritesheet']) await expect(button(name)).toBeHidden();
  await h.run('e', (el) => el.encodeGif());
  for (const color of ['#ff0000', '#00ff00', '#0000ff']) await paint(h, 'a', 'push', color);

  await h.page.getByRole('button', {name: 'make gif'}).click();
  const images = h.page.locator('#e figure img');
  await expect(images).toHaveCount(1, {timeout: 10000});
  await expect(h.page.locator('#e')).toContainText('3 frames');
  await expect(h.page.getByRole('button', {name: 'make gif'})).toBeEnabled();
  const [url] = await h.sent('e.gif');
  expect(url).toMatch(/^data:image\/gif;base64,R0lGOD/);
  const decoded = await h.page.evaluate(async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return [image.width, image.height, ...canvas.getContext('2d')!.getImageData(5, 5, 1, 1).data];
  }, url);
  expect(decoded.slice(0, 2)).toEqual([20, 20]);
  expect(decoded[2]).toBeGreaterThan(240);
  expect(decoded[3]).toBeLessThan(15);

  // The bang does what the button does; the animation says that there is a way back
  await h.run('a', (el) => (el.pingpong = true));
  await h.run('e', (el) => el.encodeGif());
  await expect.poll(async () => (await h.sent('e.gif')).length, {timeout: 10000}).toBe(2);
  expect((await h.sent('e.gif'))[1].length).toBeGreaterThan(url.length);
  await expect(h.page.locator('#e')).toContainText('4 frames');
  await expect(images).toHaveCount(2);

  await button('make spritesheet').click();
  await h.run('e', (el) => el.encodeSpritesheet());
  await expect(images).toHaveCount(4);
  expect(await h.sent('e.spritesheet')).toEqual(['canvas 60x20', 'canvas 60x20']);
  await expect
    .poll(() =>
      images.evaluateAll((all: HTMLImageElement[]) => all.map((img) => [img.naturalWidth, img.naturalHeight]))
    )
    .toContainEqual([60, 20]);
});

test('the box shows the buttons that can do something, and saves its speed [animation] [ui-hslider]', async ({
  h,
}) => {
  await h.mount('<mm-animation id="a"></mm-animation>');
  const button = (name: string) => h.page.getByRole('button', {name, exact: true});
  for (const name of ['play', 'pause', 'prev', 'delete frame']) await expect(button(name)).toBeHidden();
  await paint(h, 'a', 'push', '#ff0000');
  await button('play').click();
  await expect(button('play')).toBeHidden();
  // It plays on while it is filled
  await paint(h, 'a', 'push', '#0000ff');
  await button('pause').click();
  for (const name of ['play', 'prev', 'next', 'delete frame']) await expect(button(name)).toBeVisible();
  await h.page.getByRole('slider', {name: 'fps'}).fill('6');
  await expect(h.page.locator('#a')).toHaveAttribute('fps', '6');
  expect(await h.run('a', (el) => el.retained('animation').fps)).toBe(6);
  // Nothing is left to delete after this, and nothing deleted that comes later
  for (let i = 0; i < 2; i++) await button('delete frame').click();
  await expect(button('delete frame')).toBeHidden();
  await paint(h, 'a', 'push', '#ff0000');
  expect(await count(h)).toBe(1);
});

test('frames are copies, the newest are kept, and what was sent stays as it was [animation-frames]', async ({
  h,
}) => {
  await h.mount('<mm-animation-frames id="f" length="3"></mm-animation-frames>');
  for (const color of ['#ff0000', '#00ff00', '#0000ff', '#ffffff']) await paint(h, 'f', 'push', color);
  const seen = await h.run('f', (el) => {
    const colors = ({frames}: any) =>
      frames.map((frame: HTMLCanvasElement) =>
        [...frame.getContext('2d')!.getImageData(5, 5, 1, 1).data].slice(0, 3).join()
      );
    const first = el.retained('animation');
    const before = colors(first);
    el.push = document.createElement('video'); // without a picture
    el.receive('remove', 1);
    const removed = colors(el.retained('animation'));
    el.receive('remove', 9);
    el.length = 1;
    return {
      before,
      removed,
      after: colors(el.retained('animation')),
      first: colors(first),
      size: first.width,
    };
  });
  const [green, blue, white] = ['0,255,0', '0,0,255', '255,255,255'];
  expect(seen).toEqual({
    before: [green, blue, white],
    removed: [green, white],
    after: [white],
    first: [green, blue, white],
    size: 20,
  });
  await h.run('f', (el) => el.clear());
  expect((await h.sent('f.animation')).at(-1)).toEqual({
    width: 0,
    height: 0,
    fps: 12,
    pingpong: false,
    frames: [],
    length: 0,
  });
});

test('at rest the player shows what is new, and stays with what it shows [animation-player]', async ({h}) => {
  await h.mount(`<mm-animation-frames id="f"></mm-animation-frames><mm-animation-player id="p"></mm-animation-player>
    <mm-wire from="f" out="animation" to="p" in="animation"></mm-wire>`);
  for (const color of ['#ff0000', '#00ff00', '#0000ff']) await paint(h, 'f', 'push', color);
  expect(await h.sent('p.index')).toEqual([0, 0, 1, 2]);
  const images = async () => (await h.sent('p.image')).length;
  expect(await images()).toBe(3);
  await h.run('p', (el) => (el.show = 1));
  expect(await images()).toBe(4);
  // The one before goes: this one is the first now, and is not sent again. Nor is it for another speed
  await h.run('f', (el) => {
    el.receive('remove', 0);
    el.fps = 3;
  });
  await expect(h.page.locator('#p')).toHaveText('frame 1/2');
  expect((await h.sent('p.index')).at(-1)).toBe(0);
  expect(await images()).toBe(4);
  // It goes itself: what came after it
  await h.run('f', (el) => el.receive('remove', 0));
  expect(await h.pixel('p', 5, 5)).toEqual([0, 0, 255, 255]);
  // Without frames, or after an index that is not there, nothing breaks
  await h.run('p', (el) => {
    el.show = 7;
    el.play();
  });
  await h.run('f', (el) => el.clear());
  await h.frames(5);
  await expect(h.page.locator('#p')).toHaveText('frame 0/0');
  await expect(h.page.locator('#p')).toHaveAttribute('playing');
});

test('a gif is made in the back, and no more once its node has left [animation-gif]', async ({h}) => {
  await h.mount('<mm-animation-gif id="g"></mm-animation-gif>');
  await h.run('g', (el) => {
    const frame = Object.assign(document.createElement('canvas'), {width: 400, height: 400});
    frame.getContext('2d')!.fillRect(0, 0, 200, 200);
    el.animation = {width: 400, height: 400, fps: 10, frames: Array(12).fill(frame), length: 12};
    el.send();
  });
  await expect(h.page.locator('#g')).toHaveAttribute('busy');
  await h.run('g', (el) => {
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await expect(h.page.locator('#g')).not.toHaveAttribute('busy');
  await h.page.waitForTimeout(500);
  expect(await h.sent('g.gif')).toEqual([]);
  await h.run('g', (el) => el.send());
  await expect(h.page.locator('#g')).toContainText(/^\s*12 frames encoded in [\d.]+s$/, {timeout: 10000});
  expect(await h.sent('g.gif')).toHaveLength(1);
});

test('a spritesheet, and what can and can\u2019t be downloaded [animation-sheet] [file-download]', async ({
  h,
}) => {
  await h.mount(`<mm-animation-sheet id="s"></mm-animation-sheet>
    <mm-file-download id="d" filename="sheet.png"></mm-file-download>
    <mm-wire from="s" out="image" to="d" in="file"></mm-wire>`);
  await h.run('s', (el) => {
    const frame = (color: string) => {
      const canvas = Object.assign(document.createElement('canvas'), {width: 20, height: 10});
      const context = canvas.getContext('2d')!;
      context.fillStyle = color;
      context.fillRect(0, 0, 20, 10);
      return canvas;
    };
    el.send();
    el.animation = {width: 20, height: 10, fps: 10, frames: [frame('#ff0000'), frame('#0000ff')], length: 2};
    el.send();
  });
  expect(await h.sent('s.image')).toEqual(['canvas 40x10']);
  expect(await h.pixel('s', 5, 5)).toEqual([255, 0, 0, 255]);
  expect(await h.pixel('s', 25, 5)).toEqual([0, 0, 255, 255]);
  const link = h.page.locator('#d a');
  await expect(h.page.locator('#d figcaption')).toHaveText('download sheet.png 1kb');
  const [file] = await Promise.all([h.page.waitForEvent('download'), link.click()]);
  expect(file.suggestedFilename()).toBe('sheet.png');
  // Text has no picture; and a canvas can be too large
  await h.run('d', (el) => {
    el.filename = 'a.txt';
    el.file = 'data:text/plain,hello';
  });
  await expect(link).toHaveText(['download a.txt', 'download sheet.png']);
  await expect(h.page.locator('#d img')).toHaveCount(1);
  await h.run('d', (el) => (el.file = Object.assign(document.createElement('canvas'), {width: 0})));
  await expect(h.page.locator('#d')).toContainText('Is it too large?');
  await expect(link).toHaveCount(2);
  await h.run('d', (el) => el.clear());
  await expect(h.page.locator('#d')).toHaveText('');
});

test('a download without a list is a button, for the latest as it is at the press [file-download]', async ({
  h,
}) => {
  await h.mount('<mm-file-download id="d" list="false" label="Save it" filename="a.png"></mm-file-download>');
  const button = h.page.getByRole('button', {name: 'Save it'});
  const press = async (how: () => Promise<unknown>) => {
    const [file] = await Promise.all([h.page.waitForEvent('download'), how()]);
    return {name: file.suggestedFilename(), data: await readFile(await file.path())};
  };
  await expect(button).toBeDisabled();
  // It goes on changing after it came
  await h.run('d', (el) => {
    const canvas = Object.assign(document.createElement('canvas'), {width: 20, height: 10});
    el.file = canvas;
    canvas.width = 30;
  });
  for (const how of [() => button.click(), () => h.run('d', (el) => el.save())]) {
    const {name, data} = await press(how);
    expect(name).toBe('a.png');
    expect([data.readUInt32BE(16), data.readUInt32BE(20)]).toEqual([30, 10]);
  }
  await expect(h.page.locator('#d figure')).toHaveCount(0);
  await h.run('d', (el) => {
    el.filename = 'a.txt';
    el.file = 'data:text/plain,hello';
  });
  expect(await press(() => button.click())).toEqual({name: 'a.txt', data: Buffer.from('hello')});
  await h.run('d', (el) => (el.file = 'nothing'));
  await button.click();
  await expect(h.page.locator('#d')).toContainText('Is it too large?');
  await h.run('d', (el) => el.clear());
  await expect(button).toBeDisabled();
  await h.run('d', (el) => (el.list = true));
  await expect(button).toHaveCount(0);
});
