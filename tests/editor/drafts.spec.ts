import type {Page} from '@playwright/test';
import {app, codeText, expect, node, pair, test, wire, writeCode, type Editor} from './editor.ts';

const wired = app(
  ...pair,
  node('mm-image-circle', 'other', 800, 0),
  `<mm-group id="box" label="box" lid>${node('mm-ui-button', 'go', 0, 500)}</mm-group>`,
  wire('hslider', 'value', 'circle', 'r')
);
const file = (page: Page) => page.getByLabel('file', {exact: true});
const code = (page: Page) => expect.poll(() => codeText(page));
const dot = (page: Page) => page.getByRole('img', {name: 'typed, not applied'});
const button = (page: Page, name: string) => page.getByRole('button', {name, exact: true});
/** Types in a file, in front of what is there. */
async function begin(page: Page, name: string, text: string) {
  await file(page).selectOption(name);
  await expect(page.locator('.cm-content')).toBeVisible();
  await writeCode(page, (before) => text + before);
}
const screw = (editor: Editor, id: string) =>
  editor
    .box(id)
    .getByRole('button', {name: `take the lid off ${id}`})
    .click();

test('typed code waits in each file, a dot says where, and none of it runs [source-drafts]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(wired);
  await editor.openPanel('source');
  const before = await codeText(page);
  await expect(dot(page)).toHaveCount(0);
  await begin(page, 'style.css', 'body { color: red }');
  await begin(page, 'style.css box', 'button { color: blue }');
  await begin(page, 'mm-image-circle', 'globalThis.ran = true;\n');
  await begin(page, '', '<!-- mine -->');
  await editor.closePanel();
  await expect(dot(page)).toBeVisible();
  await editor.openPanel('view');
  await editor.openPanel('source');
  await expect(file(page).locator('option', {hasText: '•'})).toHaveCount(4);
  await code(page).toBe('<!-- mine -->' + before);
  await file(page).selectOption('style.css');
  await code(page).toBe('body { color: red }');
  await file(page).selectOption('style.css box');
  await code(page).toBe('button { color: blue }');
  await file(page).selectOption('mm-image-circle');
  await code(page).toContain('globalThis.ran');
  expect(await page.evaluate(() => 'ran' in globalThis)).toBe(false);
  // Reverted, they are what the app has
  for (const name of ['mm-image-circle', 'style.css box', 'style.css', '']) {
    await file(page).selectOption(name);
    await button(page, 'revert').click();
  }
  await code(page).toBe(before);
  await expect(dot(page)).toHaveCount(0);
});

test('code typed for one node waits for that one, under its new name too [source-drafts] [node-rename]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(wired);
  await screw(editor, 'circle');
  await expect(page.locator('.cm-content')).toBeVisible();
  await writeCode(page, (text) => '// for circle\n' + text);
  await screw(editor, 'other');
  await code(page).not.toContain('// for circle');
  await editor.title('circle').dblclick();
  await page.getByLabel('node name').fill('dot');
  await page.keyboard.press('Enter');
  await screw(editor, 'dot');
  await code(page).toContain('// for circle');
  await button(page, 'make it my own').click();
  await expect(file(page)).toHaveValue('my-circle');
  await expect(page.locator('my-circle--1#dot, #dot')).toHaveCount(1);
  await expect(dot(page)).toHaveCount(0);
  await file(page).selectOption('');
  await code(page).toMatch(/<my-circle id="dot"[\s\S]*<mm-image-circle id="other"/);
});

test('what was typed stays when what it is about is gone [source-drafts] [undo]', async ({editor}) => {
  const {page} = editor;
  await editor.load(wired);
  await editor.openPanel('source');
  await begin(page, 'style.css box', 'button { color: blue }');
  await screw(editor, 'circle');
  await writeCode(page, (text) => '// for circle\n' + text);
  await editor.select('circle');
  await page.keyboard.press('Delete');
  await expect(editor.box('circle')).toHaveCount(0);
  await expect(file(page).locator('option:checked')).toContainText('for “circle”, which is gone •');
  await code(page).toContain('// for circle');
  // The other circle is not the one it is for
  await button(page, 'make it my own').click();
  await expect(page.getByText('Select the node this is for first')).toBeVisible();
  await editor.select('hslider');
  await page.keyboard.press('Control+z');
  await expect(file(page).locator('option:checked')).toHaveText(/for “circle” •$/);

  await page.locator('.group-title').click({position: {x: 100, y: 5}});
  await page.keyboard.press('Control+Shift+g');
  await file(page).selectOption('style.css box');
  await expect(page.locator('.menu-source')).toContainText('The box this was typed for is gone');
  await code(page).toBe('button { color: blue }');
  await expect(button(page, 'apply changes')).toBeDisabled();
  await editor.select('other');
  await page.keyboard.press('Control+z');
  await button(page, 'apply changes').click();
  await file(page).selectOption('');
  await code(page).toContain('button { color: blue }');
});

test('HTML that waited goes in beside what the canvas changed; the same place is asked about [source-drafts] [source]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(wired);
  await editor.openPanel('source');
  await writeCode(page, (text) => text.replace('max="100"', 'max="77"'));
  await editor.box('hslider').getByRole('slider').fill('66');
  await editor.box('other').getByRole('button', {name: 'other on the lid'}).click();
  await editor.addNode('relay', 300, 650);
  await expect(editor.box('relay')).toBeVisible();
  await button(page, 'apply changes').click();
  await code(page).toMatch(/id="hslider"[^>]* max="77" value="66"/);
  expect(await codeText(page)).toMatch(/<mm-util-relay/);
  expect(await codeText(page)).toMatch(/id="other" data-at/);

  await writeCode(page, (text) => text.replace('max="77"', 'max="50"'));
  await editor.value('hslider', 'max').fill('88');
  await page.keyboard.press('Enter');
  await button(page, 'apply changes').click();
  await expect(page.locator('.clash')).toContainText('changed in the same place since you began to type');
  await expect(editor.value('hslider', 'max')).toHaveValue('88');
  await button(page, 'apply anyway').click();
  await expect(editor.value('hslider', 'max')).toHaveValue('50');
  await expect(page.locator('.clash')).toBeEmpty();
  await editor.select('other');
  await page.keyboard.press('Control+z');
  await expect(editor.value('hslider', 'max')).toHaveValue('88');
});

test('wires and nodes made on both sides are asked about, not mixed up [source-drafts] [source]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(wired);
  await editor.openPanel('source');
  await writeCode(page, (text) => text.replace(/ *<mm-wire .*\n/, ''));
  // A wire elsewhere is one thing with the one that went
  await editor.dragWire(['hslider', 'out', 'value'], ['circle', 'in', 'x']);
  await expect.poll(() => editor.links()).toHaveLength(2);
  await button(page, 'apply changes').click();
  await expect(button(page, 'apply anyway')).toBeVisible();
  expect(await editor.links()).toHaveLength(2);
  await button(page, 'revert').click();
  await expect(button(page, 'apply changes')).toBeDisabled();
  expect(await editor.links()).toHaveLength(2);
  // A wire typed to a node that went meanwhile has a loose end
  await writeCode(page, (text) =>
    text.replace('</mm-graph>', '<mm-wire from="hslider" out="value" to="other" in="r"></mm-wire></mm-graph>')
  );
  await editor.select('other');
  await page.keyboard.press('Delete');
  await button(page, 'apply changes').click();
  await expect.poll(() => editor.links()).toHaveLength(3);
  expect(await editor.links()).toContain('hslider.value>-');
});

test('leaving asks while typed code waits, and no more after [source-drafts] [unsaved-warning]', async ({
  editor,
}) => {
  const {page, shell} = editor;
  await editor.open('/example/hello');
  const leaves = () => shell.evaluate(() => window.onbeforeunload !== null);
  await editor.openPanel('source');
  await expect.poll(leaves).toBe(false);
  await begin(page, 'style.css', 'body { color: red }');
  await editor.closePanel();
  await expect.poll(leaves).toBe(true);
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    dialog.dismiss();
  });
  await (await editor.openPanel('app')).getByRole('button', {name: 'new'}).click();
  await expect.poll(() => asked).toEqual(['confirm']);
  await editor.openPanel('source');
  await code(page).toContain('color: red');
  await button(page, 'revert').click();
  await expect.poll(leaves).toBe(false);
});

test('a style or code that changed meanwhile is asked about, and code that undo took goes back in [source-drafts] [node-code]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(wired);
  await editor.openPanel('source');
  await begin(page, 'style.css', 'body { color: red }');
  await button(page, 'apply changes').click();
  await writeCode(page, () => 'body { color: blue }');
  await editor.select('other');
  await page.keyboard.press('Control+z');
  await button(page, 'apply changes').click();
  await expect(page.locator('.clash')).toContainText('This style changed since');
  // The keys don't say yes to that; the button does
  await page.locator('.cm-content').press('ControlOrMeta+Enter');
  await expect(button(page, 'apply anyway')).toBeVisible();
  await button(page, 'apply anyway').press('Enter');
  await expect(dot(page)).toHaveCount(0);

  await screw(editor, 'circle');
  await writeCode(page, (text) => text + '// first\n');
  await button(page, 'make it my own').click();
  await expect(file(page)).toHaveValue('my-circle');
  await writeCode(page, (text) => text + '// second\n');
  await editor.select('other');
  await page.keyboard.press('Control+z');
  await expect(file(page).locator('option:checked')).toHaveText('my-circle.js, which is gone •');
  await code(page).toContain('// second');
  await button(page, 'apply changes').click();
  await expect(file(page).locator('option:checked')).toHaveText('my-circle.js');
  await code(page).toContain('// second');
});
