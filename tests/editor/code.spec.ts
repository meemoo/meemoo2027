import {readFile} from 'node:fs/promises';
import {test, expect, type Page} from '@playwright/test';
import {writeCode as write} from './editor.ts';

const file = (page: Page) => page.getByLabel('file', {exact: true});
const pixel = (page: Page, id: string) =>
  page.locator(`#${id}`).evaluate((node: any) => {
    const {canvas} = node;
    return [...canvas.getContext('2d').getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data];
  });
async function openCode(page: Page, id: string) {
  await page.getByLabel(`controls of ${id}`).click();
  await page.getByLabel(`code of ${id}`).click();
}

test.beforeEach(({page}) => {
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('editing a built-in node makes this one its own kind [node-code]', async ({page}) => {
  await page.goto('/#example/hello');
  await openCode(page, 'circle');
  await expect(file(page)).toHaveValue('mm-image-circle');
  await write(page, (text) =>
    text.replace('update() {', "update() {\n    this.values.fill = 'rgb(1, 2, 3)';")
  );
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(file(page)).toHaveValue('my-circle');
  await expect.poll(() => pixel(page, 'circle')).toEqual([1, 2, 3, 255]);
  // Still wired, with the values it had
  await page.locator('mm-ui-hslider input').fill('33');
  await expect.poll(() => page.locator('#circle').evaluate((node: any) => node.r)).toBe(33);

  // A second version replaces the first
  await write(page, (text) => text.replace('rgb(1, 2, 3)', 'rgb(4, 5, 6)'));
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect.poll(() => pixel(page, 'circle')).toEqual([4, 5, 6, 255]);
  await expect(page.locator('#circle')).toHaveCount(1);
});

test('code that fails is explained, and the version before keeps running [node-code]', async ({page}) => {
  await page.goto('/#example/hello');
  await openCode(page, 'circle');
  await write(page, (text) => text.replace('update() {', 'update() { // mine'));
  await page.getByRole('button', {name: 'make it my own'}).click();
  await expect(file(page)).toHaveValue('my-circle');
  const alert = page.locator('.menu-source').getByRole('alert');
  await write(page, (text) => text.replace('update() {', 'update( {'));
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(alert).toContainText('SyntaxError');
  await page.locator('mm-ui-hslider input').fill('44');
  await expect.poll(() => page.locator('#circle').evaluate((node: any) => node.r)).toBe(44);
  // An error while running names its line
  await write(page, (text) => text.replace('update( {', 'update() {\n    nothing.here();'));
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(alert).toContainText(/Line \d+: ReferenceError: nothing is not defined/);
  await expect(page.locator('.node-problem')).toBeVisible();
});

test('a new node extends an existing one, and the exported page brings both [node-code] [export-html]', async ({
  page,
}) => {
  await page.goto('/#new');
  await page.getByText('your own').click();
  await page.getByRole('button', {name: 'new', exact: true}).click();
  await expect(file(page)).toHaveValue('my-node');
  await expect(page.locator('.node')).toHaveCount(1);
  await write(
    page,
    () => `import {MmImageCircle} from './mm-image-circle.js';

export class MyNode extends MmImageCircle {
  static info = {title: 'square', description: 'a circle with corners'};
  static inputs = {...MmImageCircle.inputs, corners: {type: 'color', default: 'rgb(9, 8, 7)'}};
  update() {
    super.update();
    this.context.fillStyle = this.values.corners;
    this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.emit('image', this.canvas);
  }
}
MyNode.define('my-node');
`
  );
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.locator('.node [data-port=corners]')).toBeVisible();
  const id = await page.locator('.node').getAttribute('data-node');
  await expect.poll(() => pixel(page, id!)).toEqual([9, 8, 7, 255]);

  await file(page).selectOption('');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.menu-source').getByRole('button', {name: 'save as HTML'}).click(),
  ]);
  const path = await download.path();
  const saved = await readFile(path, 'utf8');
  expect(saved).toContain('elements/nodes/mm-image-circle.js');

  // It runs with nothing but itself
  const alone = await page.context().newPage();
  const errors: string[] = [];
  alone.on('pageerror', (error) => errors.push(error.message));
  await alone.route(/^https?:/, (route) => route.abort());
  await alone.setContent(saved);
  await expect.poll(() => pixel(alone, id!)).toEqual([9, 8, 7, 255]);
  expect(errors).toEqual([]);

  // And opens again, code and all, for someone else
  const other = await page.context().browser()!.newContext();
  const reader = await other.newPage();
  await reader.goto('/#new');
  await reader.getByRole('button', {name: 'app', exact: true}).click();
  await reader
    .locator('input[accept*=html]')
    .setInputFiles({name: 'a.html', mimeType: 'text/html', buffer: Buffer.from(saved)});
  // Someone else's code waits for a yes
  await expect(reader.getByRole('button', {name: 'run it'})).toBeVisible();
  await expect(reader.locator(`#${id}`)).toHaveCount(0);
  await reader.getByRole('button', {name: 'read it'}).click();
  await expect(reader.locator('.cm-content')).toContainText('extends MmImageCircle');
  await reader.getByRole('button', {name: 'run this code'}).click();
  await expect.poll(() => pixel(reader, id!)).toEqual([9, 8, 7, 255]);
  await other.close();
});

test('a node can import from the web, also in the exported page [node-code]', async ({page}) => {
  await page.context().route('https://cdn.example/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      headers: {'access-control-allow-origin': '*'},
      body: 'export default (n) => n * 2; export const three = 3;',
    })
  );
  await page.goto('/#new');
  await page.getByText('your own').click();
  await page.getByRole('button', {name: 'new', exact: true}).click();
  await write(
    page,
    () => `import {MmElement} from '../mm-element.js';
import double, {three as few} from 'https://cdn.example/double.js';
export class MyNode extends MmElement {
  static info = {title: 'double', description: 'x'};
  static outputs = {n: {type: 'number', retain: true}};
  connected() { this.textContent = double(few); }
}
MyNode.define('my-node');`
  );
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page.locator('.node-host')).toHaveText('6');
  await file(page).selectOption('');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.menu-source').getByRole('button', {name: 'save as HTML'}).click(),
  ]);
  const alone = await page.context().newPage();
  await alone.setContent(await readFile(await download.path(), 'utf8'));
  await expect(alone.locator('my-node')).toHaveText('6');
});

test('own nodes copy along, and undo takes code back too [node-code] [undo] [clipboard]', async ({page}) => {
  await page.goto('/#example/hello');
  await openCode(page, 'circle');
  await write(page, (text) =>
    text.replace('update() {', "update() {\n    this.values.fill = 'rgb(1, 2, 3)';")
  );
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect.poll(() => pixel(page, 'circle')).toEqual([1, 2, 3, 255]);
  await page.locator('.node[data-node=circle] .node-name').click();
  await page.keyboard.press('ControlOrMeta+d');
  await expect.poll(() => pixel(page, 'circle-2')).toEqual([1, 2, 3, 255]);
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => pixel(page, 'circle')).toEqual([41, 198, 173, 255]);
});
