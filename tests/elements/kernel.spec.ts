import {test, expect, type Harness} from './harness.ts';

test('attributes, defaults and equations reach a node [element-ports] [equation]', async ({h}) => {
  await h.mount('<mm-image-circle id="c" x="30" y="=10*2" fill="#ff0000"></mm-image-circle>');
  expect(await h.run('c', (el) => [el.x, el.y, el.r, el.canvas.width, el.canvas.height])).toEqual([
    30, 20, 50, 60, 40,
  ]);
  expect(await h.pixel('c', 30, 20)).toEqual([255, 0, 0, 255]);
});

test('a wire delivers, and a new wire gets the retained value [wire-runtime]', async ({h}) => {
  await h.mount(`
    <mm-ui-hslider id="s" value="40" max="100"></mm-ui-hslider>
    <mm-image-circle id="c" x="=x+20"></mm-image-circle>
    <mm-wire from="s" out="value" to="c" in="r"></mm-wire>
    <mm-wire from="s" out="value" to="c" in="x"></mm-wire>`);
  expect(await h.run('c', (el) => [el.r, el.x])).toEqual([40, 60]);
  await h.run('s', (el) => (el.value = 10));
  expect(await h.run('c', (el) => [el.r, el.x])).toEqual([10, 30]);
});

test('a loose wire is valid and waits for its other end [wire-loose]', async ({h}) => {
  await h.mount(`
    <mm-ui-button id="a"></mm-ui-button><mm-util-relay id="b"></mm-util-relay>
    <mm-wire id="w" from="a" out="bang"></mm-wire>`);
  expect(await h.run('w', (el) => el.status)).toBe('pending');
  await h.run('w', (el) => {
    el.to = 'b';
    el.in = 'data';
  });
  await h.frames();
  expect(await h.run('w', (el) => el.status)).toBe('connected');
  await h.run('a', (el) => el.bang());
  expect(await h.sent('b.data')).toEqual([true]);
});

test('a feedback loop does not freeze the page [wire-runtime]', async ({h}) => {
  await h.mount(`
    <mm-ui-hslider id="s" value="1"></mm-ui-hslider>
    <mm-util-relay id="a"></mm-util-relay><mm-util-relay id="b"></mm-util-relay>
    <mm-wire from="s" out="value" to="a" in="data"></mm-wire>
    <mm-wire from="a" out="data" to="b" in="data"></mm-wire>
    <mm-wire from="b" out="data" to="a" in="data"></mm-wire>`);
  await h.page.waitForTimeout(100);
  expect((await h.sent('b.data')).length).toBeGreaterThan(2);
});

test('plain HTML controls can be wired [wire-html]', async ({h}) => {
  await h.mount(`
    <input id="n" type="range" min="0" max="50" value="5" /><mm-image-circle id="c"></mm-image-circle>
    <mm-wire from="n" out="input" to="c" in="r"></mm-wire>`);
  await h.page.locator('#n').fill('20');
  expect(await h.run('c', (el) => el.r)).toBe(20);
});

test('keyboard shortcuts press a button, also after it leaves and returns [ui-button]', async ({h}) => {
  await h.mount('<mm-ui-button id="b" label="go" key="shift+g"></mm-ui-button>');
  await expect(h.page.locator('#b button')).toHaveText('go (shift+g)');
  await h.page.keyboard.press('Shift+G');
  await h.run('b', (el) => {
    const parent = el.parentNode;
    el.remove();
    parent.append(el);
  });
  await h.page.keyboard.press('Shift+G');
  await h.page.keyboard.press('g');
  expect(await h.sent('b.bang')).toEqual([true, true]);
});

/** Notes what arrives anywhere from now on, as "id.input value". */
const listen = (h: Harness) =>
  h.page.evaluate(() => {
    const heard: string[] = ((window as any).heard = []);
    const note = ({target, detail}: any) => heard.push(`${target.id}.${detail.name} ${detail.value}`);
    document.addEventListener('mm-receive', note, {capture: true});
  });
const heard = (h: Harness): Promise<string[]> =>
  h.page.evaluate(() => (window as any).heard.splice(0, Infinity));

test('wires from one output hear it in the order of the markup, each to its end [wire-order]', async ({
  h,
}) => {
  await h.mount(`
    <mm-util-relay id="s"></mm-util-relay><mm-util-relay id="a"></mm-util-relay>
    <mm-util-relay id="b"></mm-util-relay><mm-util-relay id="c"></mm-util-relay>
    <mm-wire id="one" from="s" out="data" to="a" in="data"></mm-wire>
    <mm-wire id="two" from="s" out="data" to="b" in="data"></mm-wire>
    <mm-wire id="deep" from="a" out="data" to="c" in="data"></mm-wire>`);
  await listen(h);
  const send = () => h.run('s', (el) => el.receive('data', 1));
  await send();
  // What the first sets off is done before the second hears it
  expect(await heard(h)).toEqual(['s.data 1', 'a.data 1', 'c.data 1', 'b.data 1']);

  // One that connects again keeps its place
  await h.run('one', (el) => el.setAttribute('disabled', ''));
  await h.frames();
  await h.run('one', (el) => el.removeAttribute('disabled'));
  await h.frames();
  await heard(h);
  await send();
  expect(await heard(h)).toEqual(['s.data 1', 'a.data 1', 'c.data 1', 'b.data 1']);

  // And one that is moved in the markup has another
  await h.run('one', (el) => el.parentNode.append(el));
  await h.frames();
  await heard(h);
  await send();
  expect(await heard(h)).toEqual(['s.data 1', 'b.data 1', 'a.data 1', 'c.data 1']);
});

test('at the start the last wire into an input has the last word, whatever loads last [wire-order]', async ({
  h,
}) => {
  await h.mount(`
    <mm-ui-hslider id="s" value="7"></mm-ui-hslider>
    <mm-image-circle id="c"></mm-image-circle>
    <mm-wire from="n" out="number" to="c" in="r"></mm-wire>
    <mm-wire from="s" out="value" to="c" in="r"></mm-wire>`);
  expect(await h.run('c', (el) => el.r)).toBe(7);
  // Its module is there only now
  await h.page.evaluate(async () => {
    const number = document.createElement('mm-ui-number');
    number.id = 'n';
    number.setAttribute('value', '3');
    document.getElementById('graph')!.append(number);
    await import(/* @vite-ignore */ '/elements/nodes/mm-ui-number.js' as string);
  });
  await h.frames();
  expect(await h.run('c', (el) => el.r)).toBe(7);
  await h.run('n', (el) => (el.value = 5));
  expect(await h.run('c', (el) => el.r)).toBe(5);
});

test('new layers lie in the order of the wires [wire-order] [image-layers]', async ({h}) => {
  await h.mount(`
    <mm-image-circle id="a"></mm-image-circle><mm-image-circle id="b"></mm-image-circle>
    <mm-image-circle id="c"></mm-image-circle><mm-image-layers id="l"></mm-image-layers>
    <mm-wire from="c" out="image" to="l" in="image"></mm-wire>
    <mm-wire from="a" out="image" to="l" in="image"></mm-wire>
    <mm-wire from="b" out="image" to="l" in="image"></mm-wire>`);
  expect(await h.run('l', (el) => el.items.map((item: any) => item.name))).toEqual(['c', 'a', 'b']);
  expect(await h.run('l', (el) => el.layers.map((item: any) => item.name))).toEqual(['c', 'a', 'b']);
});
