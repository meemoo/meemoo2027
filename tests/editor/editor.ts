// A small page object for the editor. Everything goes through the gestures a
// person has: mouse, keyboard, clipboard, file choosers.
import {test as base, expect, type Locator, type Page} from '@playwright/test';
import {serveChimera} from '../chimera.ts';

export type Side = 'in' | 'out';

/** Beside it there may be one with the camera. */
export const editorFrame = 'iframe[title="Meemoo editor"]';

/** A node in markup: tag, id, position, attributes. */
export const node = (tag: string, id: string, x: number, y: number, attrs = '', w = 200, h = 120) =>
  `<${tag} id="${id}" ${attrs} data-at="${x},${y}" data-size="${w},${h}"></${tag}>`;
export const wire = (from: string, out: string, to: string, into: string) =>
  `<mm-wire from="${from}" out="${out}" to="${to}" in="${into}"></mm-wire>`;
export const app = (...parts: string[]) => `<mm-graph data-title="Test">${parts.join('')}</mm-graph>`;

/** A slider and a circle, unwired: the pair most tests play with. */
export const pair = [
  node('mm-ui-hslider', 'hslider', 0, 0, 'min="0" max="100" value="40"', 220, 50),
  node('mm-image-circle', 'circle', 500, 0, '', 200, 180),
];

/** Wires of the app, without those in a box of the library. */
const ownWires = 'mm-wire:not(:is(mm-camera, mm-animation, mm-animation-export, chimera-singer) mm-wire)';

/**
 * The page, with the editor's frame in place of its content: locators and
 * evaluate() reach into the frame, all else is the page's.
 */
function insideFrame(page: Page): Page {
  const frame = async () => {
    await page.locator(editorFrame).waitFor({state: 'attached'});
    const find = () =>
      page
        .frames()
        .find((item) => item.parentFrame() === page.mainFrame() && item.url().includes('run.html'));
    await expect.poll(() => Boolean(find())).toBe(true);
    return find()!;
  };
  return new Proxy(page, {
    get(target, name: keyof Page) {
      if (name === 'locator' || String(name).startsWith('getBy')) {
        const inside: any = page.frameLocator(editorFrame);
        return inside[name].bind(inside);
      }
      if (name === 'evaluate' || name === 'evaluateHandle')
        return async (...args: [any, any]) => ((await frame())[name] as any)(...args);
      const value = target[name];
      return typeof value === 'function' ? (value as any).bind(target) : value;
    },
  });
}

export class Editor {
  /** What a person sees: mouse and keyboard of the page, content of the editor. */
  readonly page: Page;
  /** The page itself: the shell, with the list of apps. */
  readonly shell: Page;
  errors: string[] = [];
  constructor(page: Page) {
    this.shell = page;
    this.page = insideFrame(page);
    this.watch(page);
  }

  /** Errors that a test causes on purpose are taken out, and must be there. */
  expectError(text: string | RegExp) {
    const isIt = (error: string) => (typeof text === 'string' ? error.includes(text) : text.test(error));
    expect(this.errors.some(isIt), `an error with ${text}`).toBe(true);
    this.errors = this.errors.filter((error) => !isIt(error));
  }

  watch(page: Page) {
    page.on('pageerror', (error) => this.errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') this.errors.push(message.text());
    });
  }

  async open(path = '/new') {
    await this.page.goto(path);
    await expect(this.page.locator('.canvas')).toBeVisible();
  }

  /** Opens saved text with the file chooser, closes the menu, and shows it all. */
  async load(text: string, name = 'app.html') {
    await this.openText(text, name);
    await this.settle();
  }

  /** The same without waiting for ports: some nodes may never have any. */
  async openText(text: string, name = 'app.html') {
    if (!this.page.url().startsWith('http')) await this.open();
    await this.openPanel('app');
    await this.page.evaluate(() => void ((window as any).isBefore = true));
    await this.page.locator('input[type=file][accept=".html,.htm,.json"]').setInputFiles({
      name,
      mimeType: name.endsWith('json') ? 'application/json' : 'text/html',
      buffer: Buffer.from(text),
    });
    // Every app gets a frame of its own
    await expect
      .poll(() => this.page.evaluate(() => (window as any).isBefore).catch(() => true), {intervals: [20]})
      .toBeUndefined();
    await expect(this.page.locator('.canvas')).toBeVisible();
  }

  /** Waits for every node's ports, then fits the view once and for all. */
  async settle() {
    // The screw has no ports. Until its module is there a node has only the ports that wires name, and grows after
    await expect(this.page.locator('mm-graph :not(:defined)')).toHaveCount(0);
    await expect(
      this.page.locator('.node[data-node]:not(.bare):visible:not(:has(.port, mm-viewsource))')
    ).toHaveCount(0);
    // A press on the canvas ends the automatic fitting; "f" fits
    await this.page.mouse.click(4, 890);
    await this.page.keyboard.press('f');
  }

  async openPanel(name: 'app' | 'source' | 'library' | 'images' | 'view') {
    const tab = this.page.locator('.panel-tabs button', {
      // With a dot, if something waits in it
      hasText: new RegExp(`^${name}•?$`),
    });
    if ((await tab.getAttribute('aria-expanded')) !== 'true') await tab.click();
    return this.page.locator(`.menu-${name}`);
  }

  async closePanel() {
    const close = this.page.getByRole('button', {name: 'close menu'});
    if (await close.count()) await close.click();
  }

  /** The shell's list of apps, images and login. */
  async apps(): Promise<Locator> {
    const dialog = this.shell.getByRole('dialog', {name: 'your apps'});
    if (await dialog.isVisible()) return dialog;
    const panel = await this.openPanel('app');
    await panel.getByRole('button', {name: 'your apps and examples'}).click();
    return dialog;
  }

  box(id: string): Locator {
    // Inside a definition its tag comes first: "my-camera/start"
    return this.page.locator(`.node:is([data-node="${id}"], [data-node$="/${id}"])`);
  }
  nodes(): Locator {
    return this.page.locator('.node[data-node]');
  }
  title(id: string): Locator {
    return this.box(id).locator('.node-title .node-name');
  }
  /** A button in the title bar, shown by the "controls" toggle. */
  async control(id: string, name: string): Promise<Locator> {
    const toggle = this.page.getByRole('button', {
      name: `controls of ${id}`,
      exact: true,
    });
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    return this.box(id).getByRole('button', {name, exact: true});
  }
  port(id: string, side: Side, name: string): Locator {
    return this.page.locator(
      `.port:is([data-node="${id}"], [data-node$="/${id}"])[data-side="${side}"][data-port="${name}"]`
    );
  }
  /** That of its first wire, if it has several. */
  hole(id: string, side: Side, name: string): Locator {
    return this.port(id, side, name).locator('.hole').first();
  }
  /** The value field of an input. */
  value(id: string, name: string): Locator {
    return this.port(id, 'in', name).locator('.value-text');
  }
  /** Names in the patch bay of the box someone is in, without the place for a new one. */
  async bay(half: Side): Promise<string[]> {
    const fields = this.page.locator(`.bay-${half} input.label`);
    await expect(this.page.locator('.bay').first()).toBeVisible();
    return fields.evaluateAll((all: HTMLInputElement[]) => all.map((field) => field.value));
  }
  /** Where a wire goes in at the patch bay; without a name, for a new port. */
  bayHole(half: Side, name = ''): Locator {
    return this.page.locator(`.bay-${half} .port[data-port="${name}"] .hole`);
  }
  wires(): Locator {
    return this.page.locator('svg.wires:not(.wires-preview) g[data-wire]');
  }

  /** "from.out>to.in" of each wire, "-" for a loose end; as in the saved page. */
  links(): Promise<string[]> {
    return this.page.locator(ownWires).evaluateAll((wires) =>
      wires.map((w) => {
        const end = (node: string, port: string) =>
          w.getAttribute(node) ? `${w.getAttribute(node)}.${w.getAttribute(port)}` : '-';
        return `${end('from', 'out')}>${end('to', 'in')}`;
      })
    );
  }
  statuses(): Promise<string[]> {
    return this.page.locator(ownWires).evaluateAll((wires) => wires.map((w: any) => w.status));
  }

  async center(target: Locator) {
    const box = (await target.boundingBox())!;
    return {x: box.x + box.width / 2, y: box.y + box.height / 2};
  }

  /** Drags with the mouse, in a few steps as a hand would. */
  async drag(from: Locator | {x: number; y: number}, to: Locator | {x: number; y: number}) {
    const a = 'x' in from ? from : await this.center(from);
    await this.page.mouse.move(a.x, a.y);
    await this.page.mouse.down();
    const b = 'x' in to ? to : await this.center(to);
    await this.page.mouse.move(b.x, b.y, {steps: 5});
    await this.page.mouse.up();
  }

  async dragWire(from: [string, Side, string], to: [string, Side, string] | {x: number; y: number}) {
    await this.drag(this.hole(...from), Array.isArray(to) ? this.hole(...to) : to);
  }

  /** Adds a node with the search box on a double-clicked spot. */
  async addNode(name: string, x: number, y: number) {
    await this.page.mouse.dblclick(x, y);
    await this.page.getByRole('textbox', {name: 'add a node'}).fill(name);
    await this.page.keyboard.press('Enter');
  }

  /** A click on a node's title bar, which selects and does nothing else. */
  async select(id: string, options: {modifiers?: ('Shift' | 'Control')[]} = {}) {
    await this.title(id).click(options);
  }
  selected(): Promise<string[]> {
    return this.page
      .locator('.node.selected')
      .evaluateAll((nodes: HTMLElement[]) => nodes.map((n) => n.dataset.node ?? n.dataset.group!).sort());
  }

  /** Waits until a node has stopped gliding to its new place. */
  async settled(id: string) {
    let last = '';
    await expect
      .poll(async () => {
        const before = last;
        last = JSON.stringify(await this.place(id));
        return last === before;
      })
      .toBe(true);
  }

  /** Position and size of a node in canvas units, from its style. */
  place(id: string) {
    return this.box(id).evaluate((n: HTMLElement) => ({
      x: parseFloat(n.style.left),
      y: parseFloat(n.style.top),
      w: parseFloat(n.style.width),
      h: parseFloat(n.style.height),
    }));
  }

  /**
   * How far each drawn wire end is from the edge of its port, in screen pixels,
   * measured from the path itself.
   */
  wireGaps(): Promise<number[]> {
    return this.page.evaluate(() => {
      const gaps: number[] = [];
      for (const group of document.querySelectorAll<SVGGElement>(
        'svg.wires:not(.wires-preview) g[data-wire]'
      )) {
        const path = group.querySelector<SVGPathElement>('path.wire')!;
        const element = [...document.querySelectorAll('mm-wire')].find(
          (w) => w.getAttribute('data-id') === group.dataset.wire
        )!;
        for (const [at, node, port, side] of [
          [0, 'from', 'out', 'out'],
          [path.getTotalLength(), 'to', 'in', 'in'],
        ] as const) {
          if (!element.getAttribute(node)) continue;
          const point = path.getPointAtLength(at).matrixTransform(path.getScreenCTM()!);
          const box = document
            .querySelector(
              `.port[data-node="${element.getAttribute(node)}"][data-side="${side}"][data-port="${element.getAttribute(port)}"]`
            )!
            .getBoundingClientRect();
          const dx = Math.max(box.left - point.x, 0, point.x - box.right);
          const dy = Math.max(box.top - point.y, 0, point.y - box.bottom);
          const inside = Math.min(
            point.x - box.left,
            box.right - point.x,
            point.y - box.top,
            box.bottom - point.y
          );
          gaps.push(dx || dy ? Math.hypot(dx, dy) : Math.max(0, inside));
        }
      }
      return gaps;
    });
  }

  /** Text of a download started by `action`. */
  async download(action: () => Promise<unknown>) {
    const [download] = await Promise.all([this.page.waitForEvent('download'), action()]);
    const chunks: Buffer[] = [];
    for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
    return {name: download.suggestedFilename(), data: Buffer.concat(chunks)};
  }
}

export const test = base.extend<{editor: Editor}>({
  editor: async ({page, context}, use) => {
    // Nothing leaves this machine; tests mock what they need with page.route
    await context.route(/^https?:\/\/(?!((meemoo\.)?localhost|127\.0\.0\.1)[:/])/, (route) => route.abort());
    await serveChimera(context);
    const editor = new Editor(page);
    await use(editor);
    expect(editor.errors).toEqual([]);
  },
});
export {expect};

/** A 40×30 red PNG, made in the page. */
export async function redPng(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 30;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#f00';
    context.fillRect(0, 0, 40, 30);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(url.split(',')[1], 'base64');
}

/** The text in the code editor, whole: it only draws the lines in view. */
export const codeText = (page: Page): Promise<string> =>
  page.locator('.cm-content').evaluate((content: any) => content.cmTile.view.state.doc.toString());

/** Replaces the text in the code editor, by selecting all and pasting. */
export async function writeCode(page: Page, change: (text: string) => string) {
  const content = page.locator('.cm-content');
  const text = change(await codeText(page));
  await content.focus();
  await page.keyboard.press('ControlOrMeta+a');
  await content.evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData('text/plain', value);
    element.dispatchEvent(
      new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true})
    );
  }, text);
}
