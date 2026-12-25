import {test, expect} from './harness.ts';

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
