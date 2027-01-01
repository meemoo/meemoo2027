// The lid and the wiring are two looks at the same running elements. Also run
// in Firefox and WebKit: see playwright.config.ts.
import {writeFile} from 'node:fs/promises';
import type {Locator, Page} from '@playwright/test';
import {drawnCamera} from './drawnCamera.ts';
import {app, codeText, Editor, expect, node, test, wire} from './editor.ts';

const css = `body { background: rgb(1, 2, 3); }
mm-graph { gap: 30px; }
#shoot { width: 90px; height: 90px; }
#shoot button { border-radius: 50%; color: rgb(9, 8, 7); }`;
const film = app(
  `<style>${css}</style>`,
  node('mm-camera', 'cam', 0, 0, 'resolution="80x60"', 300, 460),
  node('mm-ui-button', 'shoot', -400, 0, 'label="shoot"', 160, 50),
  node('mm-animation', 'film', 500, 0, '', 260, 300),
  wire('shoot', 'bang', 'cam', 'send'),
  wire('cam', 'image', 'film', 'push')
);

async function openFilm(editor: Editor) {
  await drawnCamera(editor.page);
  await editor.load(film);
  const {page} = editor;
  await page.evaluate(async () => {
    await Promise.all(['mm-camera', 'mm-animation'].map((tag) => customElements.whenDefined(tag)));
    const element = (id: string) => document.getElementById(id) as any;
    (window as any).before = {cam: element('cam'), film: element('film')};
    element('cam').start();
  });
  await expect.poll(() => running(page)).toMatchObject({started: 1, plays: true});
  // They are larger now that their modules are here
  await page.keyboard.press('f');
}

/** What must not change, whatever the view or the group. */
const running = (page: Page) =>
  page.evaluate(async () => {
    const {before, camera} = window as any;
    const cam = document.getElementById('cam') as any;
    const film = document.getElementById('film') as any;
    const {video} = cam.graph.node('source');
    const from = video.currentTime;
    await new Promise((done) => setTimeout(done, 250));
    return {
      same: cam === before.cam && film === before.film,
      started: camera.started,
      plays: video.currentTime > from,
      frames: film.retained('animation').length,
    };
  });

const takeOff = (editor: Editor) => editor.page.getByRole('link', {name: 'take the lid off', exact: true});
const putOn = (editor: Editor) => editor.page.getByRole('button', {name: 'put the lid on', exact: true});

test('the lid and the wiring show the same running camera [lid]', async ({editor}) => {
  const {page} = editor;
  await openFilm(editor);
  const shoot = page.locator('#shoot button');
  await shoot.click();
  await expect.poll(() => running(page)).toEqual({same: true, started: 1, plays: true, frames: 1});

  await putOn(editor).click();
  await expect(page.locator('.node-title').first()).toBeHidden();
  await expect(page.locator('.wires')).toHaveCount(0);
  await expect(shoot).toBeVisible();
  await shoot.click();
  expect(await running(page)).toEqual({same: true, started: 1, plays: true, frames: 2});

  await takeOff(editor).click();
  await expect(editor.title('cam')).toBeVisible();
  await expect.poll(() => editor.statuses()).toEqual(['connected', 'connected']);
  await shoot.click();
  expect(await running(page)).toEqual({same: true, started: 1, plays: true, frames: 3});
});

test('a group is nested in the page, and what goes into it runs on [lid] [group-make]', async ({
  editor,
  browserName,
}) => {
  const {page} = editor;
  await openFilm(editor);
  await page.locator('#shoot button').click();
  const nested = () => page.locator('mm-group #cam').count();
  expect(await nested()).toBe(0);
  await editor.select('cam');
  await editor.select('film', {modifiers: ['Shift']});
  await page.keyboard.press('ControlOrMeta+g');
  await expect.poll(nested).toBe(1);
  // Safari has no moveBefore(): there the camera starts again, and the frames stay
  const moved = browserName === 'webkit' ? 2 : 1;
  await expect.poll(() => running(page)).toEqual({same: true, started: moved, plays: true, frames: 1});
  await expect.poll(() => editor.statuses()).toEqual(['connected', 'connected']);

  // A group in a group
  await editor.select('shoot');
  await page.locator('.group-title').click({modifiers: ['Shift'], position: {x: 200, y: 10}});
  await page.keyboard.press('ControlOrMeta+g');
  await expect(page.locator('mm-group mm-group #cam')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(nested).toBe(0);
  await expect(page.locator('mm-group')).toHaveCount(0);
  await page.locator('#shoot button').click();
  await expect.poll(() => running(page)).toMatchObject({same: true, plays: true, frames: 2});
});

test("on the lid the app's style rules, and the theme does not [lid] [app-style]", async ({editor}) => {
  const {page} = editor;
  await page.addInitScript(() => localStorage.setItem('meemoo.theme', 'blender'));
  await editor.load(film);
  const button = page.locator('#shoot button');
  // The page of the app, on its lid
  const canvas = page.locator('.world');
  await expect(button).toHaveCSS('background-color', 'rgb(84, 84, 84)');
  await putOn(editor).click();
  await expect(canvas).toHaveCSS('background-color', 'rgb(1, 2, 3)');
  await expect(button).toHaveCSS('border-radius', '50%');
  await expect(button).toHaveCSS('color', 'rgb(9, 8, 7)');
  await expect(button).not.toHaveCSS('background-color', 'rgb(84, 84, 84)');
  // One below the other, with the app's own gap between them
  const [cam, shoot] = [
    (await page.locator('#cam').boundingBox())!,
    (await page.locator('#shoot').boundingBox())!,
  ];
  expect(shoot.x).toBe(cam.x);
  expect(shoot.y).toBeCloseTo(cam.y + cam.height + 30, 0);
  expect([shoot.width, shoot.height]).toEqual([90, 90]);
  // The editor's own panels keep theirs
  const panel = await editor.openPanel('view');
  await expect(panel.getByRole('button', {name: 'undo'})).toHaveCSS('background-color', 'rgb(84, 84, 84)');
  await takeOff(editor).click();
  await expect(canvas).not.toHaveCSS('background-color', 'rgb(1, 2, 3)');
  await expect(button).toHaveCSS('background-color', 'rgb(84, 84, 84)');
});

test('with the lid on, keys and presses do not change the wiring [lid]', async ({editor}) => {
  const {page} = editor;
  await editor.load(film);
  await editor.select('film');
  await page.keyboard.press('b');
  await expect(takeOff(editor)).toBeVisible();
  await page.locator('#film').click({position: {x: 5, y: 5}});
  await page.keyboard.press('Delete');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('b');
  await expect(putOn(editor)).toBeVisible();
  await expect(editor.nodes()).toHaveCount(3);
  await expect(page.locator('.node.selected')).toHaveCount(0);
});

/** Ids of what shows, from top to bottom. */
const shown = (page: Page) =>
  page.locator('mm-graph').evaluate((graph) =>
    [...graph.querySelectorAll('[id]')]
      .filter((element) => /^(mm|my)-/.test(element.localName) && element.getClientRects().length)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map((element) => element.id)
  );
const inPage = async (editor: Editor, browser: import('@playwright/test').Browser) => {
  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  const page = await browser.newPage();
  await page.setContent(data.toString());
  await page.waitForFunction(() => customElements.get('mm-graph'));
  return {page, html: data.toString()};
};
const boxes = `<mm-graph layout="lid" data-title="Test">
  <mm-ui-button id="go" lid label="go" data-at="0,0" data-size="160,50"></mm-ui-button>
  <mm-group id="machine" label="machine" lid>
    <style>@scope {
:scope { background: rgb(1, 1, 1); }
mm-image-circle { opacity: 0.5; }
}</style>
    <mm-ui-hslider id="size" lid value="40" max="100" data-at="300,0" data-size="220,50"></mm-ui-hslider>
    <mm-image-circle id="inner" lid data-at="600,0" data-size="200,150"></mm-image-circle>
    <mm-util-relay id="wheel" data-at="300,300" data-size="160,30"></mm-util-relay>
  </mm-group>
  <mm-image-circle id="outer" lid data-at="900,0" data-size="200,150"></mm-image-circle>
  <mm-wire from="size" out="value" to="outer" in="r"></mm-wire>
</mm-graph>`;

test('each box says what is on its lid, here and in the saved page [lid] [export-html]', async ({
  editor,
  browser,
}) => {
  const {page} = editor;
  await editor.load(boxes);
  const onLid = (id: string) => page.getByRole('button', {name: `${id} on the lid`, exact: true});
  await expect(onLid('size')).toHaveAttribute('aria-pressed', 'true');
  await expect(onLid('wheel')).toHaveAttribute('aria-pressed', 'false');
  await onLid('inner').click();
  await putOn(editor).click();
  await expect.poll(() => shown(page)).toEqual(['go', 'machine', 'size', 'outer']);
  // What is off the lid works on
  await page.getByRole('slider').fill('77');
  await expect(page.locator('#outer')).toHaveJSProperty('values.r', 77);
  const saved = await inPage(editor, browser);
  await expect.poll(() => shown(saved.page)).toEqual(['go', 'machine', 'size', 'outer']);
  expect(saved.html).toMatch(/<mm-image-circle id="inner" data-at/);
  await saved.page.close();

  // A box off the lid takes all along that is in it, and is collapsed or not as before
  await takeOff(editor).click();
  await onLid('machine').click();
  await page.getByRole('button', {name: 'put the lid on machine'}).click();
  await expect(onLid('machine')).toHaveAttribute('aria-pressed', 'false');
  await onLid('machine').click();
  await putOn(editor).click();
  await expect.poll(() => shown(page)).toEqual(['go', 'machine', 'size', 'outer']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => shown(page)).toEqual(['go', 'outer']);
});

test('the style of a box stays in it, here and in the saved page [lid] [app-style]', async ({
  editor,
  browser,
}) => {
  const {page} = editor;
  await editor.load(boxes);
  const looks = (at: Page) =>
    at.locator('mm-graph').evaluate((graph) => {
      const of = (id: string) => getComputedStyle(graph.querySelector('#' + id)!);
      return [of('machine').backgroundColor, of('inner').opacity, of('outer').opacity, of('size').color];
    });
  const panel = await editor.openPanel('source');
  await panel.getByRole('combobox', {name: 'file'}).selectOption({label: 'machine (style.css)'});
  await expect.poll(() => codeText(page)).toContain('opacity: 0.5');
  await page.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText(' #size, #outer { color: rgb(7, 7, 7); }');
  await panel.getByRole('button', {name: 'apply changes'}).click();
  await panel.getByRole('button', {name: 'show the lid'}).click();
  const styled = ['rgb(1, 1, 1)', '0.5', '1', 'rgb(7, 7, 7)'];
  await expect.poll(() => looks(page)).toEqual(styled);
  await expect(page.locator('#outer')).not.toHaveCSS('color', 'rgb(7, 7, 7)');
  const saved = await inPage(editor, browser);
  await expect.poll(() => looks(saved.page)).toEqual(styled);
  await saved.page.close();
  // The file opens again as it was, and names stay together
  await editor.load(saved.html);
  await editor.title('inner').dblclick();
  await page.getByRole('textbox', {name: 'node name'}).fill('eye');
  await page.keyboard.press('Enter');
  await editor.title('size').dblclick();
  await page.getByRole('textbox', {name: 'node name'}).fill('width');
  await page.keyboard.press('Enter');
  await editor.openPanel('source');
  await expect.poll(() => codeText(page)).toContain('#width, #outer { color');
});

test('apps from before there were lids show what they did [lid] [export-reopen]', async ({editor}) => {
  const {page} = editor;
  await editor.load(
    boxes
      .replace(' layout="lid"', ' layout="canvas"')
      .replaceAll(' lid', '')
      .replace('label="machine"', 'label="machine" collapsed')
  );
  await putOn(editor).click();
  await expect.poll(() => shown(page)).toEqual(['go', 'outer']);
});

test('the screw of a saved page opens it in the editor [viewsource]', async ({editor, context}) => {
  await editor.load(boxes);
  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  const page = await context.newPage();
  // On a disk it has no address for others
  const file = test.info().outputPath('saved.html');
  await writeFile(file, data);
  await page.goto(`file://${file}`);
  const [opened] = await Promise.all([
    context.waitForEvent('page'),
    page.getByRole('link', {name: 'take the lid off'}).click(),
  ]);
  const other = new Editor(opened);
  await expect(other.nodes()).toHaveCount(5);
  await expect.poll(() => other.statuses()).toEqual(['connected']);
  await expect(putOn(other)).toBeVisible();
  expect(await opened.evaluate(() => window.opener)).toBeNull();
  await opened.close();

  // On any site its own address is enough, and the editor takes its place
  const url = 'https://elsewhere.example/a b/app.html?v=1&w=2';
  await context.route('https://elsewhere.example/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers: {'Access-Control-Allow-Origin': '*'},
      body: data.toString(),
    })
  );
  await page.goto(url);
  await page.getByRole('link', {name: 'take the lid off'}).click();
  await expect(page).toHaveURL(/\/view-source\?url=/);
  expect(new URL(page.url()).searchParams.get('url')).toBe(new URL(url).href);
  await expect(new Editor(page).nodes()).toHaveCount(5);
});

test('pointing at the screw shows whose it is, the same in every app and inside the window [viewsource]', async ({
  editor,
}) => {
  const {page} = editor;
  const loud = '<style>mm-graph * { color: red; font-size: 40px; } #screw svg { width: 90px; }</style>';
  await editor.load(
    app(node('mm-viewsource', 'screw', 0, 0, 'lid', 60, 50)).replace(
      '<mm-graph',
      `${loud}<mm-graph layout="lid"`
    )
  );
  const tip = page.locator('mm-viewsource [popover]');
  await expect(tip).toBeHidden();
  // Here it leads nowhere
  await expect(takeOff(editor)).toHaveAttribute('href', '#');
  await takeOff(editor).hover();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('Open to see how it works');
  await expect(tip).toHaveCSS('font-size', '12px');
  await expect(tip.locator('.logo svg')).toHaveCSS('width', '110px');
  await expect(tip).toBeInViewport({ratio: 1});
  await page.mouse.move(700, 600);
  await expect(tip).toBeHidden();
  await takeOff(editor).hover();
  await takeOff(editor).click();
  await expect(tip).toBeHidden();
});

test('without popovers the screw takes the lid off all the same [viewsource]', async ({editor}) => {
  const {page} = editor;
  await page.addInitScript(() => {
    for (const name of ['popover', 'showPopover', 'hidePopover'])
      delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  });
  await page.reload();
  await editor.load(app(node('mm-viewsource', 'screw', 0, 0)).replace('<mm-graph', '<mm-graph layout="lid"'));
  await takeOff(editor).hover();
  await expect(page.getByText('Open to see how it works')).toHaveCount(0);
  await takeOff(editor).click();
  await expect(putOn(editor)).toBeVisible();
});

test('the app says where its screw is, on its lid as in its page, and can not take it away here [lid] [app-style] [viewsource]', async ({
  editor,
}) => {
  const {page} = editor;
  const withCss = (css: string) =>
    app(`<style>${css}</style>`, node('mm-ui-button', 'go', 0, 0, 'lid label="go"', 160, 50));
  const place = async (css: string) => {
    await editor.load(withCss(css));
    await putOn(editor).click();
  };
  const at = async () => {
    const [screw, lid] = [await takeOff(editor).boundingBox(), await page.locator('.world').boundingBox()];
    return {left: screw!.x - lid!.x, right: lid!.x + lid!.width - screw!.x - screw!.width};
  };
  // At the corner of the window by itself, also when the lid scrolls
  await place('#go { height: 3000px; }');
  await expect.poll(async () => (await at()).right).toBeLessThan(20);
  const before = await takeOff(editor).boundingBox();
  await page.locator('.world').evaluate((lid) => lid.scrollTo(0, 500));
  expect(await takeOff(editor).boundingBox()).toEqual(before);
  await place('mm-viewsource { position: absolute; left: 5px; right: auto; }');
  await expect.poll(async () => (await at()).left).toBe(5);
  await place('mm-viewsource { display: none; }');
  await takeOff(editor).focus();
  await page.keyboard.press('Enter');
  await expect(putOn(editor)).toBeVisible();
});

test('the lid takes CSS as it was written, and keeps it in, also when that has a mistake [lid] [app-style]', async ({
  editor,
}) => {
  const {page} = editor;
  const go = page.locator('#go');
  const wear = async (css: string) => {
    await editor.load(
      app(`<style>${css}</style>`, node('mm-ui-button', 'go', 0, 0, 'lid label="go"', 160, 50))
    );
    await putOn(editor).click();
  };
  await wear(`html, body { --ink: rgb(1, 2, 3); }
@media (min-width: 1px) { body #go { border: solid var(--ink); border-width: 0 5px 6px; } }`);
  await expect(go).toHaveCSS('border-width', '0px 5px 6px');
  await expect(go).toHaveCSS('border-style', 'solid');
  await expect(go).toHaveCSS('border-left-color', 'rgb(1, 2, 3)');
  await wear('#go { color: rgb(4, 5, 6); } } x {} .panel-tabs, #go { opacity: 0.5; }');
  await expect(go).toHaveCSS('color', 'rgb(4, 5, 6)');
  await expect(page.locator('.panel-tabs')).toHaveCSS('opacity', '1');
});

test('an app has its screw where it wants, and it is the only one, here and in the saved page [lid] [viewsource]', async ({
  editor,
  context,
}) => {
  const screw = node('mm-viewsource', 'screw', 0, 200, 'lid', 60, 50);
  await editor.load(
    app(
      '<style>#screw { margin-left: 100px; }</style>',
      node('mm-ui-button', 'go', 0, 0, 'lid label="go"', 160, 50),
      `<mm-group id="foot" data-label="foot" lid>${screw}</mm-group>`
    ).replace('<mm-graph', '<mm-graph layout="lid"')
  );
  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  await editor.closePanel();
  await putOn(editor).click();
  await expect(takeOff(editor)).toHaveCount(1);
  await expect(editor.page.locator('#screw')).toHaveCSS('position', 'static');
  await expect(editor.page.locator('#screw')).toHaveCSS('margin-left', '100px');
  await takeOff(editor).click();
  await expect(putOn(editor)).toBeVisible();
  // Off the lid it is none, and the app gets one
  await editor.load(app(node('mm-viewsource', 'screw', 0, 0)).replace('<mm-graph', '<mm-graph layout="lid"'));
  await putOn(editor).click();
  await expect(editor.page.locator('#screw')).toBeHidden();
  await takeOff(editor).click();
  await expect(putOn(editor)).toBeVisible();

  const page = await context.newPage();
  await page.route('https://somewhere.example/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers: {'Access-Control-Allow-Origin': '*'},
      body: data.toString(),
    })
  );
  await page.goto('https://somewhere.example/');
  await expect(page.locator('mm-viewsource')).toHaveCount(1);
  await expect(page.locator('#screw')).toHaveCSS('margin-left', '100px');
  await page.getByRole('link', {name: 'take the lid off'}).click();
  await expect(new Editor(page).nodes()).toHaveCount(2);
});

const screwOf = (editor: Editor, label: string) =>
  editor.page.getByRole('button', {name: `take the lid off ${label}`, exact: true});
const holeOf = (editor: Editor, label: string) =>
  editor.page.getByRole('button', {name: `put the lid on ${label}`, exact: true});

test('a closed box shows its lid, and its screw opens it where it stands [box-open] [group-collapse]', async ({
  editor,
}) => {
  const {page} = editor;
  await page.addInitScript(() => localStorage.setItem('meemoo.theme', 'blender'));
  await editor.load(boxes);
  await expect(editor.title('size')).toBeVisible();
  await page.evaluate(() => ((window as any).slider = document.querySelector('#size')));
  await holeOf(editor, 'machine').click();
  await expect(editor.title('size')).toBeHidden();
  // Only what is on its lid, with its style and not the theme's
  await expect(page.locator('#size input')).toBeVisible();
  await expect(page.locator('#wheel')).toBeHidden();
  await expect(page.locator('#inner')).toHaveCSS('opacity', '0.5');
  await expect(page.locator('#machine')).toHaveCSS('background-color', 'rgb(1, 1, 1)');
  // It lies on the plate, above the screw
  const [plate, lid, screw] = await Promise.all(
    [page.locator('.plate'), page.locator('#machine'), screwOf(editor, 'machine')].map(
      async (item) => (await item.boundingBox())!
    )
  );
  expect(lid.x).toBeCloseTo(plate.x, 0);
  expect(lid.width).toBeCloseTo(plate.width, 0);
  expect(screw.y).toBeGreaterThanOrEqual(lid.y + lid.height);
  // And it works
  await page.locator('#size input').fill('66');
  await expect(page.locator('#outer')).toHaveJSProperty('values.r', 66);
  await page.locator('#inner').click();
  await expect(page.locator('.group-box.selected')).toHaveCount(1);
  await screwOf(editor, 'machine').click();
  await expect(editor.title('wheel')).toBeVisible();
  await expect(page.locator('#machine')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  expect(await page.evaluate(() => (window as any).slider === document.querySelector('#size'))).toBe(true);
});

test('in the list, nodes that were brought forward often stay under the hole of the window [lid] [mobile]', async ({
  editor,
}) => {
  const {page} = editor;
  await page.setViewportSize({width: 390, height: 500});
  await editor.openText(
    app(
      node('mm-image-circle', 'one', 0, 0, '', 200, 400),
      node('mm-image-circle', 'two', 0, 500, '', 200, 400)
    )
  );
  await editor.closePanel();
  await expect(editor.port('two', 'in', 'r')).toBeAttached();
  // Each press brings a node forward
  await page.evaluate(() => {
    const nodes = ['one', 'two'].map((id) => document.querySelector(`.node[data-node="${id}"]`)!);
    for (let i = 0; i < 120; i++)
      for (const type of ['pointerdown', 'pointerup'])
        nodes[i % 2].dispatchEvent(new PointerEvent(type, {bubbles: true, button: 0, pointerId: 1}));
  });
  await expect
    .poll(() => editor.box('two').evaluate((element: HTMLElement) => Number(element.style.zIndex)))
    .toBeGreaterThan(100);
  await page.getByRole('button', {name: 'put the lid on', exact: true}).click({timeout: 3000});
  await expect(page.locator('.canvas.lid')).toBeVisible();
});

test('going into a box shows only that, with its ports at the sides, and a path back [box-inside]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(
    boxes
      .replace('<mm-ui-hslider id="size"', '<mm-group id="core" label="core" lid><mm-ui-hslider id="size"')
      .replace('</mm-ui-hslider>', '</mm-ui-hslider></mm-group>')
      .replace(
        '  </mm-group>\n  <mm-image',
        '  </mm-group>\n  <mm-wire from="go" out="bang" to="inner" in="send"></mm-wire><mm-image'
      )
  );
  const steps = page.getByRole('navigation', {name: 'boxes around this one'}).getByRole('button');
  await page.getByRole('button', {name: 'go into machine'}).click();
  await expect(steps).toHaveText(['Test', 'machine']);
  await expect(editor.title('wheel')).toBeVisible();
  await expect(editor.title('go')).toBeHidden();
  await expect(editor.title('outer')).toBeHidden();
  expect(await editor.bay('in')).toEqual(['send']);
  expect(await editor.bay('out')).toEqual(['value']);
  await expect(editor.wires()).toHaveCount(2);
  await expect.poll(() => editor.statuses()).toEqual(['connected', 'connected']);

  // What is added belongs to the box
  const library = await editor.openPanel('library');
  await library.getByRole('textbox', {name: 'search or url'}).fill('checkbox');
  await library.getByRole('button', {name: 'checkbox', exact: true}).click();
  await editor.closePanel();
  await expect(page.locator('mm-group#machine > .place mm-ui-checkbox')).toHaveCount(1);
  await page.keyboard.press('Escape');

  // Its lid alone, and the lid of what is in it
  await putOn(editor).click();
  await expect.poll(() => shown(page)).toEqual(['machine', 'core', 'size', 'inner', 'checkbox']);
  await takeOff(editor).click();
  await page.getByRole('button', {name: 'go into core'}).click();
  await expect(steps).toHaveText(['Test', 'machine', 'core']);
  await expect(editor.title('inner')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(steps).toHaveText(['Test', 'machine']);
  await steps.first().click();
  await expect(steps).toHaveCount(0);
  await expect(editor.title('go')).toBeVisible();
});

test('a box in the list opens and is gone into the same way [box-inside] [list]', async ({editor}) => {
  const {page} = editor;
  await editor.load(boxes);
  await page.keyboard.press('v');
  await holeOf(editor, 'machine').click();
  await expect(page.locator('#size input')).toBeVisible();
  await page.getByRole('button', {name: 'go into machine'}).click();
  await expect(editor.title('size')).toBeVisible();
  await expect(editor.title('go')).toBeHidden();
  // Its ports are there too: the ins before all else, the outs after
  const at = async (item: Locator) => (await item.boundingBox())!.y;
  expect(await at(page.locator('.bay-in'))).toBeLessThan(await at(editor.box('size')));
  expect(await at(page.locator('.bay-out'))).toBeGreaterThan(await at(editor.box('inner')));
  const path = (await page.getByRole('navigation', {name: 'boxes around this one'}).boundingBox())!;
  const first = (await editor.box('size').boundingBox())!;
  expect(first.y).toBeGreaterThan(path.y + path.height);
});

test('the lid of a node comes off to its code [node-code] [box-open]', async ({editor}) => {
  const {page} = editor;
  await editor.load(boxes);
  await editor.select('outer');
  await screwOf(editor, 'outer').click();
  await expect.poll(() => codeText(page)).toContain("MmImageCircle.define('mm-image-circle')");
  await holeOf(editor, 'outer').click();
  await expect(page.locator('.menu-source')).toHaveCount(0);
});

test('a background that changes slowly shows on a lid that scrolls [lid] [app-style]', async ({editor}) => {
  const {page, shell} = editor;
  await shell.setViewportSize({width: 844, height: 390});
  const css = `body { background: rgb(255, 0, 0); transition: background-color 0.2s; }
body:has(input:checked) { background: rgb(0, 0, 255); }
mm-graph { height: 900px; }`;
  await editor.load(app(`<style>${css}</style>`, node('mm-ui-checkbox', 'go', 0, 0, 'lid', 160, 50)));
  await putOn(editor).click();
  /** As it is on the screen: Chrome knew the color, and painted another. */
  const seen = async () => {
    const picture = await shell.screenshot({clip: {x: 400, y: 300, width: 1, height: 1}});
    return shell.evaluate(async (data) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const context = Object.assign(document.createElement('canvas'), {width: 1, height: 1}).getContext(
        '2d'
      )!;
      context.drawImage(image, 0, 0);
      return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)].join();
    }, picture.toString('base64'));
  };
  await expect.poll(seen).toBe('255,0,0');
  await page.locator('#go input').check();
  await expect.poll(seen).toBe('0,0,255');
  // Whether Chrome went wrong came and went with the time and the size: so this is what keeps it
  // right, while it changes and no longer
  const world = page.locator('.canvas.lid > .world');
  await expect(world).toHaveCSS('background-image', 'none');
  await world.evaluate((lid) => (lid.style.transitionDuration = '60s'));
  await page.locator('#go input').uncheck();
  await expect(world).toHaveCSS('background-image', /linear-gradient/);
  await world.evaluate((lid) => lid.getAnimations().forEach((change) => change.finish()));
  await expect(world).toHaveCSS('background-image', 'none');
  await expect.poll(seen).toBe('255,0,0');
});

test('an app can be as high as the room for its lid [lid] [app-style]', async ({editor}) => {
  const {page, shell} = editor;
  const css = `body { margin: 0; } mm-graph { box-sizing: border-box; min-height: var(--page-height, 100vh); }`;
  await editor.load(app(`<style>${css}</style>`, node('mm-ui-text', 'a', 0, 0, 'lid')));
  await putOn(editor).click();
  const world = page.locator('.canvas.lid > .world');
  const [room, whole] = await world.evaluate((lid) => [lid.clientHeight, lid.scrollHeight]);
  expect(whole).toBe(room);
  await expect(page.locator('mm-graph').first()).toHaveCSS('height', `${room}px`);
  expect(room).toBe(shell.viewportSize()!.height - 44);
});
