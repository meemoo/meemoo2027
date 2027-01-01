import {test, expect} from './harness.ts';

const attribute = (h: any, id: string, name: string) => h.page.locator('#' + id).getAttribute(name);

test('checkbox sends on, off and toggle, and saves a click [ui-checkbox]', async ({h}) => {
  await h.mount('<mm-ui-checkbox id="c" value="true"></mm-ui-checkbox>');
  await h.run('c', (el) => {
    el.off();
    el.toggle();
    el.on();
    el.send();
  });
  expect(await h.sent('c.checked')).toEqual([true, false, true, true, true]);
  expect(await h.sent('c.off')).toEqual([true]);
  await h.page.locator('#c input').click();
  expect((await h.sent('c.checked')).at(-1)).toBe(false);
  expect(await attribute(h, 'c', 'value')).toBe('false');
});

test('number, text and textarea send on submit and save [ui-number] [ui-text] [ui-textarea]', async ({h}) => {
  await h.mount(`
    <mm-ui-number id="n" value="3" label="size"></mm-ui-number>
    <mm-ui-text id="t" label="name"></mm-ui-text>
    <mm-ui-textarea id="a" value="one"></mm-ui-textarea>`);
  expect(await h.sent('n.number')).toEqual([3]);
  await expect(h.page.locator('#n span')).toHaveText('size');
  await h.page.locator('#n input').fill('2.5');
  await h.page.locator('#n button').click();
  await h.page.locator('#n input').fill('');
  await h.page.locator('#n button').click();
  expect(await h.sent('n.number')).toEqual([3, 2.5]);
  expect(await attribute(h, 'n', 'value')).toBe('2.5');

  await h.page.locator('#t input').fill('hello');
  await h.page.locator('#t input').press('Enter');
  expect(await h.sent('t.string')).toEqual(['hello']);
  expect(await attribute(h, 't', 'value')).toBe('hello');

  await h.page.locator('#a textarea').fill('two\nlines');
  await h.page.locator('#a button').click();
  await h.run('a', (el) => el.send());
  expect(await h.sent('a.string')).toEqual(['one', 'two\nlines', 'two\nlines']);
  expect(await attribute(h, 'a', 'value')).toBe('two\nlines');
});

test('vslider is vertical, sends and saves [ui-vslider]', async ({h}) => {
  await h.mount('<mm-ui-vslider id="s" value="40" max="100" style="height:200px"></mm-ui-vslider>');
  const box = (await h.page.locator('#s input').boundingBox())!;
  expect(box.height).toBeGreaterThan(box.width * 3);
  await h.page.mouse.click(box.x + box.width / 2, box.y + 2);
  const sent = await h.sent('s.value');
  expect(sent[0]).toBe(40);
  expect(sent.at(-1)).toBeGreaterThan(95);
  expect(Number(await attribute(h, 's', 'value'))).toBe(sent.at(-1));
});

test('xy pad and mouse send fractions [ui-xy] [ui-mouse]', async ({h}) => {
  await h.mount(`
    <mm-ui-xy id="p" style="width:200px;height:200px"></mm-ui-xy>
    <mm-ui-mouse id="m"></mm-ui-mouse>`);
  const box = (await h.page.locator('#p .mm-pad').boundingBox())!;
  await h.page.mouse.move(box.x + box.width / 4, box.y + box.height / 2);
  await h.page.mouse.down();
  expect((await h.sent('p.x')).at(-1)).toBeCloseTo(0.25, 1);
  expect((await h.sent('p.y')).at(-1)).toBeCloseTo(0.5, 1);
  await h.page.mouse.move(box.x + 1000, box.y - 100);
  await h.page.mouse.up();
  expect((await h.sent('p.x')).at(-1)).toBe(1);
  expect((await h.sent('p.y')).at(-1)).toBe(0);

  await h.page.mouse.move(720, 450);
  expect((await h.sent('m.x')).at(-1)).toBeCloseTo(0.5, 2);
  expect((await h.sent('m.y')).at(-1)).toBeCloseTo(0.5, 2);
  const count = (await h.sent('m.x')).length;
  await h.run('m', (el) => el.remove());
  await h.page.mouse.move(100, 100);
  expect((await h.sent('m.x')).length).toBe(count);
});

test('xy pad goes on sending while it is held still, if it is to repeat [ui-xy]', async ({h}) => {
  await h.mount('<mm-ui-xy id="p" style="width:200px;height:200px"></mm-ui-xy>');
  const count = async () => (await h.sent('p.y')).length;
  const box = (await h.page.locator('#p .mm-pad').boundingBox())!;
  await h.page.mouse.move(box.x + 50, box.y + 50);
  await h.page.waitForTimeout(100);
  expect(await count()).toBe(0);
  await h.page.mouse.down();
  await h.page.waitForTimeout(100);
  expect(await count()).toBe(1);
  // Turned on or off while held, it follows
  await h.run('p', (el) => (el.repeat = true));
  await expect.poll(count).toBeGreaterThan(5);
  expect(new Set(await h.sent('p.x')).size).toBe(1);
  await h.run('p', (el) => (el.repeat = false));
  const still = await count();
  await h.page.waitForTimeout(100);
  expect(await count()).toBe(still);
  await h.run('p', (el) => (el.repeat = true));
  await expect.poll(count).toBeGreaterThan(still);
  await h.page.mouse.up();
  const after = await count();
  await h.page.waitForTimeout(100);
  expect(await count()).toBe(after);
  // Taken away while held, it doesn't start again by itself
  await h.page.mouse.down();
  await h.run('p', (el) => {
    const parent = el.parentElement;
    el.remove();
    parent.append(el);
  });
  const back = await count();
  await h.page.waitForTimeout(100);
  expect(await count()).toBe(back);
});

test('motion turns tilt into 0 to 1 [ui-motion]', async ({h}) => {
  await h.mount('<mm-ui-motion id="m"></mm-ui-motion>');
  await h.page.evaluate(() => {
    for (const init of [
      {gamma: 45, beta: -45},
      {gamma: null, beta: null},
    ]) {
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', init));
    }
  });
  expect(await h.sent('m.tiltLR')).toEqual([0.75]);
  expect(await h.sent('m.tiltFB')).toEqual([0.25]);
});

test('makeymakey sends keys and clicks while active [ui-makeymakey]', async ({h}) => {
  await h.mount('<mm-ui-makeymakey id="m"></mm-ui-makeymakey>');
  await h.page.keyboard.press('Space');
  await h.page.keyboard.press('ArrowLeft');
  await h.page.mouse.click(1000, 800);
  await h.page.locator('#m [data-output="up"]').click();
  expect(await h.sent('m.space')).toEqual([true]);
  expect(await h.sent('m.left')).toEqual([true]);
  expect(await h.sent('m.click')).toEqual([true]);
  expect(await h.sent('m.up')).toEqual([true]);
  await h.page.locator('#m input').uncheck();
  await h.page.keyboard.press('ArrowRight');
  expect(await h.sent('m.right')).toEqual([]);
});

test('leap reads hands from the local service [ui-leap]', async ({h}) => {
  await h.page.routeWebSocket('ws://127.0.0.1:6437/', (socket) => {
    const frame = {
      hands: [{palmPosition: [10, 200, -30]}],
      pointables: [{direction: [1, 0, 0]}],
    };
    const timer = setInterval(() => socket.send(JSON.stringify(frame)), 50);
    socket.onClose(() => clearInterval(timer));
  });
  await h.mount('<mm-ui-leap id="l"></mm-ui-leap>');
  await expect.poll(async () => (await h.sent('l.hand0y'))[0]).toBe(200);
  expect((await h.sent('l.hand0z'))[0]).toBe(-30);
  expect((await h.sent('l.pointer0xz'))[0]).toBe(-0.25);
  expect(await h.sent('l.hand1x')).toEqual([]);
  await h.run('l', (el) => el.remove());
});

test('facetracker waits for white balance, finds a face and follows it [ui-facetracker]', async ({h}) => {
  await h.mount('<mm-ui-facetracker id="f"></mm-ui-facetracker>');
  // A drawn face that the detector accepts
  const feed = (dx: number) =>
    h.run(
      'f',
      new Function(
        'el',
        `return (async () => {
        const c = document.createElement('canvas');
        c.width = 160; c.height = 120;
        const g = c.getContext('2d');
        const oval = (x, y, rx, ry, color) => {
          g.fillStyle = color; g.beginPath(); g.ellipse(x + ${dx}, y, rx, ry, 0, 0, 7); g.fill();
        };
        g.fillStyle = '#456'; g.fillRect(0, 0, 160, 120);
        g.filter = 'blur(1px)';
        oval(80, 60, 30, 40, '#d9a98a');
        oval(68, 49, 10, 3, '#5a3b2c'); oval(92, 49, 10, 3, '#5a3b2c');
        oval(68, 56, 6, 4, '#2a1a14'); oval(92, 56, 6, 4, '#2a1a14');
        oval(80, 66, 3, 10, '#e8bda0'); oval(80, 75, 7, 2, '#8a5a48');
        oval(80, 85, 12, 3, '#7a3030');
        for (let i = 0; i < 3; i++) {
          el.image = c;
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
        }
      })()`
      ) as any
    );
  await feed(0);
  await expect(h.page.locator('#f')).toHaveText('whitebalance');
  for (let i = 0; i < 6; i++) await feed(0);
  await expect(h.page.locator('#f')).toHaveText('found');
  const x = (await h.sent('f.x')).at(-1);
  expect(Math.abs(x - 80)).toBeLessThan(10);
  for (const dx of [4, 8, 12]) await feed(dx);
  expect((await h.sent('f.x')).at(-1) - x).toBeGreaterThan(6);
  expect((await h.sent('f.faceRect')).at(-1)).toHaveLength(4);
});

test('mic sends levels, and stops its stream when removed [audio-mic]', async ({h}) => {
  await h.page.addInitScript(() => {
    const tracks: MediaStreamTrack[] = ((window as any).tracks = []);
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await original(constraints);
      tracks.push(...stream.getTracks());
      return stream;
    };
  });
  await h.mount('<mm-audio-mic id="m"></mm-audio-mic>');
  const states = () =>
    h.page.evaluate(() => (window as any).tracks.map((t: MediaStreamTrack) => t.readyState));
  await h.page.locator('#m button', {hasText: 'start'}).click();
  await expect.poll(async () => (await h.sent('m.low')).some((level) => level > 0)).toBe(true);
  expect(Math.max(...(await h.sent('m.low')))).toBeLessThanOrEqual(1);
  expect(await h.run('m', (el) => el.retained('audio') instanceof GainNode)).toBe(true);
  await h.run('m', (el) => {
    (window as any).mic = el;
    el.remove();
  });
  expect(await states()).toEqual(['ended']);
  // Back again (undo): it listens again, until stopped
  await h.page.evaluate(() => document.getElementById('graph')!.append((window as any).mic));
  await expect.poll(states).toEqual(['ended', 'live']);
  await h.run('m', (el) => el.stop());
  expect(await states()).toEqual(['ended', 'ended']);
});

test('color, count and gate [util-color-hsla] [util-count] [util-gate]', async ({h}) => {
  await h.mount(`
    <mm-util-color-hsla id="c" hue="0.5" alpha="0.25"></mm-util-color-hsla>
    <mm-util-count id="n" from="10" increment="-2"></mm-util-count>
    <mm-util-gate id="g"></mm-util-gate>`);
  expect((await h.sent('c.color')).at(-1)).toBe('hsla(180.000, 100%, 50%, 0.25)');

  await h.run('n', (el) => {
    el.data = 'a';
    el.data = 'b';
    el.from = 0;
    el.data = 0;
  });
  expect(await h.sent('n.count')).toEqual([8, 6, -2]);

  await h.run('g', (el) => {
    el.data = 1;
    el.one();
    el.data = 0;
    el.data = 2;
    el.prev();
    el.open = true;
    el.data = 3;
  });
  expect(await h.sent('g.data')).toEqual([0, 2, 3]);
});

test('logic and math [util-logic] [util-math]', async ({h}) => {
  await h.mount(`
    <mm-util-logic id="l" number1="2" number2="2" logic="="></mm-util-logic>
    <mm-util-math id="m" x="3" y="4" equation="x*x + y"></mm-util-math>`);
  expect(await h.sent('l.boolean')).toEqual([true]);
  expect(await attribute(h, 'l', 'logic')).toBe('==');
  await h.run('l', (el) => {
    el.logic = '>';
    el.logic = 'nonsense';
    el.number1 = 5;
  });
  expect(await h.sent('l.boolean')).toEqual([true, false, true]);
  expect(await h.sent('l.true')).toEqual([true, true]);
  expect(await h.sent('l.false')).toEqual([true]);

  expect(await h.sent('m.equals')).toEqual([13]);
  await h.run('m', (el) => {
    el.y = 1;
    el.x = 2;
    el.evaluate();
  });
  expect(await h.sent('m.equals')).toEqual([13, 5, 5]);
  await h.run('m', (el) => (el.equation = 'x +'));
  await expect(h.page.locator('#m')).toContainText('error parsing equation');
  await h.run('m', (el) => (el.equation = 'x + z'));
  await h.frames();
  await expect(h.page.locator('#m')).toContainText('got variables?');
});

test('markov chains words of the seed [string-markov]', async ({h}) => {
  await h.mount('<mm-string-markov id="m" len="7" string="Ping. Pong."></mm-string-markov>');
  await h.page.locator('#m button').click();
  const [chain] = await h.sent('m.chain');
  expect([
    'Ping. Pong. Ping. Pong. Ping. Pong. Ping. ',
    'Pong. Ping. Pong. Ping. Pong. Ping. Pong. ',
  ]).toContain(chain);
  await h.run('m', (el) => {
    el.punctuation = false;
    el.len = 3;
    el.string = 'één\ntwee';
    el.generate();
  });
  expect((await h.sent('m.chain'))[1]).toMatch(/^(één |twee ){3}$/);
  // Too short to chain: nothing happens
  await h.run('m', (el) => {
    el.string = 'alone';
    el.generate();
  });
  expect(await h.sent('m.chain')).toHaveLength(2);
});

test('iframe hosts a legacy module: ports, values, images and state [iframe]', async ({h}) => {
  await h.page.route('https://modules.example/inverter.html', (route) =>
    route.fulfill({path: 'tests/elements/iframe-module.html', contentType: 'text/html'})
  );
  await h.mount(`
    <mm-ui-hslider id="s" value="0.75"></mm-ui-hslider>
    <mm-image-circle id="c" x="10" y="10" r="20" fill="#ff0000"></mm-image-circle>
    <mm-iframe id="f" state='{"remember":"old"}'></mm-iframe>
    <mm-wire id="w1" from="s" out="value" to="f" in="amount"></mm-wire>
    <mm-wire id="w2" from="c" out="image" to="f" in="image"></mm-wire>`);
  await h.run('f', (el) => {
    const got: any = ((window as any).out = {echo: [], image: [], info: null});
    el.addEventListener('echo', (e: any) => got.echo.push(e.detail));
    el.addEventListener('image', (e: any) =>
      got.image.push([...e.detail.getContext('2d').getImageData(10, 10, 1, 1).data])
    );
    el.addEventListener('mm-info', (e: any) => (got.info = e.detail.title));
    el.src = 'https://modules.example/inverter.html';
  });
  const out = () => h.page.evaluate(() => (window as any).out);
  const got = () =>
    h.page
      .frameLocator('#f iframe')
      .locator(':root')
      .evaluate(() => (window as any).got);

  // The red circle went in as pixels and came back inverted, as a canvas
  await expect.poll(async () => (await out()).image[0]).toEqual([0, 255, 255, 255]);
  expect((await out()).info).toBe('inverter');
  expect(await h.run('w1', (el) => el.status)).toBe('connected');
  expect((await got())[0]).toEqual(['setState', {amount: 0.5, remember: 'old'}]);
  expect(await got()).toContainEqual(['amount', 0.75]);
  expect(await h.run('f', (el) => [el.instanceInfo.author, el.inputs.amount.type])).toEqual([
    'test',
    'float',
  ]);

  // By hand it is saved; through a wire it is not; the module can save too
  await h.run('f', (el) => {
    el.receive('remember', 'new');
    el.receive('go');
  });
  await expect.poll(got).toContainEqual(['go', '!']);
  await expect
    .poll(async () => JSON.parse((await attribute(h, 'f', 'state'))!))
    .toEqual({remember: 'new', remembered: 'new'});

  // Messages from elsewhere are ignored
  await h.page.evaluate(() => window.postMessage({message: {output: 'echo', value: 'fake'}}, '*'));
  await h.frames(5);
  expect((await out()).echo).not.toContain('fake');
});
