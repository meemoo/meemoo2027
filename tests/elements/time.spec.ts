import {test, expect} from './harness.ts';
import type {Harness} from './harness.ts';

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

/** Times at which an element fires an event, in ms. */
const record = (h: Harness, id: string, name: string) =>
  h.page.locator('#' + id).evaluate((element: any, event) => {
    const times: number[] = (element.times = []);
    element.addEventListener(event, () => times.push(performance.now()));
  }, name);

test('countdown bangs once after its duration, unless stopped [time-countdown]', async ({h}) => {
  await h.mount('<mm-time-countdown id="c" duration="0.3"></mm-time-countdown>');
  await record(h, 'c', 'bang');
  const started = await h.run('c', (el) => {
    el.start();
    return performance.now();
  });
  await h.page.waitForTimeout(500);
  const times: number[] = await h.run('c', (el) => el.times);
  expect(times.length).toBe(1);
  expect(times[0] - started).toBeGreaterThanOrEqual(295);
  expect(times[0] - started).toBeLessThan(450);
  await expect(h.page.locator('#c .mm-info')).toHaveText('0.3s');
  expect(await h.run('c', (el) => el.querySelector('progress').value)).toBe(0);
  await h.page.getByRole('button', {name: 'start'}).click();
  await h.page.getByRole('button', {name: 'stop'}).click();
  await h.page.waitForTimeout(400);
  expect((await h.sent('c.bang')).length).toBe(1);
});

test('metronome beats at its tempo and stops when removed [time-metronome]', async ({h}) => {
  await h.mount('<mm-time-metronome id="m" bpm="600"></mm-time-metronome>');
  await expect(h.page.locator('#m .mm-info')).toHaveText('600bpm, 100ms');
  expect(await h.sent('m.bang')).toEqual([]);
  await record(h, 'm', 'bang');
  await h.run('m', (el) => el.start());
  await h.page.waitForTimeout(550);
  const times: number[] = await h.run('m', (el) => el.times);
  expect(times.length).toBeGreaterThanOrEqual(4);
  expect((times.at(-1)! - times[0]) / (times.length - 1)).toBeGreaterThan(80);
  expect((times.at(-1)! - times[0]) / (times.length - 1)).toBeLessThan(130);

  const counts = await h.page.evaluate(async () => {
    const el = document.getElementById('m') as any;
    const wait = () => new Promise((done) => setTimeout(done, 250));
    const parent = el.parentNode;
    el.remove();
    const removed = el.times.length;
    await wait();
    const after = el.times.length;
    parent.append(el);
    await wait();
    const back = el.times.length;
    el.stop();
    el.bpm = 1200;
    await wait();
    return {removed, after, back, stopped: el.times.length};
  });
  expect(counts.after).toBe(counts.removed);
  expect(counts.back).toBeGreaterThan(counts.after);
  expect(counts.stopped).toBe(counts.back);
});

test('delay holds values, and keeps copies of images [time-delay]', async ({h}) => {
  await h.mount('<mm-time-delay id="d" hold="3"></mm-time-delay>');
  await h.run('d', (el) => [1, 2, 3, 4].forEach((n) => (el.data = n)));
  expect(await h.sent('d.data')).toEqual([1, 2]);
  await h.run('d', (el) => {
    el.hold = 2;
    el.data = 5;
    el.data = 6;
  });
  expect(await h.sent('d.data')).toEqual([1, 2, 4, 5]);
  await h.run('d', (el) => {
    el.hold = 1;
    el.data = 7;
  });
  expect(await h.sent('d.data')).toEqual([1, 2, 4, 5, 7]);

  await h.run('d', (el) => {
    el.hold = 2;
    el.addEventListener('data', (e: CustomEvent) => (el.last = e.detail));
  });
  await paint(h, 'd', 'data', '#ff0000');
  await paint(h, 'd', 'data', '#0000ff');
  expect(await h.run('d', (el) => [...el.last.getContext('2d').getImageData(1, 1, 1, 1).data])).toEqual([
    255, 0, 0, 255,
  ]);
});

test('throttle drops what comes too fast [time-throttle]', async ({h}) => {
  await h.mount('<mm-time-throttle id="t" fps="10"></mm-time-throttle>');
  await h.run('t', (el) => {
    el.data = 'a';
    el.data = 'b';
  });
  await h.page.waitForTimeout(130);
  await h.run('t', (el) => {
    el.data = 'c';
    el.data = 'd';
  });
  expect(await h.sent('t.data')).toEqual(['a', 'c']);
  await expect(h.page.locator('#t .mm-info')).toHaveText('10fps, 100ms');
});

test('smooth approaches a number and then rests [time-smooth]', async ({h}) => {
  await h.mount('<mm-time-smooth id="s" speed="0.5"></mm-time-smooth>');
  await h.run('s', (el) => (el.number = 8));
  await h.frames(40);
  const sent = await h.sent('s.number');
  expect(sent.slice(0, 3)).toEqual([4, 6, 7]);
  expect(sent.at(-1)).toBe(8);
  await h.frames(5);
  expect((await h.sent('s.number')).length).toBe(sent.length);
});

test('tween plays from one value to the other and says when it is done [time-tween]', async ({h}) => {
  await h.mount('<mm-time-tween id="t" from="10" to="20" duration="0.3" type="Linear"></mm-time-tween>');
  await expect(h.page.locator('#t')).toContainText('Linear.None');
  await record(h, 't', 'complete');
  const started = await h.run('t', (el) => {
    el.start();
    return performance.now();
  });
  await h.page.waitForTimeout(600);
  const values = await h.sent('t.value');
  expect(values.length).toBeGreaterThan(5);
  expect(values).toEqual([...values].sort((a, b) => a - b));
  expect(values.at(-1)).toBe(20);
  const [done] = await h.run('t', (el) => el.times);
  expect(done - started).toBeGreaterThanOrEqual(295);
  expect(done - started).toBeLessThan(450);
  expect(await h.sent('t.complete')).toEqual([true]);
});

test('tween skips by percent and time, eases, and follows a dragged playhead [time-tween]', async ({h}) => {
  await h.mount('<mm-time-tween id="t" to="100" type="Quadratic" ease="In"></mm-time-tween>');
  await h.run('t', (el) => {
    el.percent = 0.5;
    el.time = 2.5;
    el.time = -1.25;
    el.ease = 'None';
    el.percent = 0.25;
  });
  expect(await h.sent('t.value')).toEqual([25, 25, 56.25, 12.5]);
  // the playhead is drawn where the tween is
  const alpha = () =>
    h.run('t', (el) => el.querySelector('canvas').getContext('2d').getImageData(47, 40, 1, 1).data[3]);
  await h.frames();
  expect(await alpha()).toBeGreaterThan(0);
  const box = (await h.page.locator('#t canvas').boundingBox())!;
  await h.page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
  await h.page.mouse.down();
  await h.page.mouse.move(box.x + box.width * 0.55, box.y + box.height / 2);
  await h.page.mouse.up();
  expect((await h.sent('t.value')).at(-1)).toBeCloseTo(50, 0);
});

test('tween loops and pingpongs until stopped [time-tween]', async ({h}) => {
  await h.mount('<mm-time-tween id="t" duration="0.15" type="Linear" pingpong="true"></mm-time-tween>');
  await h.run('t', (el) => el.start());
  await h.page.waitForTimeout(600);
  await h.run('t', (el) => el.stop());
  const values: number[] = await h.sent('t.value');
  const turns = values.slice(2).filter((v, i) => (v - values[i + 1]) * (values[i + 1] - values[i]) < 0);
  expect(turns.length).toBeGreaterThanOrEqual(2);
  expect(await h.sent('t.complete')).toEqual([]);
  await h.frames();
  expect((await h.sent('t.value')).length).toBe(values.length);
});

test('every easing curve runs from 0 to 1 [time-tween]', async ({h}) => {
  await h.mount('<mm-time-tween id="t"></mm-time-tween>');
  const bad = await h.page.evaluate(async () => {
    const {easing} = await import(/* @vite-ignore */ '/elements/lib/easing.js' as string);
    return Object.entries<any>(easing).flatMap(([type, eases]) =>
      Object.entries<any>(eases)
        .filter(
          ([name, run]) =>
            Math.abs(run(0)) > 1e-9 ||
            Math.abs(run(1) - 1) > 1e-9 ||
            (name === 'InOut' && Math.abs(run(0.5) - 0.5) > 0.02)
        )
        .map(([name]) => `${type}.${name}`)
    );
  });
  expect(bad).toEqual([]);
});

test('stats counts frames and switches to milliseconds [util-stats]', async ({h}) => {
  await h.mount('<mm-util-stats id="s"></mm-util-stats>');
  const button = h.page.locator('#s button');
  await expect(button).toHaveText(/\d+ FPS \(\d+-\d+\)/, {timeout: 4000});
  await button.click();
  await expect(button).toHaveText(/\d+ MS \(\d+-\d+\)/);
  expect(
    await h.run('s', (el) => el.querySelector('canvas').getContext('2d').getImageData(73, 29, 1, 1).data[3])
  ).toBeGreaterThan(0);
});

test('animation stacks frames, steps through them and keeps a maximum [variable-animation]', async ({h}) => {
  await h.mount('<mm-variable-animation id="a"></mm-variable-animation>');
  for (const color of ['#ff0000', '#00ff00', '#0000ff']) await paint(h, 'a', 'push', color);
  expect(await h.pixel('a', 5, 5)).toEqual([0, 0, 255, 255]);
  expect(
    await h.run('a', (el) => {
      el.send();
      return [el.animation.length, el.animation.width, el.animation.fps];
    })
  ).toEqual([3, 20, 12]);
  await h.run('a', (el) => el.next());
  expect(await h.pixel('a', 5, 5)).toEqual([255, 0, 0, 255]);
  await h.run('a', (el) => el.prev());
  expect(await h.pixel('a', 5, 5)).toEqual([0, 0, 255, 255]);
  await h.run('a', (el) => (el.sendOne = 1));
  expect(await h.pixel('a', 5, 5)).toEqual([0, 255, 0, 255]);

  await h.page.locator('#a canvas').hover();
  await h.page.mouse.wheel(0, 100);
  await expect(h.page.locator('#a')).toContainText('frame 1/3');

  await h.page.getByRole('button', {name: 'delete frame'}).click();
  await expect(h.page.locator('#a')).toContainText('frame 1/2');
  expect(await h.pixel('a', 5, 5)).toEqual([0, 255, 0, 255]);
  await h.run('a', (el) => (el.length = 1));
  expect(await h.run('a', (el) => el.animation.length)).toBe(1);
  await paint(h, 'a', 'push', '#ffff00');
  expect(await h.run('a', (el) => el.animation.length)).toBe(1);
  expect(await h.pixel('a', 5, 5)).toEqual([255, 255, 0, 255]);
  await h.run('a', (el) => el.clear());
  await expect(h.page.locator('#a')).toContainText('frame 0/0');
  expect(await h.pixel('a', 5, 5)).toEqual([0, 0, 0, 0]);
});

test('animation plays at its fps, also back and forth, and saves pingpong [variable-animation]', async ({
  h,
}) => {
  await h.mount('<mm-variable-animation id="a" fps="20"></mm-variable-animation>');
  for (const color of ['#ff0000', '#00ff00', '#0000ff']) await paint(h, 'a', 'push', color);
  await h.page.getByLabel('pingpong').check();
  await expect(h.page.locator('#a')).toHaveAttribute('pingpong', 'true');
  const seen = await h.run('a', async (el) => {
    const shown: number[] = [];
    el.addEventListener('image', () => shown.push(el.index));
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

test('animation makes a gif and a spritesheet [variable-animation]', async ({h}) => {
  await h.mount('<mm-variable-animation id="a" fps="10"></mm-variable-animation>');
  await h.run('a', (el) => el.sendGif());
  for (const color of ['#ff0000', '#00ff00', '#0000ff']) await paint(h, 'a', 'push', color);

  await h.page.getByRole('button', {name: 'make gif'}).click();
  const images = h.page.locator('#a img.mm-export');
  await expect(images).toHaveCount(1, {timeout: 10000});
  await expect(h.page.locator('#a figcaption')).toContainText('3 frames');
  await expect(h.page.getByRole('button', {name: 'make gif'})).toBeEnabled();
  const [url] = await h.sent('a.gif');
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

  // sendGif only sends; pingpong adds the way back
  await h.run('a', (el) => {
    el.pingpong = true;
    el.sendGif();
  });
  await expect.poll(async () => (await h.sent('a.gif')).length, {timeout: 10000}).toBe(2);
  expect((await h.sent('a.gif'))[1].length).toBeGreaterThan(url.length);
  await expect(images).toHaveCount(1);

  await h.page.getByRole('button', {name: 'make spritesheet'}).click();
  await expect(images).toHaveCount(2);
  await expect
    .poll(() => images.first().evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]))
    .toEqual([60, 20]);
});

test('webm records an image into a video [file-webm]', async ({h}) => {
  await h.mount(`
    <mm-image-circle id="c" fill="#ff0000"></mm-image-circle>
    <mm-file-webm id="w"></mm-file-webm>
    <mm-wire from="c" out="image" to="w" in="image"></mm-wire>`);
  await h.page.getByRole('button', {name: 'start capture'}).click();
  await h.page.waitForTimeout(600);
  await h.run('w', (el) => el.stop());
  await expect.poll(async () => (await h.sent('w.url')).length).toBe(1);
  const [url] = await h.sent('w.url');
  const size = await h.page.evaluate(async (src) => {
    const video = document.createElement('video');
    video.src = src;
    await new Promise((done) => (video.onloadeddata = done));
    return [video.videoWidth, video.videoHeight];
  }, url);
  expect(size).toEqual([100, 100]);
  await expect(h.page.locator('#w a')).toHaveAttribute('href', url);
  // removing the node frees the recording
  expect(
    await h.run('w', async (el) => {
      const src = el.querySelector('a').href;
      el.remove();
      await null;
      return fetch(src).then(
        () => 'alive',
        () => 'revoked'
      );
    })
  ).toBe('revoked');
  h.errors = h.errors.filter((error) => !error.includes('ERR_FILE_NOT_FOUND'));
});

test('lottie builds a file from an animation and clears it [file-lottie]', async ({h}) => {
  await h.mount(`
    <mm-variable-animation id="a"></mm-variable-animation>
    <mm-file-lottie id="l" quality="0.5"></mm-file-lottie>
    <mm-wire from="a" out="animation" to="l" in="animation"></mm-wire>`);
  await h.run('l', (el) => el.build());
  await paint(h, 'a', 'push', '#ff0000');
  await paint(h, 'a', 'push', '#0000ff');
  await expect(h.page.locator('#l .mm-info')).toHaveText('20x20, 2 frames');
  await h.run('l', (el) => el.build());
  const [url] = await h.sent('l.url');
  const json = await h.page.evaluate((src) => fetch(src).then((response) => response.json()), url);
  expect([json.w, json.h, json.fr, json.op, json.assets.length, json.layers.length]).toEqual([
    20, 20, 12, 2, 2, 2,
  ]);
  expect(json.assets[1].p).toMatch(/^data:image\/jpeg;base64,/);
  expect(json.layers[1]).toMatchObject({refId: 'fr_1', ip: 1, op: 2});
  await expect(h.page.locator('#l a')).toContainText('2 frames');
  await h.run('l', (el) => el.clear());
  await expect(h.page.locator('#l a')).toHaveCount(0);
  await expect(h.page.locator('#l .mm-info')).toHaveText('...');
});
