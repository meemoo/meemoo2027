// Whatever code or a wire can put in an input, a person can edit there without losing any of it.
import {app, expect, node, test} from './editor.ts';

test('a menu with labels, filled by a wire, survives an edit by hand [port-edit]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(node('mm-ui-select', 'which', 0, 0)));
  const options = [
    {value: 'a1', label: 'Front camera'},
    {value: 'b2', label: 'Back camera'},
  ];
  // As a wire does, so there is no attribute
  await page.locator('#which').evaluate((select: any, value) => select.receive('options', value), options);
  const field = editor.value('which', 'options');
  await expect(field).toHaveValue('Front camera, Back camera');

  // The smallest edit: a space at the end, which means nothing
  await field.focus();
  await field.press('ControlOrMeta+End');
  await field.press('Space');
  await field.press('ControlOrMeta+Enter');
  // Saved, and so read back by the node: before that it still has the old value
  await expect(page.locator('#which')).toHaveAttribute('options');
  expect(await page.locator('#which').evaluate((select: any) => select.values.options)).toEqual(options);
});

test('JSON with a mistake is not saved, and stays to be mended [port-edit]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(node('mm-ui-select', 'which', 0, 0, `options='[{"value":"a","label":"A"}]'`)));
  const which = page.locator('#which');
  const field = editor.value('which', 'options');
  const good = '[{"value":"a","label":"A"}]';
  const save = async (text: string) => {
    await field.focus(); // which changes the text to the whole of it
    await field.fill(text);
    await field.press('ControlOrMeta+Enter');
  };
  await save('[{"value":"b","label":"B"}');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveValue('[{"value":"b","label":"B"}');
  await expect(which).toHaveAttribute('options', good);
  // Mended where it was left
  await field.focus();
  await expect(field).toHaveValue('[{"value":"b","label":"B"}');
  await field.press('ControlOrMeta+End');
  await page.keyboard.type(']');
  await field.press('ControlOrMeta+Enter');
  await expect(which).toHaveAttribute('options', '[{"value":"b","label":"B"}]');
  await expect(field).toHaveAttribute('aria-invalid', 'false');
  // Or given up
  await save('[oops');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await field.focus();
  await field.press('Escape');
  await expect(field).toHaveAttribute('aria-invalid', 'false');
  await expect(field).toHaveValue('B');
  await expect(which).toHaveAttribute('options', '[{"value":"b","label":"B"}]');
});
