// The states of the editor, wide and on a phone: what a machine can see in each, and with LOOK
// a page of pictures of them for a person:
//   LOOK=/tmp/before npx playwright test states      on main
//   LOOK=/tmp/after BEFORE=/tmp/before npx playwright test states      on a branch
// Then open /tmp/after/index.html: what changed comes first, beside how it was.
import {cp, mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import type {Page} from '@playwright/test';
import {app, expect, node, pair, test, wire, writeCode, type Editor} from './editor.ts';

const {LOOK, BEFORE} = process.env;

const open = async (editor: Editor) => {
  await editor.openText(
    app(
      ...pair,
      wire('hslider', 'value', 'circle', 'r'),
      `<mm-group id="box" label="box" collapsed lid>
        ${node('mm-ui-button', 'go', 0, 400, 'label="go" lid', 200, 50)}
        ${node('mm-util-count', 'count', 300, 400, 'lid', 160, 40)}
      </mm-group>`,
      wire('go', 'bang', 'count', 'up')
    )
  );
  await editor.closePanel();
  await expect(editor.port('circle', 'in', 'stroke')).toBeVisible();
  // For a picture: after the view has fitted itself, so that all have the same one
  if (LOOK) await editor.shell.waitForTimeout(600);
};
const button = (editor: Editor, name: string | RegExp) => editor.page.getByRole('button', {name});
const theme = (name: RegExp) => async (editor: Editor) => {
  await open(editor);
  await (await editor.openPanel('view')).getByRole('radio', {name}).check();
};

/** A new state of the editor belongs in here. */
const states: Record<string, (editor: Editor) => Promise<unknown>> = {
  'a new app': (editor) => editor.open(),
  'the wiring': open,
  'the other view': async (editor) => {
    await open(editor);
    await button(editor, /^show as/).click();
  },
  'an open box': async (editor) => {
    await open(editor);
    await button(editor, 'take the lid off box').click();
  },
  'a wire across an open box': async (editor) => {
    await editor.openText(
      app(
        node('mm-ui-hslider', 'from', 0, 0, 'min="0" max="100" value="40"', 150, 50),
        `<mm-group id="box" label="box">${node('mm-util-count', 'count', 300, 200, '', 160, 40)}</mm-group>`,
        node('mm-image-circle', 'to', 792, 688, '', 200, 180),
        wire('from', 'value', 'to', 'r'),
        wire('from', 'value', 'count', 'from'),
        wire('count', 'count', 'to', 'x')
      )
    );
    await editor.settle();
  },
  'inside a box': async (editor) => {
    await open(editor);
    await button(editor, 'go into box').click();
  },
  'the lid': async (editor) => {
    await open(editor);
    await button(editor, 'put the lid on').click();
  },
  'a port': async (editor) => {
    await open(editor);
    await editor.hole('circle', 'in', 'r').click();
  },
  'buttons of a node': async (editor) => {
    await open(editor);
    await editor.control('circle', 'remove circle');
  },
  'the lid beside a panel': async (editor) => {
    await open(editor);
    await button(editor, 'put the lid on').click();
    await editor.openPanel('source');
  },
  'app panel': async (editor) => {
    await open(editor);
    await editor.openPanel('app');
  },
  'your apps': async (editor) => {
    await open(editor);
    await editor.apps();
  },
  'source of a style': async (editor) => {
    await open(editor);
    await editor.openPanel('source');
    await editor.page.getByLabel('file', {exact: true}).selectOption('style.css box');
  },
  'source with a mistake': async (editor) => {
    await open(editor);
    await editor.openPanel('source');
    await writeCode(editor.page, () => '<p>not an app</p>');
    await button(editor, 'apply changes').click();
    await expect(editor.page.locator('.code-problem')).toBeVisible();
  },
  'nothing found': async (editor) => {
    await open(editor);
    const library = await editor.openPanel('library');
    await library.getByRole('textbox', {name: 'search or url'}).fill('zzzz');
  },
  'images panel': async (editor) => {
    await open(editor);
    await editor.openPanel('images');
  },
  'theme meemoo 2012': theme(/2012/),
  'theme mac classic': theme(/Mac/),
  'theme windows me': theme(/Windows/),
  'theme blender': theme(/Blender/),
};

/** What is wrong in what shows now, in words: in the editor, or in the shell around it. */
const look = (page: Editor['page']) =>
  page.evaluate(() => {
    const wrong: string[] = [];
    // Not the code: its lines are as long as they are
    for (const box of document.querySelectorAll('.canvas, .panel, .panel-tabs, .menu, .listing, .shell'))
      if (box.scrollWidth > box.clientWidth + 1 && !box.matches('.canvas:not(.list, .lid)'))
        wrong.push(`wider than its place: ${box.className}`);
    const controls = document.querySelectorAll<HTMLInputElement>(
      'button, a[href], input, select, textarea, summary'
    );
    for (const control of controls) {
      if (!control.checkVisibility({visibilityProperty: true})) continue;
      const words = [control.ariaLabel, control.textContent, control.title, control.labels?.[0]?.textContent];
      if (!words.some((text) => text?.trim())) wrong.push(`no name: ${control.outerHTML.slice(0, 80)}`);
    }
    if (!document.querySelector('.canvas')) return wrong;
    // The hole or the screw itself, not only its corner
    const screw = document.querySelector('.of-window .bore, mm-viewsource svg')?.getBoundingClientRect();
    const top = screw && document.elementFromPoint(screw.x + screw.width / 2, screw.y + screw.height / 2);
    if (!top?.closest('.of-window, mm-viewsource')) wrong.push('the screw of the app is out of reach');
    // So are those of open boxes, as far as they are in view
    for (const hole of document.querySelectorAll('.group-frame > .screw-hole')) {
      const {x, y, width, height} = hole.querySelector('.bore')!.getBoundingClientRect();
      const over = document.elementFromPoint(x + width / 2, y + height / 2);
      if (over && !hole.contains(over) && !over.closest('.node, .of-window, .panel'))
        wrong.push(`${hole.ariaLabel}: out of reach, under ${over.getAttribute('class')}`);
    }
    const panel = document.querySelector('.panel.open')?.getBoundingClientRect();
    if (screw && panel && screw.right > panel.left && screw.bottom > panel.top)
      wrong.push('the screw lies over the panel');
    return wrong;
  });

/** Known, and to be mended. This may only get shorter. */
const known = (width: string, name: string) =>
  width !== 'wide' && name === 'theme blender' ? ['wider than its place: panel-tabs'] : [];

/** Takes a picture. If no eye can tell it from that of before, it is that one. */
async function take(page: Page, file: string) {
  // Nothing under the pointer, and all lies still
  await page.mouse.move(2, 400);
  await page.waitForTimeout(900);
  let picture = await page.screenshot({animations: 'disabled'});
  const old = BEFORE && (await readFile(`${BEFORE}/${file}`).catch(() => null));
  if (old) {
    const changed = await page.evaluate(
      async (pictures) => {
        const [a, b] = await Promise.all(
          pictures.map(async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const {width, height} = image;
            const context = new OffscreenCanvas(width, height).getContext('2d')!;
            context.drawImage(image, 0, 0);
            return context.getImageData(0, 0, width, height).data;
          })
        );
        return a.length === b.length ? a.filter((value, i) => Math.abs(value - b[i]) > 24).length : Infinity;
      },
      [old, picture].map((data) => data.toString('base64'))
    );
    if (changed < 40) picture = old;
  }
  await mkdir(LOOK!, {recursive: true});
  await writeFile(`${LOOK}/${file}`, picture);
}

for (const [width, use] of Object.entries({
  wide: {viewport: {width: 1200, height: 800}},
  phone: {viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true},
  // With a keyboard on the screen
  short: {viewport: {width: 390, height: 420}, hasTouch: true, isMobile: true},
})) {
  test.describe(width, () => {
    test.use(use);
    for (const [name, go] of Object.entries(states)) {
      if (width === 'short' && !/panel|theme|source|nothing/.test(name)) continue;
      test(`${name}, ${width}: all has a name, fits, and shows its screw [accessibility] [mobile]`, async ({
        editor,
      }) => {
        await go(editor);
        if (LOOK) await take(editor.shell, `${name.replaceAll(' ', '-')}.${width}.png`);
        expect(await look(editor.shell)).toEqual([]);
        expect(await look(editor.page)).toEqual(known(width, name));
      });
    }
  });
}

test.afterAll(async () => {
  if (!LOOK) return;
  if (BEFORE)
    await cp(BEFORE, `${LOOK}/before`, {
      recursive: true,
      filter: (path) => !/before./.test(path.slice(BEFORE.length)),
    });
  const pictures = async (folder: string) =>
    (await readdir(folder).catch(() => [])).filter((file) => file.endsWith('.png'));
  const old = new Set(await pictures(`${LOOK}/before`));
  const shown = await Promise.all(
    (await pictures(LOOK)).map(async (file) => {
      const same =
        old.has(file) && (await readFile(`${LOOK}/${file}`)).equals(await readFile(`${LOOK}/before/${file}`));
      const images = old.has(file) && !same ? [`before/${file}`, file] : [file];
      const label = `${file.slice(0, -4)}${old.size && !same ? (old.has(file) ? ': before, after' : ': new') : ''}`;
      const html = `<figure><figcaption>${label}</figcaption>${images.map((src) => `<a href="${src}"><img src="${src}" alt="" loading="lazy"></a>`).join('')}</figure>`;
      return {same, html};
    })
  );
  const part = (title: string, same: boolean) => {
    const figures = shown.filter((item) => item.same === same);
    return `<h2>${title}: ${figures.length}</h2><main>${figures.map((item) => item.html).join('')}</main>`;
  };
  await writeFile(
    `${LOOK}/index.html`,
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>States of the editor</title>
<style>
  body { font: 14px system-ui; margin: 12px; }
  main { display: flex; flex-wrap: wrap; gap: 16px; }
  figure { margin: 0; max-width: 100%; }
  img { height: 360px; max-width: 100%; object-fit: contain; border: 1px solid #ccc; margin-right: 6px; }
</style>
${old.size ? part('Changed', false) + part('Same', true) : part('All', false)}`
  );
});
