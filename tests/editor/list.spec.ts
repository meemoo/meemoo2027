// The list: the same document, one node below the other.
import type {CDPSession, Page} from '@playwright/test';
import {app, codeText, expect, node, pair, test, wire, writeCode, type Editor} from './editor.ts';

const three = app(
  node('mm-ui-hslider', 'a', 0, 0, 'value="40"', 220, 50),
  node('mm-image-circle', 'b', 500, 0),
  node('mm-util-relay', 'c', 900, 300, '', 100, 30),
  wire('a', 'value', 'b', 'r')
);

/** With all ports, so that nothing grows any more. */
async function loadThree(editor: Editor) {
  await editor.load(three);
  await expect(editor.page.locator('.port[data-port=max], .port[data-port=stroke]')).toHaveCount(2);
}

/** Nodes and collapsed groups from top to bottom, as they show. */
const order = (editor: Editor): Promise<string[]> =>
  editor.page.locator('.node:visible').evaluateAll((nodes: HTMLElement[]) =>
    nodes
      .map((n) => ({id: (n.dataset.node ?? n.dataset.group)!, top: n.getBoundingClientRect().top}))
      .sort((a, b) => a.top - b.top)
      .map(({id}) => id)
  );
const grip = (editor: Editor, name: string) =>
  editor.page.getByRole('button', {name: `move ${name}`, exact: true});
const scrolled = (page: Page) => page.locator('.canvas').evaluate((canvas) => canvas.scrollTop);
const source = async (editor: Editor) => {
  await editor.openPanel('source');
  const text = await codeText(editor.page);
  await editor.closePanel();
  return text;
};

test('changing to the list and back changes nothing in the document [list]', async ({editor}) => {
  const {page} = editor;
  await loadThree(editor);
  const places = await Promise.all(['a', 'b', 'c'].map((id) => editor.place(id)));
  const before = await source(editor);
  await page.getByRole('button', {name: 'show as list'}).click();
  await expect.poll(() => order(editor)).toEqual(['a', 'b', 'c']);
  const [a, b] = [(await editor.box('a').boundingBox())!, (await editor.box('b').boundingBox())!];
  expect(b.x).toBe(a.x);
  expect(b.width).toBe(a.width);
  expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
  await expect(page.locator('#b')).toHaveJSProperty('values.r', 40);
  await page.reload();
  await expect(page.getByRole('button', {name: 'show as canvas'})).toBeVisible();
  await loadThree(editor);
  await page.keyboard.press('v');
  await expect(page.getByRole('button', {name: 'show as list'})).toBeVisible();
  await page.keyboard.press('f');
  expect(await Promise.all(['a', 'b', 'c'].map((id) => editor.place(id)))).toEqual(places);
  expect(await source(editor)).toBe(before);
});

test('nodes keep running through a change of view and a new order [list] [list-reorder]', async ({
  editor,
}) => {
  const {page} = editor;
  await loadThree(editor);
  await page.evaluate(() => {
    const state = ((window as any).state = {removed: 0});
    new MutationObserver((records) => {
      for (const {removedNodes} of records)
        for (const gone of removedNodes)
          if (gone instanceof HTMLElement && gone.matches('.node, .node-host, .node-host > *'))
            state.removed++;
    }).observe(document.querySelector('mm-graph')!, {childList: true, subtree: true});
  });
  await page.keyboard.press('v');
  const to = await editor.center(grip(editor, 'a'));
  await editor.drag(grip(editor, 'b'), {x: to.x, y: to.y - 10});
  await expect.poll(() => order(editor)).toEqual(['b', 'a', 'c']);
  await page.keyboard.press('v');
  expect(await page.evaluate(() => (window as any).state.removed)).toBe(0);
});

test('dragging reorders the list and the markup, not the canvas [list-reorder] [export-html]', async ({
  editor,
}) => {
  const {page} = editor;
  await loadThree(editor);
  const places = await Promise.all(['a', 'b', 'c'].map((id) => editor.place(id)));
  await page.keyboard.press('v');
  const first = await editor.center(grip(editor, 'a'));
  await editor.drag(grip(editor, 'c'), {x: first.x, y: first.y - 10});
  await expect.poll(() => order(editor)).toEqual(['c', 'a', 'b']);
  const text = await source(editor);
  expect([...text.matchAll(/ id="(\w)"/g)].map(([, id]) => id)).toEqual(['c', 'a', 'b']);
  expect(text).toContain('data-at="900,300" data-size="100,30"');
  expect(text).not.toContain('style');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => order(editor)).toEqual(['a', 'b', 'c']);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(() => order(editor)).toEqual(['c', 'a', 'b']);
  await page.keyboard.press('v');
  await page.keyboard.press('f');
  expect(await Promise.all(['a', 'b', 'c'].map((id) => editor.place(id)))).toEqual(places);
});

test('the order of the markup is the order of the list [list-reorder] [source]', async ({editor}) => {
  const {page} = editor;
  await loadThree(editor);
  await page.keyboard.press('v');
  await editor.openPanel('source');
  await writeCode(page, (text) => {
    const line = text.match(/.*id="c".*\n/)![0];
    return text.replace(line, '').replace(/(<mm-graph.*\n)/, `$1${line}`);
  });
  await page.getByRole('button', {name: 'apply changes'}).click();
  await expect.poll(() => order(editor)).toEqual(['c', 'a', 'b']);
});

test('arrow keys reorder; Escape gives up a drag [list-reorder]', async ({editor}) => {
  const {page} = editor;
  await loadThree(editor);
  await page.keyboard.press('v');
  await grip(editor, 'a').focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => order(editor)).toEqual(['b', 'a', 'c']);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => order(editor)).toEqual(['b', 'c', 'a']);
  // Two at once keep their order, also at the end
  await editor.select('c');
  await editor.select('a', {modifiers: ['Shift']});
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => order(editor)).toEqual(['b', 'c', 'a']);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => order(editor)).toEqual(['c', 'a', 'b']);
  const at = await editor.center(grip(editor, 'c'));
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y + 700, {steps: 5});
  await expect.poll(() => order(editor)).not.toEqual(['c', 'a', 'b']);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect.poll(() => order(editor)).toEqual(['c', 'a', 'b']);
});

test('groups move as one, and keep their place when dissolved [list-reorder] [group-make]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(
    app(
      node('mm-util-relay', 'a', 0, 0),
      `<mm-group id="g" label="pair">${node('mm-util-relay', 'b', 300, 0)}${node('mm-util-relay', 'c', 600, 0)}</mm-group>`,
      node('mm-util-relay', 'd', 900, 0)
    )
  );
  await page.keyboard.press('v');
  await expect.poll(() => order(editor)).toEqual(['a', 'b', 'c', 'd']);
  await grip(editor, 'pair').focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => order(editor)).toEqual(['b', 'c', 'a', 'd']);
  await grip(editor, 'c').focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => order(editor)).toEqual(['c', 'b', 'a', 'd']);
  await page.getByRole('button', {name: 'collapse pair'}).click();
  await expect.poll(() => order(editor)).toEqual(['g', 'a', 'd']);
  await grip(editor, 'pair').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ControlOrMeta+Shift+g');
  await expect.poll(() => order(editor)).toEqual(['a', 'c', 'b', 'd']);
});

test('tidy follows the wires, in one step [list-tidy]', async ({editor}) => {
  const {page} = editor;
  await editor.load(
    app(
      node('mm-util-relay', 'end', 0, 0),
      node('mm-util-relay', 'middle', 0, 200),
      node('mm-util-relay', 'other', 0, 400),
      node('mm-util-relay', 'start', 0, 600),
      wire('start', 'data', 'middle', 'data'),
      wire('middle', 'data', 'end', 'data')
    )
  );
  await page.keyboard.press('v');
  await page.getByRole('button', {name: 'tidy', exact: true}).click();
  await expect.poll(() => order(editor)).toEqual(['other', 'start', 'middle', 'end']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => order(editor)).toEqual(['end', 'middle', 'other', 'start']);
});

test('nodes are added where they belong, clear of others on the canvas [list-add]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(...pair));
  await page.keyboard.press('v');
  await page.getByRole('button', {name: 'add a node'}).click();
  await page.getByRole('textbox', {name: 'add a node'}).fill('relay');
  await page.keyboard.press('Enter');
  await expect.poll(() => order(editor)).toEqual(['hslider', 'circle', 'relay']);
  // From the library: after the selected one
  await editor.select('hslider');
  const library = await editor.openPanel('library');
  await library.getByRole('button', {name: 'paint', exact: true}).click();
  await expect.poll(() => order(editor)).toEqual(['hslider', 'paint', 'circle', 'relay']);
  await editor.closePanel();
  // A loose end asks for a node, which goes next to it
  await editor.hole('hslider', 'out', 'value').scrollIntoViewIfNeeded();
  await editor.dragWire(['hslider', 'out', 'value'], {x: 1300, y: 700});
  await page.locator('.loose .plug').click();
  await page.getByRole('textbox', {name: 'add a node'}).fill('smooth');
  await page.keyboard.press('Enter');
  await expect.poll(() => order(editor)).toEqual(['hslider', 'smooth', 'paint', 'circle', 'relay']);
  expect((await editor.links())[0]).toMatch(/^hslider\.value>smooth\./);
  await page.keyboard.press('v');
  const frames = await editor
    .nodes()
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
  for (const [i, a] of frames.entries())
    for (const b of frames.slice(i + 1))
      expect(a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).toBe(false);
});

test('wires are made by dragging, and by choosing a port [list-wires] [port-popover]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(...pair, node('mm-util-relay', 'relay', 900, 0)));
  await page.keyboard.press('v');
  await editor.dragWire(['hslider', 'out', 'value'], ['circle', 'in', 'x']);
  expect(await editor.links()).toEqual(['hslider.value>circle.x']);
  await expect.poll(async () => Math.max(...(await editor.wireGaps()))).toBeLessThan(5);
  await editor.port('hslider', 'out', 'value').locator('.label').click();
  const connect = page.getByRole('combobox', {name: 'connect'});
  await connect.selectOption({label: 'relay.data'});
  expect(await editor.links()).toEqual(['hslider.value>circle.x', 'hslider.value>relay.data']);
  await page.getByRole('button', {name: 'disconnect circle.x'}).click();
  expect(await editor.links()).toEqual(['hslider.value>relay.data']);
});

test('the height of a node is shared with the canvas, its width is not [list]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(node('mm-image-circle', 'circle', 0, 0)));
  const before = await editor.place('circle');
  await page.keyboard.press('v');
  const corner = await editor.center(editor.box('circle').locator('.resize'));
  await editor.drag(corner, {x: corner.x - 100, y: corner.y + 50});
  await page.keyboard.press('v');
  expect(await editor.place('circle')).toEqual({...before, h: before.h + 50});
});

test('a saved page is a canvas where there is room, and a list on a phone [export-html] [list]', async ({
  editor,
  context,
}) => {
  await editor.load(
    app(node('mm-image-circle', 'circle', 500, 0), node('mm-ui-hslider', 'slider', 0, 40, '', 220, 50))
  );
  const {data} = await editor.download(() =>
    editor.openPanel('source').then((panel) => panel.getByRole('button', {name: 'save as HTML'}).click())
  );
  expect(data.toString()).not.toMatch(/<mm-[^>]* style=/);
  const page = await context.newPage();
  editor.watch(page);
  await page.setContent(data.toString());
  const places = () =>
    page
      .locator('#circle, #slider')
      .evaluateAll((nodes) =>
        nodes.map((n) => n.getBoundingClientRect()).map(({x, y, width, height}) => [x, y, width, height])
      );
  await expect.poll(places).toEqual([
    [500, 0, 200, 120],
    [0, 40, 220, 50],
  ]);
  await page.setViewportSize({width: 390, height: 800});
  await expect.poll(places).toEqual([
    [12, 12, 366, 120],
    [12, 144, 366, 50],
  ]);
});

test('apps with places in a style still open, and are saved without [export-reopen]', async ({editor}) => {
  await editor.load(
    '<mm-graph><mm-util-relay id="r" style="left:-30px;top:0px;width:120px;height:30px"></mm-util-relay></mm-graph>'
  );
  expect(await source(editor)).toContain('<mm-util-relay id="r" data-at="-30,0" data-size="120,30">');
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});

  const touch =
    (cdp: CDPSession) =>
    async (points: {x: number; y: number}[], hold = 0) => {
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: {x: number; y: number}[]) =>
        cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
      await send('touchStart', [points[0]]);
      for (const [i, to] of points.slice(1).entries()) {
        const from = points[i];
        for (let step = 1; step <= 8; step++)
          await send('touchMove', [
            {x: from.x + ((to.x - from.x) * step) / 8, y: from.y + ((to.y - from.y) * step) / 8},
          ]);
      }
      if (hold) await new Promise((resolve) => setTimeout(resolve, hold));
      await send('touchEnd', []);
    };

  test('opens as a list that a finger scrolls, and the grip reorders [list] [list-reorder] [mobile]', async ({
    editor,
    context,
  }) => {
    const {page} = editor;
    await loadThree(editor);
    const finger = touch(await context.newCDPSession(page));
    await expect.poll(() => order(editor)).toEqual(['a', 'b', 'c']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    const before = await source(editor);
    // From a title, a label, a value, a picture and beside the nodes: always scrolling
    for (const target of [
      editor.title('b'),
      editor.port('b', 'in', 'x').locator('.label'),
      editor.value('b', 'y'),
      editor.box('b').locator('canvas.mm-canvas'),
      null,
    ]) {
      await page.locator('.canvas').evaluate((canvas) => canvas.scrollTo({top: 100}));
      const from = target ? await editor.center(target) : {x: 4, y: 500};
      await finger([from, {x: from.x, y: from.y - 80}], 100);
      await expect.poll(() => scrolled(page)).toBeGreaterThan(130);
      // Until it lies still
      await page.waitForTimeout(200);
    }
    expect(await source(editor)).toBe(before);
    await expect(page.locator('.image-ghost')).toHaveCount(0);

    await page.locator('.canvas').evaluate((canvas) => canvas.scrollTo({top: 0}));
    const from = await editor.center(grip(editor, 'a'));
    // Held at the lower edge, the list comes along
    await finger([from, {x: from.x, y: 830}], 1500);
    await expect.poll(() => order(editor)).toEqual(['b', 'c', 'a']);
    expect(await scrolled(page)).toBeGreaterThan(0);
  });

  test('every tab and the close button are in reach [mobile]', async ({editor}) => {
    const {page} = editor;
    for (const theme of ['meemoo-2012', 'mac-classic', 'windows-me', 'blender']) {
      await page.addInitScript((id) => localStorage.setItem('meemoo.theme', id), theme);
      await editor.open();
      await page.reload();
      await editor.openPanel('app');
      await expect(page.getByRole('button', {name: 'close menu'})).toBeInViewport({ratio: 1});
      await expect(page.getByRole('button', {name: 'show as canvas'})).toBeInViewport({ratio: 0.95});
    }
  });
});
