// The singer of the library: a box, made of elements of another repository.
import type {Page} from '@playwright/test';
import {app, codeText, expect, node, test, wire} from './editor.ts';

const parts = ['chimera-head', 'chimera-audio', 'chimera-lyrics'];
/** It can only sing if its parts are there, and wired. */
const expectSong = (page: Pick<Page, 'locator'>, words: string[]) =>
  expect
    .poll(
      () =>
        page
          .locator('chimera-audio')
          .evaluate((voice: any) => voice.clip?.words.map((word: {text: string}) => word.text)),
      {timeout: 30_000}
    )
    .toEqual(words);

test('a singer comes from the library, and opens to make one of your own, which a saved page has inside [chimera-singer] [box-library] [export-html]', async ({
  editor,
  browser,
}) => {
  test.setTimeout(120_000);
  const {page} = editor;
  await editor.open();
  const library = await editor.openPanel('library');
  await library.getByRole('textbox', {name: 'search or url'}).fill('singer');
  await library.getByRole('textbox', {name: 'search or url'}).press('Enter');
  await expect(page.locator('chimera-singer chimera-head canvas')).toBeVisible();
  for (const [port, value] of [
    ['lyrics', 'hello'],
    ['melody', 'C4 D4'],
  ]) {
    await editor.value('singer', port).fill(value);
    await editor.value('singer', port).blur();
  }
  await expectSong(page, ['hel', 'lo']);

  await page.getByRole('button', {name: 'take the lid off singer', exact: true}).click();
  for (const id of ['head', 'voice', 'lyrics']) await expect(editor.box(id)).toBeVisible();
  await page.getByRole('button', {name: 'make variation'}).click();
  await expect(page.locator('my-singer')).toHaveCount(1);
  await expect(page.locator('chimera-singer')).toHaveCount(0);
  await expectSong(page, ['hel', 'lo']);

  await editor.openPanel('source');
  const source = await codeText(page);
  for (const tag of parts)
    expect(source).toMatch(
      new RegExp(`<${tag} id="\\w+"[^>]* data-module="https://[^"]+/elements/nodes/${tag}.js"`)
    );
  expect(source).not.toMatch(/<my-singer[^>]*data-module/);

  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  const alone = await browser.newPage();
  await alone.route('**/*', (route) =>
    route.request().url() === 'https://alone.example/'
      ? route.fulfill({contentType: 'text/html', body: data.toString()})
      : route.abort()
  );
  await alone.goto('https://alone.example/');
  await expectSong(alone, ['hel', 'lo']);
  await alone.close();
});

test('an app with the singing head of before has the singer, wired as it was [chimera-singer]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(
    app(
      node('mm-melody-notes', 'tune', 0, 0, 'notes="C4 D4"'),
      node('mm-audio-head', 'head', 500, 0, 'lyrics="hei vaan" language="fi" turn="10"', 360, 410),
      node('mm-audio-out', 'out', 1000, 0),
      wire('tune', 'melody', 'head', 'melody'),
      wire('head', 'audio', 'out', 'audio')
    )
  );
  await expect.poll(() => editor.statuses()).toEqual(['connected', 'connected']);
  await expect(page.locator('chimera-singer chimera-lyrics')).toHaveJSProperty('values.language', 'Finnish');
  await expectSong(page, ['hei', 'vaan']);
});
