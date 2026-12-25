import type {Page} from '@playwright/test';
import {codeText, expect, test, writeCode} from './editor.ts';

// Apps come from anyone, and this origin may hold a GitHub token. Everything
// here tries to run code with it; `steal` is what that code would do.
const steal = 'window.top.stolen = 1';
const stolen = (page: Page) => page.evaluate(() => (window as any).stolen);
const evil = `<script type="text/mm-source" data-tag="my-evil">
import {MmElement} from '../mm-element.js';
${steal};
export class MyEvil extends MmElement { static info = {title: 'evil', description: 'x'}; }
MyEvil.define('my-evil');
</script><my-evil id="e"></my-evil>`;
const html = (inner: string) => `<mm-graph data-title="Test">${inner}</mm-graph>`;

test('markup runs no code by itself [trust] [export-reopen]', async ({editor}) => {
  const {page} = editor;
  await editor.openText(
    html(`<mm-ui-text id="b" tabindex="0" autofocus onclick="${steal}" onfocus="${steal}"></mm-ui-text>
      <button id="c" form="x" formaction="javascript:${steal}">c</button>
      <img src="x" onerror="${steal}"><script>${steal}</script>`)
  );
  await page.locator('#b').click();
  await page.locator('#c').click();
  expect(await page.locator('#b').getAttribute('onclick')).toBeNull();
  expect(await stolen(page)).toBeUndefined();
});

test('neither does JSON from 2012 [trust] [import-json]', async ({editor}) => {
  const {page} = editor;
  const state = {
    tabindex: '0',
    autofocus: 'true',
    onfocus: steal,
    onclick: steal,
    style: 'position:fixed',
    label: 'ok',
  };
  await editor.openText(
    JSON.stringify({info: {}, nodes: [{id: 1, src: 'meemoo:ui/button', state}], edges: []})
  );
  await page.locator('#button').click();
  await expect(page.locator('#button')).toHaveAttribute('label', 'ok');
  expect(await page.locator('#button').getAttribute('onfocus')).toBeNull();
  expect(await stolen(page)).toBeUndefined();
});

test('a page node only loads pages, and no camera comes with them [trust] [iframe]', async ({editor}) => {
  const {page} = editor;
  await editor.openText(
    html(`<mm-iframe id="a" src="javascript:${steal}"></mm-iframe>
      <mm-iframe id="b" src="/img/meemoo-icon-48.png"></mm-iframe>`)
  );
  await (await editor.control('a', 'reload the page')).click();
  await page.waitForTimeout(200);
  expect(await stolen(page)).toBeUndefined();
  const frame = page.locator('#b iframe');
  expect(await frame.getAttribute('allow')).toBeNull();
  expect(await frame.getAttribute('sandbox')).not.toContain('allow-same-origin');
});

test('code in an app waits for a yes, whatever else you do with the app [trust] [node-code]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.openText(html(evil));
  await expect(page.getByRole('button', {name: 'run it'})).toBeVisible();

  // Editing another part of it is not a yes
  const panel = await editor.openPanel('source');
  await expect.poll(() => codeText(page)).toContain('data-title');
  await writeCode(page, (text) => text.replace('data-title="Test"', 'data-title="Mine"'));
  await panel.getByRole('button', {name: 'apply changes'}).click();
  await expect.poll(() => codeText(page)).toContain('Mine');
  await expect(page.getByRole('button', {name: 'run it'})).toBeVisible();

  // Nor is running it as a page, which would have this origin
  const popups: unknown[] = [];
  page.on('popup', (popup) => popups.push(popup));
  await panel.getByRole('button', {name: 'run as page'}).click();
  await expect(page.getByRole('status')).toContainText('my-evil');
  expect(popups).toEqual([]);
  expect(await stolen(page)).toBeUndefined();

  await page.getByRole('button', {name: 'run it'}).click();
  await expect.poll(() => stolen(page)).toBe(1);
});

test('a node of yours does not bring along one you have not agreed to [trust] [node-code]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.openText(html(`${evil}<mm-image-circle id="circle"></mm-image-circle>`));
  await (await editor.control('circle', 'code of circle')).click();
  await expect(page.locator('.cm-content')).toContainText('MmImageCircle');
  await writeCode(page, (text) => `import {MyEvil} from './my-evil.js';\n${text}`);
  await page.getByRole('button', {name: 'make it my own'}).click();
  await expect(page.locator('.menu-source').getByRole('alert')).toContainText('my-evil');
  expect(await stolen(page)).toBeUndefined();
});

test('an element from another site loads only with consent [trust] [element-from-url]', async ({editor}) => {
  const {page} = editor;
  await page.route('https://elements.example/**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      headers: {'access-control-allow-origin': '*'},
      body: `customElements.define('x-thing', class extends HTMLElement {
        connectedCallback() { this.textContent = 'it runs'; }
        static mmManifest() { return {members: [{kind: 'field', name: 'size', type: {text: 'number'}}], events: []}; }
      });`,
    })
  );
  const questions: string[] = [];
  let answer = false;
  page.on('dialog', (dialog) => {
    questions.push(dialog.message());
    return answer ? dialog.accept() : dialog.dismiss();
  });
  const open = async () => {
    await page.goto('about:blank');
    await editor.openText(
      html('<x-thing id="t" data-module="https://elements.example/x-thing.js"></x-thing>')
    );
  };
  await open();
  await expect.poll(() => questions.length).toBe(1);
  expect(questions[0]).toContain('https://elements.example');
  await expect(page.locator('#t')).toHaveText('');

  answer = true;
  await open();
  await expect(page.locator('#t')).toHaveText('it runs');
  await expect(page.locator('[data-node=t][data-port=size]')).toBeVisible();

  // Asked once per site
  await open();
  await expect(page.locator('#t')).toHaveText('it runs');
  expect(questions.length).toBe(2);
});

test('a login only counts if it was asked for here [trust] [gist]', async ({editor}) => {
  const {page} = editor;
  await page.goto('/?token=someone-elses#new');
  await expect(page.locator('.canvas')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('meemoo_gist_token'))).toBeNull();
});

test('a broken app still opens [trust] [export-reopen]', async ({editor}) => {
  await editor.openText(
    html(`<mm-group id="g" label="empty" collapsed></mm-group>
      <mm-wire from="nobody" out="x" to="dot" in="r"></mm-wire><mm-image-circle id="dot"></mm-image-circle>`)
  );
  await expect(editor.box('dot')).toBeVisible();
  await expect(editor.page.locator('.loose')).toHaveCount(1);
});
