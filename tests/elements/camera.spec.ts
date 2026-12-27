// The parts that a camera is made of.
import {test, expect, type Harness} from './harness.ts';

const red = [255, 0, 0, 255];
const blue = [0, 0, 255, 255];
const png = (h: Harness, color: string, width = 60, height = 40) =>
  h.page.evaluate(
    ([color, width, height]) => {
      const canvas = Object.assign(document.createElement('canvas'), {width, height});
      const context = canvas.getContext('2d')!;
      context.fillStyle = color as string;
      context.fillRect(0, 0, width as number, height as number);
      return canvas.toDataURL().split(',')[1];
    },
    [color, width, height]
  );

test('the source sends its picture at its fps, its cameras, and lets go [video-camera]', async ({h}) => {
  await h.mount('<mm-video-camera id="c" fps="10"></mm-video-camera>');
  await h.run('c', (el) => el.start());
  expect(await h.sent('c.live')).toEqual([true]);
  await expect.poll(async () => (await h.sent('c.stream')).length).toBeGreaterThan(1);
  await expect.poll(async () => (await h.sent('c.cameras')).at(-1)?.length).toBeGreaterThan(0);
  const [cameras] = await h.sent('c.cameras');
  expect(cameras[0]).toEqual({value: expect.any(String), label: expect.any(String)});
  expect((await h.sent('c.device')).at(-1)).toBe(cameras[0].value);
  await expect(h.page.locator('#c .mm-info')).toHaveText(/^camera: \d+x\d+$/);
  const before = (await h.sent('c.stream')).length;
  await h.page.waitForTimeout(1000);
  const frames = (await h.sent('c.stream')).length - before;
  expect(frames).toBeGreaterThanOrEqual(8);
  expect(frames).toBeLessThanOrEqual(12);

  // The one in use, chosen again, runs on; another start ends the one before
  const states = await h.run('c', async (el) => {
    const first = el.stream.getTracks()[0];
    el.device = el.current;
    const same = el.stream?.getTracks()[0] === first;
    await el.onStart();
    const second = el.stream.getTracks()[0];
    const parent = el.parentNode;
    el.remove();
    const states = [same, first.readyState, second.readyState, el.stream];
    parent.append(el);
    return states;
  });
  expect(states).toEqual([true, 'ended', 'ended', null]);
  await expect.poll(() => h.run('c', (el) => el.stream?.getTracks()[0].readyState)).toBe('live');
  // A stop while the camera is still opening wins
  await h.run('c', async (el) => {
    const opening = el.onStart();
    el.stop();
    await opening;
  });
  expect(await h.run('c', (el) => [el.stream, el.video.srcObject, el.hasAttribute('live')])).toEqual([
    null,
    null,
    false,
  ]);
  expect((await h.sent('c.live')).at(-1)).toBe(false);
});

test('a menu sends its choice, and saves it unless told not to [ui-select]', async ({h}) => {
  await h.mount(`<mm-ui-select id="s" label="size" options="320x240, 640x480"></mm-ui-select>
    <mm-ui-select id="t" keep="false"></mm-ui-select>`);
  // What shows is what is chosen
  expect(await h.sent('s.value')).toEqual(['320x240']);
  await h.page.getByLabel('size').selectOption('640x480');
  expect((await h.sent('s.value')).at(-1)).toBe('640x480');
  expect(await h.run('s', (el) => el.getAttribute('value'))).toBe('640x480');
  // A value that isn't listed is added
  await h.run('s', (el) => (el.value = '100x100'));
  await expect(h.page.getByLabel('size')).toHaveValue('100x100');

  await expect(h.page.locator('#t')).toHaveAttribute('empty');
  await h.run('t', (el) => {
    el.value = 'b';
    el.options = [
      {value: 'a', label: 'Front'},
      {value: 'b', label: 'Back'},
    ];
  });
  await expect(h.page.locator('#t option:checked')).toHaveText('Back');
  await h.page.locator('#t select').selectOption({label: 'Front'});
  expect(await h.sent('t.value')).toEqual(['b', 'a']);
  expect(await h.run('t', (el) => el.getAttribute('value'))).toBeNull();
});

test('one picture shows through another, which is kept [image-blend]', async ({h}) => {
  await h.mount('<mm-image-blend id="b" opacity="0.5"></mm-image-blend>');
  await h.run('b', (el) => {
    const make = (color: string, x = 0) => {
      const canvas = Object.assign(document.createElement('canvas'), {width: 40, height: 20});
      const context = canvas.getContext('2d')!;
      context.fillStyle = color;
      context.fillRect(x, 0, 40, 20);
      return canvas;
    };
    const over = make('#0000ff', 20);
    el.under = make('#ff0000');
    el.over = over;
    // What becomes of the original doesn't matter
    over.getContext('2d')!.clearRect(0, 0, 40, 20);
  });
  await h.frames();
  expect(await h.pixel('b', 5, 5)).toEqual(red);
  const [r, , b] = await h.pixel('b', 35, 5);
  expect(r).toBeGreaterThan(110);
  expect(b).toBeGreaterThan(110);
  await h.run('b', (el) => (el.mirror = true));
  await h.frames();
  expect(await h.pixel('b', 35, 5)).toEqual(red);
  await h.run('b', (el) => (el.show = false));
  await h.frames();
  expect(await h.pixel('b', 5, 5)).toEqual(red);
  await h.run('b', (el) => Object.assign(el, {show: true, opacity: 1, mirror: false}));
  await h.frames();
  expect(await h.pixel('b', 35, 5)).toEqual(blue);
});

test('an image is chosen from this device [image-file]', async ({h}) => {
  await h.mount(
    '<mm-image-file id="f"></mm-image-file><mm-image-fit id="g"></mm-image-fit><mm-wire from="f" out="image" to="g" in="image"></mm-wire>'
  );
  const buffer = Buffer.from(await png(h, '#0000ff'), 'base64');
  const input = h.page.locator('#f input[type=file]');
  await input.setInputFiles({name: 'a.png', mimeType: 'image/png', buffer});
  await expect.poll(() => h.sent('f.chosen')).toEqual([true]);
  await expect.poll(() => h.pixel('g', 5, 5)).toEqual(blue);
  await input.setInputFiles({name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('nonsense')});
  await expect(h.page.locator('#f .mm-info')).toHaveText('(could not read that image)');
  expect((await h.sent('f.image')).length).toBe(1);
});

test('a size in one, a checkbox with a text, and a gate that waits [image-fit] [ui-checkbox] [util-gate]', async ({
  h,
}) => {
  await h.mount(`<mm-image-fit id="f" size="64x48"></mm-image-fit>
    <mm-ui-checkbox id="c" label="onion skin"></mm-ui-checkbox><mm-util-gate id="g"></mm-util-gate>`);
  expect(await h.run('f', (el) => [el.width, el.height])).toEqual([64, 48]);
  await h.page.getByLabel('onion skin').check();
  expect(await h.sent('c.checked')).toEqual([true]);
  await h.run('g', (el) => {
    el.send();
    el.data = 1;
    el.data = 2;
    el.send();
  });
  expect(await h.sent('g.data')).toEqual([1, 2]);
  await h.run('g', (el) => {
    el.one();
    el.cancel();
    el.data = 3;
  });
  expect(await h.sent('g.data')).toEqual([1, 2]);
});
