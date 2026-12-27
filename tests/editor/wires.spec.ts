import {app, expect, node, pair, test, wire} from './editor.ts';

const wired = app(...pair, wire('hslider', 'value', 'circle', 'r'));

test('drag from port to port in either direction, or onto a node [wire-connect]', async ({editor}) => {
  await editor.load(app(...pair));
  await editor.dragWire(['hslider', 'out', 'value'], ['circle', 'in', 'r']);
  await expect.poll(() => editor.links()).toEqual(['hslider.value>circle.r']);
  await expect(editor.value('circle', 'r')).toHaveValue('40');
  await editor.dragWire(['circle', 'in', 'x'], ['hslider', 'out', 'value']);
  await expect(editor.value('circle', 'x')).toHaveValue('40');
  // Onto the node itself: the best free number input
  await editor.drag(editor.hole('hslider', 'out', 'value'), editor.title('circle'));
  await expect(editor.wires()).toHaveCount(3);
  await expect.poll(() => editor.links()).toContain('hslider.value>circle.y');
  await expect.poll(() => editor.statuses()).toEqual(['connected', 'connected', 'connected']);
});

test('only fitting ports accept a wire, the others fade [wire-types]', async ({editor}) => {
  await editor.load(app(...pair));
  const from = await editor.center(editor.hole('hslider', 'out', 'value'));
  const image = await editor.center(editor.hole('circle', 'in', 'matte'));
  await editor.page.mouse.move(from.x, from.y);
  await editor.page.mouse.down();
  await editor.page.mouse.move(image.x, image.y, {steps: 5});
  await expect(editor.port('circle', 'in', 'matte')).toHaveClass(/fades/);
  await expect(editor.port('circle', 'in', 'r')).toHaveClass(/fits/);
  await expect(editor.port('circle', 'out', 'image')).toHaveClass(/fades/);
  await editor.page.mouse.up();
  await expect.poll(() => editor.links()).toEqual(['hslider.value>-']);
});

test('a wire dropped on the canvas stays, shows values, and plugs in later [wire-loose] [wire-probe]', async ({
  editor,
}) => {
  await editor.load(app(...pair));
  await editor.dragWire(['hslider', 'out', 'value'], {x: 700, y: 600});
  await expect.poll(() => editor.links()).toEqual(['hslider.value>-']);
  const end = editor.page.locator('.loose');
  await expect(end.locator('.probe')).toHaveText('40');
  await editor.box('hslider').getByRole('slider').fill('73');
  await expect(end.locator('.probe')).toHaveText('73');
  await editor.drag(end.locator('.plug'), editor.hole('circle', 'in', 'r'));
  await expect.poll(() => editor.links()).toEqual(['hslider.value>circle.r']);
  await expect(end).toHaveCount(0);
  await expect(editor.value('circle', 'r')).toHaveValue('73');
});

test('a click on a loose end adds a node that fits, already plugged [wire-quick-add]', async ({editor}) => {
  await editor.load(app(...pair));
  await editor.dragWire(['circle', 'out', 'image'], {x: 500, y: 600});
  await editor.page.locator('.loose .plug').click();
  const search = editor.page.getByRole('textbox', {name: 'add a node'});
  await expect(search).toBeFocused();
  await search.fill('tile');
  await editor.page.getByRole('option').first().click();
  await expect.poll(() => editor.links()).toEqual(['circle.image>tile.image']);
  await expect.poll(() => editor.statuses()).toEqual(['connected']);
});

test('pulling a plug moves a wire or leaves it loose [wire-unplug]', async ({editor}) => {
  await editor.load(wired);
  const plug = editor.port('circle', 'in', 'r').locator('.plug');
  await editor.drag(plug, editor.hole('circle', 'in', 'x'));
  await expect.poll(() => editor.links()).toEqual(['hslider.value>circle.x']);
  await editor.drag(editor.port('circle', 'in', 'x').locator('.plug'), {
    x: 600,
    y: 650,
  });
  await expect.poll(() => editor.links()).toEqual(['hslider.value>-']);
  // The other end comes off just the same
  await editor.drag(editor.port('hslider', 'out', 'value').locator('.plug'), {
    x: 300,
    y: 650,
  });
  await expect.poll(() => editor.links()).toEqual(['->-']);
  await expect(editor.page.locator('.loose')).toHaveCount(2);
});

test('a wire is removed by double-click, Delete, or in the popover [wire-remove]', async ({editor}) => {
  const {page} = editor;
  await editor.load(wired);
  // It lies still once its nodes have their ports
  await expect.poll(() => editor.statuses()).toEqual(['connected']);
  // A spot on the wire itself, half way along
  const middle = () =>
    page.locator('.wire-hit').evaluate((path: SVGPathElement) => {
      const {x, y} = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM()!);
      return {x, y};
    });
  let at = await middle();
  await page.mouse.dblclick(at.x, at.y);
  await expect(editor.wires()).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(editor.wires()).toHaveCount(1);
  at = await middle();
  await page.mouse.click(at.x, at.y);
  await page.keyboard.press('Delete');
  await expect(editor.wires()).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await editor.port('circle', 'in', 'r').locator('.label').click();
  await page.getByRole('button', {name: 'disconnect hslider.value'}).click();
  await expect(editor.wires()).toHaveCount(0);
  await expect(editor.nodes()).toHaveCount(2);
});

test("every input's value is in view, live [port-values]", async ({editor}) => {
  await editor.load(
    app(
      ...pair,
      wire('hslider', 'value', 'circle', 'r'),
      node('mm-image-tile', 'tile', 1050, 0),
      wire('circle', 'image', 'tile', 'image')
    )
  );
  await expect(editor.value('circle', 'x')).toHaveValue('50');
  await expect(editor.value('circle', 'r')).toHaveValue('40');
  await editor.box('hslider').getByRole('slider').fill('90');
  await expect(editor.value('circle', 'r')).toHaveValue('90');
  await expect(editor.port('tile', 'in', 'image').locator('.value-image')).toContainText('100×100');
});

test('values are edited in place: typing, scrubbing, colors, choices, boxes, bangs [port-edit]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(
    app(
      node('mm-image-circle', 'circle', 0, 0),
      node('mm-ui-checkbox', 'checkbox', 500, 0, '', 100, 40),
      node('mm-image-paint', 'paint', 950, 0, '', 300, 300)
    )
  );
  const pixel = (x: number, y: number) =>
    editor
      .box('circle')
      .locator('canvas.mm-canvas')
      .evaluate(
        (c: HTMLCanvasElement, [x, y]) => [...c.getContext('2d')!.getImageData(x, y, 1, 1).data],
        [x, y]
      );

  await editor.value('circle', 'r').click();
  await editor.value('circle', 'r').fill('20');
  await page.keyboard.press('Enter');
  await expect.poll(() => pixel(50, 20)).toEqual([0, 0, 0, 0]);
  await expect(editor.value('circle', 'r')).toHaveValue('20');

  const x = await editor.center(editor.value('circle', 'x'));
  await editor.drag(x, {x: x.x + 30, y: x.y});
  await expect.poll(async () => Number(await editor.value('circle', 'x').inputValue())).toBeGreaterThan(50);

  await editor.value('circle', 'fill').fill('red');
  await editor.value('circle', 'fill').press('Enter');
  await expect
    .poll(async () => (await pixel(Number(await editor.value('circle', 'x').inputValue()), 50))[0])
    .toBe(255);
  await editor.port('circle', 'in', 'fill').locator('input[type=color]').fill('#0000ff');
  await expect(editor.value('circle', 'fill')).toHaveValue('#0000ff');

  await editor.port('checkbox', 'in', 'value').getByRole('checkbox').check();
  await expect(editor.box('checkbox').locator('mm-ui-checkbox input')).toBeChecked();
  await editor.port('checkbox', 'in', 'toggle').getByRole('button', {name: 'bang'}).click();
  await expect(editor.box('checkbox').locator('mm-ui-checkbox input')).not.toBeChecked();

  const choice = editor.port('paint', 'in', 'tool').locator('select');
  const other = await choice.locator('option').nth(1).textContent();
  await choice.selectOption(other!);
  await expect(editor.box('paint').locator('mm-image-paint')).toHaveAttribute('tool', other!);
});

test('text keeps its lines, in the field and in the node [port-edit]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(node('mm-melody-notes', 'melody', 0, 0, 'notes="C4 D4&#10;E4"', 300, 200)));
  const notes = editor.box('melody').locator('mm-melody-notes');
  const field = editor.value('melody', 'notes');
  await expect(field).toHaveValue('C4 D4 ↵ E4');
  const row = (await field.boundingBox())!.height;
  // Looking is not changing
  await field.click();
  await expect(field).toHaveValue('C4 D4\nE4');
  await field.blur();
  await expect(notes).toHaveAttribute('notes', 'C4 D4\nE4');
  // Enter adds a line, and the field shows them all
  await field.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('F4 G4');
  await expect(field).toHaveValue('C4 D4\nE4\nF4 G4');
  expect((await field.boundingBox())!.height).toBeGreaterThan(row * 2);
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(notes).toHaveAttribute('notes', 'C4 D4\nE4\nF4 G4');
  expect((await field.boundingBox())!.height).toBe(row);
  // The same in the node's own box
  const own = notes.getByRole('textbox', {name: 'notes'});
  await expect(own).toHaveValue('C4 D4\nE4\nF4 G4');
  await own.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('A4');
  await expect(notes).toHaveAttribute('notes', 'C4 D4\nE4\nF4 G4\nA4');
  await expect(field).toHaveValue('C4 D4 ↵ E4 ↵ F4 G4 ↵ A4');
  // Nothing is lost when typing fast
  const more = '\nA4 B4 C5\nD5 E5 F5'.repeat(4);
  await page.keyboard.type(more);
  await expect(notes).toHaveAttribute('notes', 'C4 D4\nE4\nF4 G4\nA4' + more);
});

test('the popover shows a port: type, value and wires [port-popover]', async ({editor}) => {
  const {page} = editor;
  await editor.load(wired);
  await editor.port('circle', 'in', 'r').locator('.label').click();
  const popover = page.getByRole('dialog', {name: 'circle r'});
  await expect(popover.getByRole('heading', {name: 'r (float)'})).toBeVisible();
  await expect(popover).toContainText('circle radius');
  await expect(popover).toContainText('from hslider.value');
  await expect(popover.getByRole('textbox')).toHaveValue('40');
  await popover.getByRole('button', {name: 'close'}).click();
  await expect(popover).toBeHidden();
  await editor.hole('hslider', 'out', 'value').click();
  await expect(page.getByRole('dialog')).toContainText('to circle.r');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});
