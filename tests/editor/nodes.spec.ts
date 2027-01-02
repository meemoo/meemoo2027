import {app, expect, node, pair, redPng, test, wire} from './editor.ts';
import {expectHum, humAddress, serveElsewhere} from '../elsewhere.ts';

const three = app(
  node('mm-ui-button', 'a', 0, 0, '', 160, 50),
  node('mm-ui-button', 'b', 450, 0, '', 160, 50),
  node('mm-ui-button', 'c', 0, 300, '', 160, 50)
);

test('nodes come from the library by click, drag, search or address [node-add]', async ({editor}) => {
  const {page} = editor;
  await editor.open();
  const png = await redPng(page);
  await page.route('https://pictures.example/red.png', (route) =>
    route.fulfill({
      body: png,
      contentType: 'image/png',
      headers: {'Access-Control-Allow-Origin': '*'},
    })
  );
  const library = await editor.openPanel('library');
  const search = library.getByRole('textbox', {name: 'search or url'});
  await library.getByRole('button', {name: 'paint', exact: true}).click();
  await expect(editor.box('paint')).toBeVisible();
  await search.fill('circle');
  await editor.drag(library.getByRole('button', {name: 'circle', exact: true}), {x: 300, y: 650});
  await expect(editor.box('circle')).toBeVisible();
  const dropped = (await editor.box('circle').locator('mm-image-circle').boundingBox())!;
  expect(Math.abs(dropped.x - 300) + Math.abs(dropped.y - 650)).toBeLessThan(6);
  await search.fill('relay');
  await search.press('Enter');
  await expect(editor.box('relay')).toBeVisible();
  await search.fill('https://pictures.example/red.png');
  await search.press('Enter');
  await expect(editor.box('in').locator('canvas.mm-canvas')).toHaveJSProperty('width', 40);
  await expect(editor.nodes()).toHaveCount(4);
});

test('a double-click on the canvas searches and adds there [node-quick-add]', async ({editor}) => {
  await editor.open();
  await editor.closePanel();
  await editor.addNode('hslider', 300, 300);
  await expect(editor.box('hslider').getByRole('slider')).toBeVisible();
  await editor.page.mouse.dblclick(700, 700);
  await editor.page.keyboard.press('Escape');
  await expect(editor.page.getByRole('textbox', {name: 'add a node'})).toBeHidden();
  await expect(editor.nodes()).toHaveCount(1);
});

test('an element from another site is added by its address [element-from-url]', async ({editor}) => {
  const {page} = editor;
  const module = `customElements.define('my-hello', class extends HTMLElement {
    static inputs = {name: {type: 'string'}};
    static outputs = {};
    connectedCallback() { this.textContent = 'hello from elsewhere'; }
  });`;
  await page.route('https://elements.example/*', (route) =>
    route.fulfill({
      body: module,
      contentType: 'text/javascript',
      headers: {'Access-Control-Allow-Origin': '*'},
    })
  );
  await editor.open();
  const library = await editor.openPanel('library');
  await library.getByRole('textbox', {name: 'search or url'}).fill('https://elements.example/my-hello.js');
  await page.keyboard.press('Enter');
  await expect(page.locator('my-hello')).toHaveText('hello from elsewhere');
});

test('one that builds on ours has our base, and a saved page has all of it inside [element-from-url] [export-html]', async ({
  editor,
  browser,
}) => {
  const {page} = editor;
  const asked = await serveElsewhere(editor.shell);
  await editor.load(
    app(
      node('x-hum', 'hum', 0, 0, `data-module="${humAddress}"`),
      node('mm-audio-out', 'out', 400, 0),
      wire('hum', 'audio', 'out', 'audio')
    )
  );
  await expectHum(page);
  expect(asked.sort()).toEqual(['elements/nodes/x-hum.js', 'elements/x/pitch.js']);

  const panel = await editor.openPanel('app');
  const {data} = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  const html = data.toString();
  expect(html.match(/class MmSoundElement\b/g)).toHaveLength(1);
  const alone = await browser.newPage();
  await alone.route('**/*', (route) =>
    route.request().url() === 'https://alone.example/'
      ? route.fulfill({contentType: 'text/html', body: html})
      : route.abort()
  );
  await alone.goto('https://alone.example/');
  await expectHum(alone);
  await alone.close();
});

test('nodes move by dragging, several at once, and with arrow keys [node-move]', async ({editor}) => {
  const {page} = editor;
  await editor.load(three);
  const first = await editor.place('a');
  const a = await editor.center(editor.title('a'));
  await editor.drag(a, {x: a.x + 100, y: a.y + 60});
  await expect.poll(() => editor.place('a')).toMatchObject({x: first.x + 100, y: first.y + 60});
  const moved = await editor.place('a');
  const b = await editor.place('b');
  await editor.select('b', {modifiers: ['Shift']});
  const at = await editor.center(editor.title('b'));
  await editor.drag(at, {x: at.x, y: at.y + 100});
  const after = await editor.place('a');
  expect(after.y).toBeGreaterThan(moved.y + 50);
  expect(after.y - moved.y).toBe((await editor.place('b')).y - b.y);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  expect(await editor.place('a')).toMatchObject({
    x: after.x + 1,
    y: after.y + 10,
  });
});

test('a node is resized by its corner [node-resize]', async ({editor}) => {
  await editor.load(three);
  const before = await editor.place('a');
  const handle = await editor.center(editor.box('a').locator('.resize'));
  await editor.drag(handle, {x: handle.x + 80, y: handle.y + 50});
  await expect.poll(async () => (await editor.place('a')).w).toBeGreaterThan(before.w + 40);
  expect((await editor.place('a')).h).toBeGreaterThan(before.h + 20);
});

test('a node with nothing to show is only its title and ports [node-bare]', async ({editor}) => {
  await editor.load(
    app(
      node('mm-audio-osc', 'osc', 0, 0, '', 120, 90),
      node('mm-audio-reverb', 'room', 400, 0, '', 300, 200),
      node('mm-audio-synth', 'synth', 800, 0, '', 140, 30),
      wire('osc', 'audio', 'room', 'audio')
    )
  );
  const room = editor.box('room');
  await expect(room.locator('.node-content')).toBeHidden();
  await expect(room.locator('.resize')).toHaveCount(0);
  await expect(editor.box('synth').locator('.node-content')).toBeVisible();
  // The output follows the last input, and its wire with it
  const place = async (side: 'in' | 'out', name: string) =>
    (await editor.port('room', side, name).boundingBox())!;
  const [mix, audio] = [await place('in', 'mix'), await place('out', 'audio')];
  expect(audio.y - mix.y - mix.height).toBeLessThan(15);
  await expect.poll(() => editor.statuses()).toEqual(['connected']);
});

test('every sound in the library has a drawing [library-icons]', async ({editor}) => {
  const {page} = editor;
  await editor.open();
  const library = await editor.openPanel('library');
  await library.getByText('sound', {exact: true}).click();
  const icons = library.locator('details[open] .module-icon');
  await expect(icons).toHaveCount(10);
  const urls = await icons.evaluateAll((all) =>
    all.map((icon) => getComputedStyle(icon).backgroundImage.slice(5, -2))
  );
  expect(new Set(urls).size).toBe(10);
  for (const url of urls) {
    expect(url).toMatch(/\.svg$/);
    expect((await page.request.get(url)).headers()['content-type']).toContain('image/svg+xml');
  }
});

test('removing a node takes its wires along [node-remove]', async ({editor}) => {
  await editor.load(app(...pair, wire('hslider', 'value', 'circle', 'r'), node('mm-ui-button', 'a', 0, 400)));
  await expect(editor.page.getByRole('button', {name: 'remove circle'})).toHaveCount(0);
  await (await editor.control('circle', 'remove circle')).click();
  await expect(editor.nodes()).toHaveCount(2);
  await expect(editor.wires()).toHaveCount(0);
  await expect(editor.page.locator('mm-image-circle')).toHaveCount(0);
  await editor.select('a');
  await editor.page.keyboard.press('Backspace');
  await expect(editor.nodes()).toHaveCount(1);
});

test('nodes are selected by click, shift-click, marquee and select all [node-select]', async ({editor}) => {
  const {page} = editor;
  await editor.load(three);
  await editor.select('a');
  expect(await editor.selected()).toEqual(['a']);
  await editor.select('b', {modifiers: ['Shift']});
  expect(await editor.selected()).toEqual(['a', 'b']);
  await editor.select('a', {modifiers: ['Shift']});
  expect(await editor.selected()).toEqual(['b']);
  await page.keyboard.press('Control+a');
  expect(await editor.selected()).toEqual(['a', 'b', 'c']);
  await page.keyboard.press('Escape');
  expect(await editor.selected()).toEqual([]);
  // A rectangle over the left column
  const c = (await editor.box('c').boundingBox())!;
  const a = (await editor.box('a').boundingBox())!;
  await editor.drag({x: c.x + c.width + 100, y: c.y + c.height + 40}, {x: a.x + 10, y: a.y + 10});
  expect(await editor.selected()).toEqual(['a', 'c']);
});

test('the canvas pans and zooms, and shows all again [canvas-pan-zoom]', async ({editor}) => {
  const {page} = editor;
  await editor.load(three);
  const at = () =>
    editor
      .box('a')
      .boundingBox()
      .then((b) => b!);
  const start = await at();
  await page.mouse.move(700, 700);
  await page.mouse.wheel(60, 90);
  await expect.poll(async () => Math.round((await at()).x - start.x)).toBe(-60);
  expect(Math.round((await at()).y - start.y)).toBe(-90);
  await page.keyboard.down('Space');
  await editor.drag({x: 700, y: 700}, {x: 760, y: 790});
  await page.keyboard.up('Space');
  await expect.poll(async () => Math.round((await at()).x)).toBe(Math.round(start.x));
  await page.mouse.move(700, 700);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 50);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await at()).width).toBeLessThan(start.width * 0.8);
  await page.mouse.wheel(3000, 3000);
  await expect(editor.box('a')).not.toBeInViewport();
  await page.keyboard.press('f');
  await expect(editor.box('a')).toBeInViewport();
  await expect(editor.box('c')).toBeInViewport();
  const view = await editor.openPanel('view');
  await view.getByRole('button', {name: 'zoom in'}).click();
  await expect(view.getByRole('button', {name: '125%'})).toBeVisible();
  await view.getByRole('button', {name: '125%'}).click();
  await expect(view.getByRole('button', {name: '100%'})).toBeVisible();
});

/** Too large to show at full size. */
const large = [node('mm-ui-button', 'near', 0, 0), node('mm-ui-button', 'far', 2400, 1900)];

test('a large app shows whole at first, and so does a box [canvas-pan-zoom]', async ({editor}) => {
  const {page} = editor;
  const showsAll = async () => {
    await expect(editor.box('near')).toBeInViewport({ratio: 0.99});
    await expect(editor.box('far')).toBeInViewport({ratio: 0.99});
  };
  await editor.openText(app(...large));
  await showsAll();
  await editor.openText(app(`<mm-group id="box" label="box" collapsed>${large.join('')}</mm-group>`));
  await page.getByRole('button', {name: 'go into box'}).click();
  await showsAll();
});

test('Shift 1 shows all, on any keyboard, but not while typing [canvas-pan-zoom]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(...large));
  const far = editor.box('far');
  const away = async () => {
    await page.mouse.move(700, 700);
    await page.mouse.wheel(3000, 3000);
    await expect(far).not.toBeInViewport();
  };
  await away();
  await page.keyboard.press('Shift+Digit1');
  await expect(far).toBeInViewport({ratio: 0.99});
  // A French one types a 1 with Shift
  await away();
  await page.evaluate(() =>
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {key: '1', code: 'Digit1', shiftKey: true, bubbles: true})
    )
  );
  await expect(far).toBeInViewport({ratio: 0.99});
  await away();
  const search = (await editor.openPanel('library')).getByRole('textbox', {name: 'search or url'});
  await search.press('Shift+Digit1');
  await expect(search).toHaveValue('!');
  await expect(far).not.toBeInViewport();
});

test('undo and redo, by keys and buttons [undo]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(...pair));
  await editor.dragWire(['hslider', 'out', 'value'], ['circle', 'in', 'r']);
  await editor.select('circle');
  await page.keyboard.press('Delete');
  await expect(editor.nodes()).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(editor.nodes()).toHaveCount(2);
  await expect.poll(() => editor.statuses()).toEqual(['connected']);
  await page.keyboard.press('Control+z');
  await expect(editor.wires()).toHaveCount(0);
  await page.keyboard.press('Control+Shift+Z');
  await expect(editor.wires()).toHaveCount(1);
  await page.keyboard.press('Control+y');
  await expect(editor.nodes()).toHaveCount(1);
  const view = await editor.openPanel('view');
  await view.getByRole('button', {name: 'undo'}).click();
  await expect(editor.nodes()).toHaveCount(2);
  await view.getByRole('button', {name: 'redo'}).click();
  await expect(editor.nodes()).toHaveCount(1);
});

test('copy, cut, paste and duplicate, as HTML [clipboard]', async ({editor, context}) => {
  const {page} = editor;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await editor.load(app(...pair, wire('hslider', 'value', 'circle', 'r')));
  const clipboard = () => editor.shell.evaluate(() => navigator.clipboard.readText());
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+c');
  await expect.poll(clipboard).toContain('<mm-ui-hslider id="hslider"');
  expect(await clipboard()).toContain('<mm-wire from="hslider" out="value" to="circle" in="r"');
  await page.keyboard.press('Control+v');
  await expect(editor.nodes()).toHaveCount(4);
  await expect.poll(() => editor.links()).toContain('hslider-2.value>circle-2.r');
  await page.keyboard.press('Control+x');
  await expect(editor.nodes()).toHaveCount(2);
  await page.keyboard.press('Control+v');
  await expect(editor.nodes()).toHaveCount(4);
  await editor.select('circle');
  await page.keyboard.press('Control+d');
  await expect(editor.nodes()).toHaveCount(5);
  // Markup from anywhere pastes too
  await page.evaluate(() =>
    navigator.clipboard.writeText('<mm-graph><mm-ui-button id="far"></mm-ui-button></mm-graph>')
  );
  await page.keyboard.press('Control+v');
  await expect(editor.box('far')).toBeVisible();
});

test('leaving with unsaved changes warns [unsaved-warning]', async ({editor}) => {
  const {page} = editor;
  const asked: string[] = [];
  page.on('dialog', (dialog) => {
    asked.push(dialog.type());
    dialog.accept();
  });
  await editor.open();
  await page.reload();
  await editor.load(app(...pair));
  await page.reload();
  expect(asked).toEqual([]);
  await editor.load(app(...pair));
  await editor.select('circle');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => editor.shell.evaluate(() => window.onbeforeunload !== null)).toBe(true);
  await page.reload();
  expect(asked).toEqual(['beforeunload']);
});

test('a double-click on the name renames a node, wires and all [node-rename]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(...pair, wire('hslider', 'value', 'circle', 'r')));
  const name = page.getByRole('textbox', {name: 'node name'});
  await editor.title('circle').dblclick();
  // Still there a few frames later, and nothing else opened
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))
      )
  );
  await expect(page.getByRole('textbox', {name: 'add a node'})).toHaveCount(0);
  await expect(name).toBeFocused();
  await name.fill('big dot');
  await name.press('Enter');
  await expect(editor.title('big-dot')).toHaveText('big-dot');
  await expect.poll(() => editor.links()).toEqual(['hslider.value>big-dot.r']);
  await expect.poll(() => editor.statuses()).toEqual(['connected']);
  await editor.title('big-dot').dblclick();
  await name.fill('hslider');
  await name.press('Enter');
  await expect(page.getByRole('status')).toContainText('already');
  await editor.title('big-dot').dblclick();
  await name.fill('other');
  await name.press('Escape');
  await expect(editor.box('big-dot')).toBeVisible();
  await page.keyboard.press('Control+z');
  await expect(editor.box('circle')).toBeVisible();
});

test("a node's source opens beside it [node-view-source]", async ({editor}) => {
  await editor.load(app(node('mm-image-circle', 'circle', 0, 0)));
  await (await editor.control('circle', 'code of circle')).click();
  await expect(editor.page.locator('.cm-content')).toContainText(
    'class MmImageCircle extends MmImageElement'
  );
  // Not under the panel
  const canvas = (await editor.page.locator('.canvas').boundingBox())!;
  await expect
    .poll(async () => {
      const box = (await editor.box('circle').boundingBox())!;
      return box.x >= canvas.x && box.x + box.width <= canvas.x + canvas.width;
    })
    .toBe(true);
});
