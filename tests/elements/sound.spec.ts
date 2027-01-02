import {test, expect, type Harness} from './harness.ts';

const wire = (from: string, out: string, to: string, into: string) =>
  `<mm-wire from="${from}" out="${out}" to="${to}" in="${into}"></mm-wire>`;

const status = (h: Harness, id = 'out') => h.page.locator(`#${id} .mm-info`);

/** The pitch of a clip at a time after its first beat, as a MIDI number, looked for around `near`. */
const pitch = (h: Harness, id: string, seconds: number, near: number) =>
  h.page.locator('#' + id).evaluate(
    (element: any, [at, midi]) => {
      const {samples, rate, lead} = element.clip;
      const from = Math.round((lead + at) * rate);
      const hz = 440 * 2 ** ((midi - 69) / 12);
      let [best, period] = [-Infinity, 0];
      for (let lag = Math.floor(rate / hz / 1.3); lag < (rate / hz) * 1.3; lag++) {
        let sum = 0;
        for (let i = 0; i < 3000; i++) sum += samples[0][from + i] * samples[0][from + i + lag];
        if (sum > best) [best, period] = [sum, lag];
      }
      return 69 + 12 * Math.log2(rate / period / 440);
    },
    [seconds, near]
  );

test('a patch plays, follows its inputs, and is rewired while it plays [audio-out] [audio-osc] [audio-filter] [audio-gain]', async ({
  h,
}) => {
  await h.mount(`
    <mm-audio-osc id="osc" frequency="440" level="0.5"></mm-audio-osc>
    <mm-audio-osc id="slow" frequency="3" level="1"></mm-audio-osc>
    <mm-audio-filter id="filter" frequency="2000"></mm-audio-filter>
    <mm-audio-gain id="mix"></mm-audio-gain>
    <mm-audio-out id="out"></mm-audio-out>
    ${wire('osc', 'audio', 'filter', 'audio')}
    ${wire('slow', 'audio', 'filter', 'sweep')}
    ${wire('filter', 'audio', 'mix', 'audio')}
    ${wire('mix', 'audio', 'out', 'audio')}`);
  expect(await h.sent('out.playing')).toEqual([]);
  await h.page.locator('#out button').click();
  await expect(status(h)).toHaveText('4 nodes');
  const level = async () => {
    const levels = await h.sent('out.level');
    return Math.max(...levels.slice(-5));
  };
  await expect.poll(level).toBeGreaterThan(0.3);

  await h.run('mix', (el) => (el.level = 0));
  await expect.poll(level).toBeLessThan(0.01);
  await h.run('mix', (el) => (el.level = 1));
  await expect.poll(level).toBeGreaterThan(0.3);

  // A wire less: the slow one is not heard by anyone now
  await h.page.evaluate(() => document.querySelector('mm-wire[from="slow"]')!.remove());
  await expect(status(h)).toHaveText('3 nodes');
  await h.page.evaluate(() => document.querySelector('mm-wire[from="osc"]')!.remove());
  await expect(status(h)).toHaveText('2 nodes');
  await expect.poll(level).toBeLessThan(0.01);

  await h.page.locator('#out button').click();
  expect(await h.sent('out.playing')).toEqual([true, false]);
  await expect.poll(() => h.run('osc', (el) => el.parts.size)).toBe(0);
});

test('echo and reverb ring on [audio-echo] [audio-reverb]', async ({h}) => {
  await h.mount(`
    <mm-audio-osc id="osc" level="0.5"></mm-audio-osc>
    <mm-audio-echo id="echo" time="0.2" feedback="0.6"></mm-audio-echo>
    <mm-audio-reverb id="room" seconds="1"></mm-audio-reverb>
    <mm-audio-gain id="back" level="0.2"></mm-audio-gain>
    <mm-audio-out id="out"></mm-audio-out>
    ${wire('osc', 'audio', 'echo', 'audio')}
    ${wire('echo', 'audio', 'room', 'audio')}
    ${wire('echo', 'audio', 'back', 'audio')}
    ${wire('back', 'audio', 'room', 'audio')}
    ${wire('room', 'audio', 'out', 'audio')}`);
  await h.run('out', (el) => el.play());
  await expect(status(h)).toHaveText('4 nodes');
  await h.page.waitForTimeout(500);
  await h.run('osc', (el) => (el.level = 0));
  await h.page.waitForTimeout(250);
  expect((await h.sent('out.level')).at(-1)).toBeGreaterThan(0.02);
  await expect.poll(async () => (await h.sent('out.level')).at(-1), {timeout: 8000}).toBeLessThan(0.01);
});

test('a melody is read from text, and its notes can be dragged [melody-notes]', async ({h}) => {
  await h.mount('<mm-melody-notes id="m" notes="C4 E:1/2 r:0.5 Bb3:2 oops" bpm="60"></mm-melody-notes>');
  expect(await h.sent('m.melody')).toEqual([
    {
      bpm: 60,
      phrases: [
        [
          {midi: 60, beats: 1},
          {midi: 64, beats: 0.5},
          {midi: null, beats: 0.5},
          {midi: 58, beats: 2},
        ],
      ],
    },
  ]);
  await expect(h.page.locator('#m .mm-info')).toHaveText('not a note: oops');
  const {x, y, row} = await h.run('m', (el) => {
    const box = el.boxes[1];
    const canvas = el.canvas.getBoundingClientRect();
    return {x: canvas.x + box.x + box.w / 2, y: canvas.y + box.y + box.h / 2, row: el.boxes.row};
  });
  await h.page.mouse.move(x, y);
  await h.page.mouse.down();
  await h.page.mouse.move(x, y - row * 3, {steps: 3});
  await h.page.mouse.up();
  expect(await h.run('m', (el) => el.getAttribute('notes'))).toBe('C4 G4:0.5 r:0.5 Bb3:2');
  await h.frames();
  expect((await h.sent('m.melody')).at(-1).phrases[0][1].midi).toBe(67);
});

test('harmony puts three voices under a melody [melody-harmony]', async ({h}) => {
  await h.mount(`
    <mm-melody-notes id="m" notes="C4 C G G A A G:2\nF F E E D D C:2"></mm-melody-notes>
    <mm-melody-harmony id="h"></mm-melody-harmony>
    ${wire('m', 'melody', 'h', 'melody')}`);
  await expect.poll(async () => (await h.sent('h.bass')).length).toBe(1);
  const [soprano, alto, tenor, bass] = await Promise.all(
    ['soprano', 'alto', 'tenor', 'bass'].map(async (voice) =>
      (await h.sent(`h.${voice}`))[0].phrases.flat().map(({midi}: {midi: number}) => midi)
    )
  );
  expect(soprano).toEqual([60, 60, 67, 67, 69, 69, 67, 65, 65, 64, 64, 62, 62, 60]);
  soprano.forEach((midi: number, i: number) => {
    expect(alto[i]).toBeLessThan(midi);
    expect(tenor[i]).toBeLessThan(alto[i]);
    expect(bass[i]).toBeLessThan(tenor[i]);
  });
  await expect(h.page.locator('#h .mm-info')).toHaveText('C: I IV I IV I V I');
  await h.run('h', (el) => (el.key = 'Am'));
  await expect(h.page.locator('#h .mm-info')).toContainText('Am:');
});

test('a synth plays a melody once, or in a loop [audio-synth] [audio-out]', async ({h}) => {
  await h.mount(`
    <mm-audio-synth id="s" melody="A4:0.5 E5:0.5"></mm-audio-synth>
    <mm-audio-out id="out" loop="false"></mm-audio-out>
    ${wire('s', 'audio', 'out', 'audio')}`);
  await expect.poll(() => h.run('s', (el) => el.clip?.seconds)).toBeCloseTo(0.6);
  expect(await pitch(h, 's', 0.05, 69)).toBeCloseTo(69, 0);
  expect(await pitch(h, 's', 0.35, 76)).toBeCloseTo(76, 0);
  await h.run('out', (el) => el.play());
  await expect.poll(async () => (await h.sent('out.ended')).length).toBe(1);
  expect(Math.max(...(await h.sent('out.position')))).toBeCloseTo(1, 1);
  expect(Math.max(...(await h.sent('out.level')))).toBeGreaterThan(0.1);

  // In a loop, a new melody comes in where the old one is
  await h.run('out', (el) => {
    el.loop = true;
    el.play();
  });
  await h.page.waitForTimeout(1500);
  expect((await h.sent('out.ended')).length).toBe(1);
  await h.run('s', (el) => (el.melody = 'A4 E5 A4 E5'));
  await expect(status(h)).toHaveText('1 node, 2.4 s');
  expect((await h.sent('out.playing')).at(-1)).toBe(true);
});

test('four heads sing in harmony, in tune and with their mouths [chimera-singer]', async ({h}) => {
  test.setTimeout(120000);
  const voices = ['soprano', 'alto', 'tenor', 'bass'];
  await h.mount(`
    <mm-melody-notes id="m" notes="C5 A4 B4 C5:2" bpm="120"></mm-melody-notes>
    <mm-melody-harmony id="h" key="C"></mm-melody-harmony>
    <mm-audio-out id="out"></mm-audio-out>
    ${wire('m', 'melody', 'h', 'melody')}
    ${voices
      .map(
        (voice) => `
        <chimera-singer id="${voice}" voice="${voice}" lyrics="sing a happy" width="120" height="140"></chimera-singer>
        ${wire('h', voice, voice, 'melody')} ${wire(voice, 'audio', 'out', 'audio')}`
      )
      .join('')}`);
  await h.run('out', (el) => el.play());
  await expect(status(h)).toHaveText('4 nodes, 2.5 s', {timeout: 40000});
  for (const voice of voices) {
    const [melody] = await h.sent(`h.${voice}`);
    const {midi} = melody.phrases[0].at(-1);
    expect(Math.abs((await pitch(h, `${voice} #voice`, 1.9, midi)) - midi)).toBeLessThan(0.5);
  }
  await h.run('bass', (el) => (el.pan = -1));
  await expect
    .poll(() => h.run('bass #voice', (el) => [...el.parts][0].output.pan.value), {timeout: 20000})
    .toBeLessThan(-0.9);
  const words = ['sing', 'a', 'hap', 'py'];
  expect(await h.run('bass #voice', (el) => el.clip.words.map((word: {text: string}) => word.text))).toEqual(
    words
  );
  // Sent as they are drawn: a slow machine skips some
  await expect.poll(async () => new Set(await h.sent('bass.word')).size, {timeout: 20000}).toBeGreaterThan(1);
  expect(words).toEqual(expect.arrayContaining(await h.sent('bass.word')));
  await h.page.waitForTimeout(1500);
  const mouth = await h.sent('alto.mouth');
  expect(Math.max(...mouth) - Math.min(...mouth)).toBeGreaterThan(0.2);
  const bright = await h.run(
    'tenor',
    (el) =>
      el.canvas
        .getContext('2d')
        .getImageData(0, 0, 120, 140)
        .data.filter((value: number) => value > 100).length
  );
  expect(bright).toBeGreaterThan(120 * 140 + 500); // more than alpha alone
});

test('a head without a melody waits, and one taken out lets its worker go [chimera-singer]', async ({h}) => {
  await h.mount('<chimera-singer id="a" lyrics="la"></chimera-singer>');
  await expect(h.page.locator('#a .mm-info')).toHaveText('needs a melody');
  await h.run('a', (el) => (el.melody = 'C4 D4'));
  await expect.poll(() => h.run('a #voice', (el) => Boolean(el.clip)), {timeout: 20000}).toBe(true);
  expect(
    await h.run('a #voice', (el) => {
      el.closest('chimera-singer').remove();
      return el.throat.worker;
    })
  ).toBe(null);
});

test('a head is drawn with or without its wireframe, and from the side in 2D [chimera-singer]', async ({
  h,
}) => {
  await h.mount('<chimera-singer id="a" color="#00ff00" turn="0" width="200" height="220"></chimera-singer>');
  await expect.poll(() => h.run('a #head', (el) => Boolean(el.drawnAt)), {timeout: 20000}).toBe(true);
  // How much is lit in the color of the lines, in a part of the picture: [left, top, width, height]
  const green = (...part: number[]) =>
    h.page.locator('#a').evaluate((el: any, [x, y, width, height]) => {
      const {data} = el.canvas.getContext('2d').getImageData(x, y, width, height);
      let lit = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 1] > 60 && data[i + 1] > 2 * data[i]) lit++;
      return lit;
    }, part);
  const all = [0, 0, 200, 220];

  await expect.poll(() => green(...all)).toBeGreaterThan(2000);
  expect(await green(0, 170, 40, 50)).toBe(0); // no shoulders
  const thin = await green(...all);
  await h.run('a', (el) => (el.wireframe = 4));
  await expect.poll(() => green(...all)).toBeGreaterThan(thin * 1.2);
  await h.run('a', (el) => (el.wireframe = 0));
  await expect.poll(() => green(...all)).toBeLessThan(thin / 2);

  // The nose is on the side it is turned to
  const [left, right] = [
    [0, 60, 45, 50],
    [155, 60, 45, 50],
  ];
  await h.run('a', (el) => Object.assign(el, {view: '2d', turn: 90}));
  await expect.poll(() => green(...all)).toBeGreaterThan(500);
  const before = [await green(...left), await green(...right)];
  await h.run('a', (el) => (el.turn = -90));
  await expect.poll(() => green(...left)).not.toBe(before[0]);
  expect(Math.abs((await green(...left)) - before[1])).toBeLessThan(40);
});
