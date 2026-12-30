import type {Locator} from '@playwright/test';
import {app, expect, node, test, wire, type Editor} from './editor.ts';
import {emptyDoc, type Doc, type WireDoc} from '../../src/model/doc.ts';
import {diff} from '../../src/model/patch.ts';
import {inOrder, placeWire} from '../../src/model/wires.ts';

const slider = (id: string, y: number, value: number) =>
  node('mm-ui-hslider', id, 0, y, `value="${value}"`, 220, 30);
/** Three sliders into one input, and one of them into three. */
const busy = app(
  slider('a', 0, 10),
  slider('b', 160, 20),
  slider('c', 320, 30),
  node('mm-image-circle', 'dot', 500, 0, '', 200, 120),
  wire('a', 'value', 'dot', 'r'),
  wire('b', 'value', 'dot', 'r'),
  wire('c', 'value', 'dot', 'r'),
  wire('a', 'value', 'dot', 'x'),
  wire('a', 'value', 'dot', 'y')
);
/** The saved page. */
const saved = async (editor: Editor) => {
  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  return data.toString();
};

test('a wire moves no further than it must, and has a place at both its ends [wire-order]', () => {
  const link = (id: string, order: number, from: string, to: string): WireDoc => ({
    id,
    order,
    from: {node: from, port: 'out'},
    to: {node: to, port: 'in'},
    color: '#000',
  });
  const doc = {
    ...emptyDoc(),
    wires: [link('a', 0, 'p', 'x'), link('b', 1, 'q', 'x'), link('c', 2, 'q', 'y'), link('d', 3, 'r', 'x')],
  };
  const ids = (next: Doc) => inOrder(next.wires).map((wire) => wire.id);
  expect(ids(placeWire(doc, 'd', 'in', 'a'))).toEqual(['d', 'a', 'b', 'c']);
  // Behind b, which leaves c where it was
  const next = placeWire(doc, 'a', 'in', 'b');
  expect(ids(next)).toEqual(['b', 'a', 'c', 'd']);
  // Only that wire has changed, so that two people can do this at once
  expect(diff(doc, next).map(({id, field}) => `${id}.${field}`)).toEqual(['a.order']);
  expect(placeWire(doc, 'c', 'in', 'd')).toBe(doc);
  // Without numbers to go between, all get one
  const same = {...doc, wires: doc.wires.map((wire) => ({...wire, order: 5}))};
  expect(ids(placeWire(same, 'd', 'in', 'a'))).toEqual(['d', 'a', 'b', 'c']);
});

test('removing something and undoing it leaves the order of the wires [wire-order] [undo]', async ({
  editor,
}) => {
  await editor.load(busy);
  const before = ['a.value>dot.r', 'b.value>dot.r', 'c.value>dot.r', 'a.value>dot.x', 'a.value>dot.y'];
  expect(await editor.links()).toEqual(before);
  await editor.select('b');
  await editor.page.keyboard.press('Delete');
  await expect.poll(() => editor.links()).toEqual(before.filter((link) => !link.startsWith('b')));
  await editor.page.keyboard.press('Control+z');
  await expect.poll(() => editor.links()).toEqual(before);
});

test('a wire plugged in where others are goes behind them, also once saved [wire-order] [wire-connect]', async ({
  editor,
}) => {
  await editor.load(
    app(
      slider('a', 0, 10),
      slider('b', 160, 20),
      slider('c', 320, 30),
      node('mm-image-circle', 'dot', 500, 0, '', 200, 120),
      wire('c', 'value', 'dot', 'x'),
      wire('a', 'value', 'dot', 'r'),
      wire('b', 'value', 'dot', 'r')
    )
  );
  await expect(editor.value('dot', 'r')).toHaveValue('20');
  await editor.drag(editor.port('dot', 'in', 'x').locator('.plug'), editor.hole('dot', 'in', 'r'));
  const after = ['a.value>dot.r', 'b.value>dot.r', 'c.value>dot.r'];
  await expect.poll(() => editor.links()).toEqual(after);
  await expect(editor.value('dot', 'r')).toHaveValue('30');
  await editor.load(await saved(editor));
  expect(await editor.links()).toEqual(after);
  await expect(editor.value('dot', 'r')).toHaveValue('30');
});

/** Where wires start or end at a port, from the top: the node at their other end. */
const plugs = (editor: Editor, id: string, side: 'in' | 'out', port: string) =>
  editor
    .port(id, side, port)
    .locator('.hole')
    .evaluateAll((holes) => holes.map((hole) => hole.getAttribute('aria-label')!.split(': ')[1]));

test('a port has a place for each wire, and a plug is dragged past the others [wire-order]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(busy);
  const input = editor.port('dot', 'in', 'r');
  expect(await plugs(editor, 'dot', 'in', 'r')).toEqual(['a.value', 'b.value', 'c.value']);
  expect(await plugs(editor, 'a', 'out', 'value')).toEqual(['dot.r', 'dot.x', 'dot.y']);
  // Only a port with several is taller
  const height = async (port: string) => (await editor.port('dot', 'in', port).boundingBox())!.height;
  expect(await height('r')).toBeCloseTo(3 * (await height('x')), 0);
  // Every wire ends at a place of its own
  expect(Math.max(...(await editor.wireGaps()))).toBeLessThan(3);
  const ends = await editor.wires().evaluateAll((wires) =>
    wires.map((wire) => {
      const path = wire.querySelector<SVGPathElement>('path.wire')!;
      return path.getPointAtLength(path.getTotalLength()).y;
    })
  );
  expect(new Set(ends).size).toBe(5);

  await editor.drag(input.locator('.plug').nth(2), input.locator('.plug').nth(0));
  await expect.poll(() => plugs(editor, 'dot', 'in', 'r')).toEqual(['c.value', 'a.value', 'b.value']);
  expect((await editor.links())[0]).toBe('c.value>dot.r');
  // One step to take back
  await page.keyboard.press('Control+z');
  await expect.poll(() => plugs(editor, 'dot', 'in', 'r')).toEqual(['a.value', 'b.value', 'c.value']);
  await page.keyboard.press('Control+Shift+z');

  // At an output as well, and what hears first follows
  const output = editor.port('a', 'out', 'value');
  await editor.drag(output.locator('.plug').nth(0), output.locator('.plug').nth(2));
  await expect.poll(() => plugs(editor, 'a', 'out', 'value')).toEqual(['dot.x', 'dot.y', 'dot.r']);
  // Saved and opened again it is the same
  await editor.load(await saved(editor));
  expect(await plugs(editor, 'a', 'out', 'value')).toEqual(['dot.x', 'dot.y', 'dot.r']);
});

test('away from its port a plug comes out as ever; Escape leaves all as it was [wire-order] [wire-unplug]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(busy);
  const input = editor.port('dot', 'in', 'r');
  const before = await editor.links();
  const from = await editor.center(input.locator('.plug').nth(0));
  const to = await editor.center(input.locator('.plug').nth(2));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, {steps: 5});
  await expect.poll(() => plugs(editor, 'dot', 'in', 'r')).toEqual(['b.value', 'c.value', 'a.value']);
  // Pulled away the order is that of before
  await page.mouse.move(to.x - 120, to.y + 200, {steps: 5});
  expect(await editor.links()).toEqual(before);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await editor.links()).toEqual(before);
  // The one that is pulled is the one that leaves
  await editor.drag(input.locator('.plug').nth(1), {x: 700, y: 750});
  await expect.poll(() => plugs(editor, 'dot', 'in', 'r')).toEqual(['a.value', 'c.value']);
  expect(await editor.links()).toContain('b.value>-');
});

test('arrow keys move a wire, and the list has room for each [wire-order] [list-wires]', async ({editor}) => {
  const {page} = editor;
  await editor.load(busy);
  await page.getByRole('button', {name: 'show as list'}).click();
  const input = editor.port('dot', 'in', 'r');
  await page.getByRole('button', {name: 'input r, wire 1 of 3: a.value'}).focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => plugs(editor, 'dot', 'in', 'r')).toEqual(['b.value', 'a.value', 'c.value']);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => plugs(editor, 'dot', 'in', 'r')).toEqual(['b.value', 'c.value', 'a.value']);
  await expect(input.locator('.hole').nth(2)).toBeFocused();
  // As tall as a finger, and dragged by it too
  expect((await input.boundingBox())!.height).toBeCloseTo(90, 0);
  await editor.drag(input.locator('.hole').nth(2), input.locator('.hole').nth(0));
  await expect.poll(() => plugs(editor, 'dot', 'in', 'r')).toEqual(['a.value', 'b.value', 'c.value']);
  // With a finger
  const output = editor.port('a', 'out', 'value');
  await output.scrollIntoViewIfNeeded();
  const [from, to] = [
    await editor.center(output.locator('.hole').nth(0)),
    await editor.center(output.locator('.hole').nth(1)),
  ];
  const finger = await editor.shell.context().newCDPSession(editor.shell);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: {x: number; y: number}[]) =>
    finger.send('Input.dispatchTouchEvent', {type, touchPoints: points});
  await touch('touchStart', [from]);
  for (const part of [0.3, 0.6, 1])
    await touch('touchMove', [{x: from.x, y: from.y + part * (to.y - from.y)}]);
  await touch('touchEnd', []);
  await expect.poll(() => plugs(editor, 'a', 'out', 'value')).toEqual(['dot.x', 'dot.r', 'dot.y']);
});

test('in a box the wires of a port have an order too, as do those inside [wire-order] [box-kind-edit]', async ({
  editor,
}) => {
  const inside = [
    slider('one', 0, 1),
    slider('two', 160, 2),
    node('mm-image-circle', 'dot', 500, 0, '', 200, 120),
    wire('one', 'value', 'dot', 'x'),
    wire('two', 'value', 'dot', 'x'),
  ].join('');
  await editor.load(
    app(
      `<template data-box="my-pair" data-ports="in:one:value:start in:two:value:start">${inside}</template>`,
      node('my-pair', 'pair', 0, 0)
    )
  );
  await editor.page.getByRole('button', {name: 'take the lid off pair'}).click();
  await expect(editor.page.locator('.bay-in')).toBeVisible();
  const names = (port: Locator) =>
    port
      .locator('.hole')
      .evaluateAll((all) => all.map((hole) => hole.getAttribute('aria-label')!.split(': ')[1]));
  const start = editor.page.locator('.bay-in .port[data-port="start"]');
  expect(await names(start)).toEqual(['one.value', 'two.value']);
  await editor.drag(start.locator('.plug').nth(0), start.locator('.plug').nth(1));
  await expect.poll(() => names(start)).toEqual(['two.value', 'one.value']);
  const x = editor.port('dot', 'in', 'x');
  await editor.drag(x.locator('.plug').nth(0), x.locator('.plug').nth(1));
  await expect.poll(() => names(x)).toEqual(['two.value', 'one.value']);
  // The box that runs follows
  await expect
    .poll(() =>
      editor.page
        .locator('mm-graph.nodes my-pair mm-wire')
        .evaluateAll((all) => all.map((item) => item.getAttribute('from')))
    )
    .toEqual(['two', 'one']);
});
