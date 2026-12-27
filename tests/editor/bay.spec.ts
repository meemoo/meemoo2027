// The patch bay of a box: its ports as seen from inside, wired as any other.
import type {Page} from '@playwright/test';
import {app, codeText, Editor, expect, node, pair, test, wire} from './editor.ts';

const lidOff = (editor: Editor, id: string) =>
  editor.page.getByRole('button', {name: `take the lid off ${id}`, exact: true}).click();
const nameOf = (page: Page, name: string) =>
  page.getByRole('textbox', {name: `name of ${name}`, exact: true});
async function rename(page: Page, from: string, to: string) {
  await nameOf(page, from).fill(to);
  await page.keyboard.press('Enter');
}

const face = `<mm-graph layout="lid" data-title="Test">
  <template data-box="my-face" id="face" data-title="face" data-ports="in:left:r out:left:image">
    <mm-image-circle id="left" lid r="5" data-at="0,0" data-size="100,100"></mm-image-circle>
    <mm-image-circle id="right" lid r="9" data-at="0,360" data-size="100,100"></mm-image-circle>
  </template>
  ${node('mm-ui-hslider', 'size', 0, 0, 'lid value="7" max="20"', 220, 50)}
  ${node('my-face', 'me', 400, 0, 'lid', 240, 300)}
  ${node('my-face', 'you', 800, 0, 'lid r="3"', 240, 300)}
  ${wire('size', 'value', 'me', 'r')}
</mm-graph>`;
const radii = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('my-face')].map((one: any) =>
      ['left', 'right'].map((id) => one.graph.node(id).values.r)
    )
  );

test('a box of the library shows its ports, wired, and keeps them [box-ports] [box-library]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(app(node('mm-camera', 'cam', 0, 0, 'lid', 300, 460)));
  await lidOff(editor, 'cam');
  expect(await editor.bay('in')).toEqual(
    'start stop send resolution fps showOnionskin onionOpacity mirror width height'.split(' ')
  );
  expect(await editor.bay('out')).toEqual(['stream', 'image']);
  await expect(editor.wires()).toHaveCount(30);
  // "resolution" outside is the value of a menu inside
  const path = page.locator('g[data-wire^=":in resolution "] path.wire');
  const ends = await path.evaluate((line: SVGPathElement) =>
    [0, line.getTotalLength()].map((at) => {
      const {x, y} = line.getPointAtLength(at).matrixTransform(line.getScreenCTM()!);
      return {x, y};
    })
  );
  const rows = [
    page.locator('.bay-in .port[data-port="resolution"]'),
    editor.port('resolution', 'in', 'value'),
  ];
  for (const [i, row] of rows.entries()) {
    const box = (await row.boundingBox())!;
    expect(Math.abs(ends[i].y - (box.y + box.height / 2))).toBeLessThan(2);
    expect(Math.abs(ends[i].x - (i ? box.x : box.x + box.width))).toBeLessThan(2);
  }
  // Values can be set, wires and names not
  await page.locator('.bay-in .port[data-port="fps"] .value-text').fill('12');
  await page.keyboard.press('Enter');
  await expect(editor.value('source', 'fps')).toHaveValue('12');
  await expect(nameOf(page, 'fps')).toHaveJSProperty('readOnly', true);
  await expect(page.locator('.new-port')).toHaveCount(0);
  await page.locator('g[data-wire^=":in resolution "] .wire-hit').dispatchEvent('dblclick');
  await expect(page.locator('.message')).toContainText('Make a variation to change it');
  await expect(editor.wires()).toHaveCount(30);
});

test('a wire to the patch bay makes a port, and one port may go to several nodes [box-ports]', async ({
  editor,
  browser,
}) => {
  const {page} = editor;
  await editor.load(face);
  await expect
    .poll(() => radii(page))
    .toEqual([
      [7, 9],
      [3, 9],
    ]);
  await lidOff(editor, 'me');
  await page.keyboard.press('f');
  // One more for a port that is there: it gets the value at once, in every face
  await editor.drag(editor.bayHole('in', 'r'), editor.hole('right', 'in', 'r'));
  await expect
    .poll(() => radii(page))
    .toEqual([
      [7, 7],
      [3, 3],
    ]);
  // From a port inside, to the place for a new one, and to anywhere on the bay
  await editor.drag(editor.hole('right', 'in', 'fill'), editor.bayHole('in'));
  await editor.drag(editor.hole('right', 'out', 'image'), page.locator('.bay-out .node-title'));
  expect(await editor.bay('in')).toEqual(['r', 'fill']);
  expect(await editor.bay('out')).toEqual(['image', 'image2']);
  await rename(page, 'fill', 'eye color');
  await expect.poll(() => editor.bay('in')).toEqual(['r', 'eyeColor']);
  // No two are called the same
  await rename(page, 'image2', 'image');
  await expect.poll(() => editor.bay('out')).toEqual(['image', 'image2']);
  const color = page.locator('.bay-in .port[data-port="eyeColor"] .value-text');
  await color.fill('red');
  await color.press('Enter');
  await expect(editor.value('right', 'fill')).toHaveValue('red');

  // Outside they are ports like any other
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(editor.port('me', 'in', 'eyeColor')).toBeVisible();
  await editor.box('size').getByRole('slider').fill('4');
  await expect
    .poll(() => radii(page))
    .toEqual([
      [4, 4],
      [3, 3],
    ]);
  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  const alone = await browser.newPage();
  await alone.route('http://saved.example/', (route) =>
    route.fulfill({contentType: 'text/html', body: data.toString()})
  );
  await alone.goto('http://saved.example/');
  await expect
    .poll(() => radii(alone))
    .toEqual([
      [4, 4],
      [3, 3],
    ]);
  expect(
    await alone.evaluate(() =>
      [...document.querySelectorAll('my-face')].map((one: any) => one.graph.node('right').values.fill)
    )
  ).toEqual(['red', 'black']);
  await alone.close();
});

test('without its last wire a port is gone, and what used it is cut [box-ports]', async ({editor}) => {
  const {page} = editor;
  await editor.load(face);
  await lidOff(editor, 'me');
  await page.keyboard.press('f');
  // Its wire can go to another port, and the name stays
  const plug = editor.port('left', 'in', 'r').locator('.plug');
  await editor.drag(plug, editor.hole('right', 'in', 'r'));
  expect(await editor.bay('in')).toEqual(['r']);
  await expect.poll(async () => (await radii(page)).map(([, right]) => right)).toEqual([7, 3]);
  expect(await editor.links()).toEqual(['size.value>me.r']);
  // Let go where nothing is
  await editor.drag(editor.port('right', 'in', 'r').locator('.plug'), {x: 60, y: 850});
  expect(await editor.bay('in')).toEqual([]);
  expect(await editor.links()).toEqual([]);
  await expect(page.locator('.loose')).toHaveCount(0);
  await editor.openPanel('source');
  await expect.poll(() => codeText(page)).toMatch(/<my-face id="you" lid data-at/);
  await editor.closePanel();
  // One step, so one undo
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => editor.bay('in')).toEqual(['r']);
  expect(await editor.links()).toEqual(['size.value>me.r']);
});

test('a group has a patch bay too, for wires from outside and for ports without one [group-publish]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(app(...pair, wire('hslider', 'value', 'circle', 'r')));
  await editor.select('circle');
  await page.keyboard.press('Control+g');
  const goIn = page.getByRole('button', {name: 'go into group'});
  await goIn.click();
  expect(await editor.bay('in')).toEqual(['r']);
  await editor.drag(editor.hole('circle', 'in', 'fill'), editor.bayHole('in'));
  expect(await editor.bay('in')).toEqual(['fill', 'r']);
  await rename(page, 'fill', 'paint');
  // The wire from outside follows the one in here
  await editor.drag(editor.port('circle', 'in', 'r').locator('.plug'), editor.hole('circle', 'in', 'x'));
  await expect.poll(() => editor.links()).toEqual(['hslider.value>circle.x']);
  expect(await editor.bay('in')).toEqual(['paint', 'r']);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name: 'put the lid on group'}).click();
  await expect(page.locator('.group-box .port-in .label')).toHaveText(['paint', 'r']);
  await expect(editor.value('circle', 'x')).toHaveValue('40');

  await goIn.click();
  await page.locator('g[data-wire^=":in circle.x "] .wire-hit').dispatchEvent('dblclick');
  expect(await editor.bay('in')).toEqual(['paint']);
  expect(await editor.links()).toEqual([]);
});

test('without dragging, and in the list, the patch bay is wired from a port’s details [box-ports] [list]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(face);
  await page.keyboard.press('v');
  await lidOff(editor, 'me');
  await editor.port('right', 'in', 'r').locator('.label').click();
  const connect = page.getByRole('combobox', {name: 'connect'});
  await connect.selectOption({label: 'in “r”'});
  await expect
    .poll(() => radii(page))
    .toEqual([
      [7, 7],
      [3, 3],
    ]);
  await connect.selectOption({label: 'in, as a new port'});
  await expect.poll(() => editor.bay('in')).toEqual(['r', 'r2']);
  await page.getByRole('button', {name: 'disconnect in “r2”'}).click();
  await expect.poll(() => editor.bay('in')).toEqual(['r']);
});
