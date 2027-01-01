import {app, expect, node, pair, test, wire} from './editor.ts';

const trio = app(
  ...pair,
  node('mm-ui-button', 'a', 0, 300, '', 160, 50),
  wire('hslider', 'value', 'circle', 'r')
);
const frames = '.group-frame';

test('nodes group, nest, and ungroup [group-make]', async ({editor}) => {
  const {page} = editor;
  await editor.load(trio);
  await editor.select('circle');
  await editor.select('a', {modifiers: ['Shift']});
  await page.keyboard.press('Control+g');
  await expect(page.locator(frames)).toHaveCount(1);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+g');
  await expect(page.locator(frames)).toHaveCount(2);
  // The outer frame holds the inner one
  const [outer, inner] = await Promise.all([0, 1].map((i) => page.locator(frames).nth(i).boundingBox()));
  expect(outer!.x).toBeLessThan(inner!.x);
  expect(outer!.width).toBeGreaterThan(inner!.width);
  await page.keyboard.press('Control+Shift+G');
  await expect(page.locator(frames)).toHaveCount(1);
  await expect(editor.nodes()).toHaveCount(3);
  await expect.poll(() => editor.statuses()).toEqual(['connected']);
});

test('a group collapses to the ports that matter, and its nodes keep running [group-collapse]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(trio);
  await editor.select('circle');
  await editor.select('a', {modifiers: ['Shift']});
  await page.keyboard.press('Control+g');
  await page.getByRole('button', {name: 'put the lid on group'}).click();
  await expect(editor.title('circle')).toBeHidden();
  const group = page.locator('.group-box');
  await expect(group.locator('.port')).toHaveCount(1);
  await expect(editor.value('circle', 'r')).toHaveValue('40');
  await editor.box('hslider').getByRole('slider').fill('77');
  await expect(editor.value('circle', 'r')).toHaveValue('77');
  await expect.poll(() => page.locator('mm-image-circle').evaluate((el: any) => el.values.r)).toBe(77);
  await group.getByRole('button', {name: 'take the lid off group'}).click();
  await expect(editor.box('circle')).toBeVisible();
});

test('a group gets a name [group-label]', async ({editor}) => {
  const {page} = editor;
  await editor.load(trio);
  await editor.select('circle');
  await page.keyboard.press('Control+g');
  const name = page.getByRole('textbox', {name: 'group name'});
  await name.click();
  await name.fill('machinery');
  await name.press('Enter');
  await page.getByRole('button', {name: 'put the lid on machinery'}).click();
  await expect(page.locator('.group-box .node-name')).toHaveText('machinery');
});

test('a subgraph of 2012 becomes a collapsed group that works [group-import] [import-json]', async ({
  editor,
}) => {
  const {page} = editor;
  const inner = {
    nodes: [
      {
        id: 1,
        src: 'meemoo:subgraph/input',
        x: 0,
        y: 0,
        state: {label: 'radius'},
      },
      {id: 2, src: 'meemoo:image/circle', x: 300, y: 0},
      {
        id: 3,
        src: 'meemoo:subgraph/output',
        x: 600,
        y: 0,
        state: {label: 'picture'},
      },
    ],
    edges: [
      {source: [1, 'data'], target: [2, 'r']},
      {source: [2, 'image'], target: [3, 'data']},
    ],
  };
  await editor.load(
    JSON.stringify({
      info: {title: 'old'},
      nodes: [
        {id: 1, src: 'meemoo:ui/number', x: 0, y: 100, state: {value: 33}},
        {
          id: 2,
          src: 'meemoo:subgraph/subgraph',
          x: 400,
          y: 100,
          state: {label: 'dots', graph: inner},
        },
      ],
      edges: [{source: [1, 'number'], target: [2, 1]}],
    }),
    'old.json'
  );
  const group = page.locator('.group-box');
  await expect(group.locator('.node-name')).toHaveText('dots');
  await expect(group.locator('.port-in .label')).toHaveText(['radius']);
  await expect(group.locator('.port-out .label')).toHaveText(['picture']);
  await expect.poll(() => page.locator('mm-image-circle').evaluate((el: any) => el.values.r)).toBe(33);
  await expect.poll(() => editor.statuses()).toEqual(['connected', 'connected', 'connected']);
});

/** True if no two nodes cover each other. */
async function apart(boxes: import('@playwright/test').Locator) {
  const all = await boxes.evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
  return all.every((a: any, i) =>
    all
      .slice(i + 1)
      .every((b: any) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)
  );
}
const pile = [
  node('mm-image-circle', 'circle', 0, 0),
  node('mm-ui-hslider', 'hslider', 40, 30, '', 220, 50),
  node('mm-image-tile', 'tile', 80, 60),
];

test('tidy arranges the nodes, as one undoable step [layout-once]', async ({editor}) => {
  const {page} = editor;
  await editor.load(
    app(...pile, wire('hslider', 'value', 'circle', 'r'), wire('circle', 'image', 'tile', 'image'))
  );
  const before = await Promise.all(['circle', 'hslider', 'tile'].map((id) => editor.place(id)));
  expect(await apart(editor.nodes())).toBe(false);
  await page.keyboard.press('l');
  await expect.poll(() => apart(editor.nodes())).toBe(true);
  await editor.settled('circle');
  const x = async (id: string) => (await editor.place(id)).x;
  await expect
    .poll(async () => (await x('hslider')) < (await x('circle')) && (await x('circle')) < (await x('tile')))
    .toBe(true);
  await page.keyboard.press('Control+z');
  await expect
    .poll(() => Promise.all(['circle', 'hslider', 'tile'].map((id) => editor.place(id))))
    .toEqual(before);
});

test('with "keep tidy" every change of structure rearranges [layout-continuous]', async ({editor}) => {
  await editor.load(app(...pile));
  const view = await editor.openPanel('view');
  await view.getByRole('checkbox', {name: 'keep the canvas tidy'}).check();
  await expect.poll(() => apart(editor.nodes())).toBe(true);
  await editor.closePanel();
  await editor.addNode('relay', 500, 700);
  await expect(editor.nodes()).toHaveCount(4);
  await expect.poll(() => apart(editor.nodes())).toBe(true);
});

test('tidy lays out the inside of an open group too [layout-once]', async ({editor}) => {
  await editor.open('/example/lissajous');
  await editor.page.getByRole('button', {name: 'take the lid off two sines'}).click();
  await editor.page.getByRole('button', {name: 'tidy', exact: true}).click();
  await editor.settled('paper');
  await expect.poll(() => apart(editor.nodes())).toBe(true);
});

test('a wire that only passes an open box is behind it, and one of its own is on it [group-make]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(
    app(
      node('mm-ui-hslider', 'from', 0, 0, 'value="40"', 150, 50),
      `<mm-group id="box" label="box">${node('mm-util-count', 'count', 300, 200, '', 160, 40)}</mm-group>`,
      node('mm-image-circle', 'to', 792, 688, '', 200, 180),
      wire('from', 'value', 'to', 'r'),
      wire('count', 'count', 'to', 'x')
    )
  );
  await expect(editor.wires()).toHaveCount(2);
  const order = () =>
    page
      .locator('.group-frame, svg.wires g[data-wire]')
      .evaluateAll((all) =>
        all.map((item) => item.querySelector('title')?.textContent?.split(' ')[0] ?? 'the box')
      );
  expect(await order()).toEqual(['from.value', 'the box', 'count.count']);
  // Behind it, a wire still takes a press
  const at = await page.locator('.group-frame').evaluate((frame) => {
    const path = document.querySelector<SVGPathElement>('.wires .wire')!;
    const {left, right, top, bottom} = frame.getBoundingClientRect();
    for (let along = 0; along < path.getTotalLength(); along += 2) {
      const {x, y} = path.getPointAtLength(along).matrixTransform(path.getScreenCTM()!);
      if (x < left || x > right || y < top || y > bottom) continue;
      if (document.elementFromPoint(x, y)?.matches('.wire-hit')) return {x, y};
    }
    return null;
  });
  expect(at).not.toBeNull();
  await page.mouse.click(at!.x, at!.y);
  await expect(page.locator('.wire-group.selected')).toHaveCount(1);
});
