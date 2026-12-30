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
  expect(ids(placeWire(doc, 'd', 'in', 0))).toEqual(['d', 'a', 'b', 'c']);
  // Behind b, which leaves c where it was
  const next = placeWire(doc, 'a', 'in', 1);
  expect(ids(next)).toEqual(['b', 'a', 'c', 'd']);
  // Only that wire has changed, so that two people can do this at once
  expect(diff(doc, next).map(({id, field}) => `${id}.${field}`)).toEqual(['a.order']);
  expect(placeWire(doc, 'c', 'in', 3)).toBe(doc);
  // Without numbers to go between, all get one
  const same = {...doc, wires: doc.wires.map((wire) => ({...wire, order: 5}))};
  expect(ids(placeWire(same, 'd', 'in', 0))).toEqual(['d', 'a', 'b', 'c']);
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
