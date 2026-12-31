import {readdirSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import type {Browser, Page} from '@playwright/test';
import {app, expect, node, pair, test, wire, codeText, writeCode} from './editor.ts';

const wired = app(...pair, wire('hslider', 'value', 'circle', 'r'));
const examples = readdirSync('src/examples', {
  recursive: true,
  encoding: 'utf8',
})
  .filter((file) => /\.(html|json)$/.test(file))
  .map((file) => file.replace(/^.*\/|\.\w+$/g, ''));

/** The iframe modules of the 2012 introduction live elsewhere: stand in for them. */
const mockModules = (page: Page) =>
  page.route('https://forresto.github.io/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>module</title>',
    })
  );

for (const key of examples) {
  test(`the example "${key}" opens [examples]`, async ({editor}) => {
    await mockModules(editor.page);
    await editor.open();
    const apps = await editor.apps();
    await apps.getByRole('link', {name: key, exact: true}).click();
    await expect(editor.page).toHaveURL(new RegExp(`/example/${key}$`));
    await expect(editor.nodes().first()).toBeAttached();
    // The introduction of 2012 has modules only, no wires
    if (key !== 'intro') await expect(editor.page.locator('mm-wire').first()).toBeAttached();
    // Iframe modules declare their ports by message, which a stand-in doesn't.
    // The quartet is large: on GitHub it takes longer than the usual 5 seconds
    await expect
      .poll(
        () =>
          editor.page.locator('mm-wire').evaluateAll((wires: any[]) =>
            wires
              .filter(
                (w) => w.source && w.target && ![w.source, w.target].some((e) => e.localName === 'mm-iframe')
              )
              .filter((w) => w.status !== 'connected')
              .map((w) => `${w.from}.${w.out}>${w.to}.${w.in}: ${w.status} ${w.error?.message ?? w.reason}`)
          ),
        {timeout: 20_000}
      )
      .toEqual([]);
  });

  test(`the example "${key}" exports to a page that runs without a network [export-html]`, async ({
    editor,
    browser,
  }) => {
    test.setTimeout(60_000);
    await mockModules(editor.page);
    await editor.open(`/example/${key}`);
    await expect(editor.nodes().first()).toBeAttached();
    const panel = await editor.openPanel('app');
    const file = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
    await runAlone(browser, file.data.toString(), test.info().outputPath('app.html'));
  });
}

/** Opens the exported file from disk, with every http request refused. */
async function runAlone(browser: Browser, html: string, path: string) {
  writeFileSync(path, html);
  const context = await browser.newContext({
    permissions: ['camera', 'microphone'],
  });
  const page = await context.newPage();
  await page.route(/^https?:/, (route) => route.abort());
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    // Refused requests are expected: that is the point
    if (message.type() === 'error' && !message.text().includes('net::ERR_FAILED'))
      errors.push(message.text());
  });
  await page.goto(pathToFileURL(path).href);
  await expect(page.locator('mm-graph').first()).toBeAttached();
  // Counted by attributes, which are there even if no code runs
  const plugged = page.locator('mm-wire[from][to]:not(mm-camera mm-wire)');
  const problems = () =>
    plugged.evaluateAll((wires: any[]) =>
      wires
        // A page module's ports come over the network, which is off
        .filter((wire) =>
          ['from', 'to'].every((end) => {
            const node = document.getElementById(wire.getAttribute(end));
            return node?.localName !== 'mm-iframe';
          })
        )
        .filter((wire) => wire.status !== 'connected')
        .map((wire) => `${wire.outerHTML}: ${wire.status} ${wire.error?.message ?? wire.reason}`)
    );
  // Four singing heads keep a slow machine busy before their wires connect
  await expect.poll(problems, {timeout: 40_000}).toEqual([]);
  expect(await page.evaluate(() => Boolean(customElements.get('mm-graph')))).toBe(true);
  expect(errors).toEqual([]);
  await context.close();
}

test('a saved page runs by itself and opens in the editor again [export-html] [export-reopen]', async ({
  editor,
  browser,
}) => {
  await editor.load(wired);
  const panel = await editor.openPanel('app');
  const file = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
  expect(file.name).toBe('Test.html');
  await runAlone(browser, file.data.toString(), test.info().outputPath('app.html'));
  await panel.getByRole('button', {name: 'new'}).click();
  await expect(editor.nodes()).toHaveCount(0);
  await editor.load(file.data.toString());
  await expect(editor.nodes()).toHaveCount(2);
  await expect.poll(() => editor.links()).toEqual(['hslider.value>circle.r']);
  await expect(editor.value('circle', 'r')).toHaveValue('40');
});

test('a JSON app of 2012 opens [import-json]', async ({editor}) => {
  await editor.load(
    JSON.stringify({
      info: {title: 'From 2012', url: 'from%202012'},
      nodes: [
        {
          id: 1,
          src: 'meemoo:ui/number',
          x: 0,
          y: 0,
          w: 140,
          h: 60,
          state: {value: 7},
        },
        {id: 2, src: 'meemoo:image/circle', x: 400, y: 0},
      ],
      edges: [{source: [1, 'number'], target: [2, 'r']}],
    }),
    'old.json'
  );
  await expect(editor.page).toHaveTitle('Meemoo: From 2012');
  await expect(editor.value('circle', 'r')).toHaveValue('7');
  await expect.poll(() => editor.statuses()).toEqual(['connected']);
});

test('apps are saved in the browser, copied and deleted; old ones are listed [save-local]', async ({
  editor,
}) => {
  const {page} = editor;
  await page.addInitScript(() => {
    if (localStorage.getItem('LocalApps') !== null) return;
    // As Backbone.localStorage kept them
    localStorage.setItem('LocalApps', 'abc');
    localStorage.setItem(
      'LocalApps-abc',
      JSON.stringify({
        id: 'abc',
        graph: {
          info: {title: 'Old friend', url: 'old-friend'},
          nodes: [
            {
              id: 1,
              src: 'meemoo:ui/button',
              x: 0,
              y: 0,
              state: {label: 'from back then'},
            },
          ],
          edges: [],
        },
      })
    );
  });
  const answers: string[] = [];
  page.on('dialog', (dialog) => dialog.accept(dialog.type() === 'prompt' ? answers.shift() : undefined));
  await editor.load(wired);
  const panel = await editor.openPanel('app');
  answers.push('My App');
  await panel.getByRole('button', {name: /^save local/}).click();
  await expect(page).toHaveURL(/\/local\/my-app$/);
  answers.push('second');
  await panel.getByRole('button', {name: 'copy', exact: true}).click();
  await expect(page).toHaveURL(/\/local\/second$/);
  let apps = await editor.apps();
  await expect(apps.getByRole('link', {name: /^(my-app|second)$/})).toHaveCount(2);

  await apps.getByRole('link', {name: 'old-friend'}).click();
  await expect(editor.box('button').getByRole('button', {name: 'from back then'})).toBeVisible();
  await editor.open('/local/my-app');
  await expect(editor.nodes()).toHaveCount(2);
  await expect.poll(() => editor.statuses()).toEqual(['connected']);

  apps = await editor.apps();
  await apps.getByRole('button', {name: 'delete second'}).click();
  await apps.getByRole('button', {name: 'delete old-friend'}).click();
  await expect(apps.getByRole('link', {name: /^(second|old-friend)$/})).toHaveCount(0);
  await page.reload();
  apps = await editor.apps();
  await expect(apps.getByRole('link', {name: 'my-app'})).toBeVisible();
  await expect(apps.getByRole('link', {name: /^(second|old-friend)$/})).toHaveCount(0);
});

test('Ctrl+S saves in the browser [save-local]', async ({editor}) => {
  const {page} = editor;
  await editor.load(app(...pair).replace('data-title="Test"', 'data-url="keys"'));
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('status')).toContainText('Saved “keys”');
  await expect(page).toHaveURL(/\/local\/keys$/);
});

test('name, title and description belong to the app [app-info]', async ({editor}) => {
  const {page} = editor;
  await editor.load(wired);
  const panel = await editor.openPanel('app');
  for (const [field, text] of [
    ['name', 'Dot Maker'],
    ['title', 'The dot maker'],
    ['description', 'Makes a dot'],
  ]) {
    await panel.getByRole('textbox', {name: field, exact: true}).fill(text);
    await panel.getByRole('textbox', {name: field, exact: true}).press('Enter');
  }
  await expect(panel.getByRole('textbox', {name: 'name', exact: true})).toHaveValue('dot-maker');
  await expect(page).toHaveTitle('Meemoo: The dot maker');
  await editor.openPanel('source');
  await expect
    .poll(() => codeText(page))
    .toMatch(/data-title="The dot maker" data-description="Makes a dot" data-url="dot-maker"/);
});

test('a saved app is inserted as a group [insert-app]', async ({editor}) => {
  const {page} = editor;
  await page.addInitScript((html) => localStorage.setItem('meemoo.app.dots', html), wired);
  await editor.load(app(node('mm-ui-button', 'a', 0, 400, '', 160, 50)));
  await (await editor.apps()).getByRole('button', {name: 'insert'}).click();
  await expect(page.locator('.group-box .node-name')).toHaveText('Test');
  await page.getByRole('button', {name: 'take the lid off Test'}).click();
  await expect(editor.nodes()).toHaveCount(3);
  await expect.poll(() => editor.statuses()).toEqual(['connected']);
});

test("the app's HTML follows the graph, and edits apply back [source]", async ({editor}) => {
  await editor.load(wired);
  const panel = await editor.openPanel('source');
  const {page} = editor;
  const source = expect.poll(() => codeText(page));
  await source.toMatch(/<mm-ui-hslider id="hslider"[\s\S]*<mm-wire from="hslider"/);
  await editor.box('hslider').getByRole('slider').fill('66');
  await expect.poll(() => codeText(page)).toMatch(/value="66"/);
  await writeCode(page, (text) => text.replace('value="66"', 'value="12"'));
  await panel.getByRole('button', {name: 'apply changes'}).click();
  await expect(editor.value('circle', 'r')).toHaveValue('12');
  await writeCode(page, () => 'nonsense');
  await panel.getByRole('button', {name: 'apply changes'}).click();
  await expect(panel.locator('.code-problem')).toContainText('No <mm-graph> found');
  await expect(editor.nodes()).toHaveCount(2);
  await panel.getByRole('button', {name: 'revert'}).click();
  await expect.poll(() => codeText(page)).toMatch(/value="12"/);
});

test('the source keeps up while nodes glide, and is nobody\u2019s draft [source] [layout-once]', async ({
  editor,
}) => {
  const {page} = editor;
  await editor.load(wired);
  const panel = await editor.openPanel('source');
  await expect.poll(() => codeText(page)).toContain('<mm-wire');
  const before = await codeText(page);
  const at = await editor.place('circle');
  await page.keyboard.press('l');
  // A page that hangs answers nothing at all, so this doesn't wait for it
  const answer = async () => {
    await expect.poll(() => editor.place('circle')).not.toEqual(at);
    await editor.settled('circle');
    return 'it runs';
  };
  const hangs = new Promise((resolve) => setTimeout(resolve, 4000, 'it hangs'));
  expect(await Promise.race([answer(), hangs])).toBe('it runs');
  const {x, y} = await editor.place('circle');
  expect(x !== at.x || y !== at.y).toBe(true);
  await expect.poll(() => codeText(page)).not.toBe(before);
  const apply = panel.getByRole('button', {name: 'apply changes'});
  await expect(apply).toBeDisabled();
  // What someone typed stays, whatever the canvas does
  await writeCode(page, (text) => text.replace('data-title="Test"', 'data-title="Typed"'));
  await editor.select('circle');
  for (let i = 0; i < 20; i++) await page.keyboard.down('ArrowDown');
  await expect.poll(async () => (await editor.place('circle')).y).toBe(y + 20);
  expect(await codeText(page)).toContain('data-title="Typed"');
  await expect(apply).toBeEnabled();
});

test('addresses open examples, saved apps and new ones, and Back works [router]', async ({editor}) => {
  const {page} = editor;
  await page.addInitScript((html) => localStorage.setItem('meemoo.app.dots', html), wired);
  await editor.open('/local/dots');
  await expect(editor.nodes()).toHaveCount(2);
  await page.goto(`/example/mirror`);
  await expect(editor.box('cam')).toBeVisible();
  await page.goBack();
  await expect(editor.box('circle')).toBeVisible();
  await expect(editor.nodes()).toHaveCount(2);
  await page.goto('/new');
  await expect(editor.nodes()).toHaveCount(0);
  await page.goto('/local/nothing');
  await expect(page.getByRole('status')).toContainText('not saved in this browser');
});

test('a click opens an app without loading the page again, and Back works [router]', async ({editor}) => {
  const {page, shell} = editor;
  await editor.open('/example/hello');
  await shell.evaluate(() => void ((window as any).isSame = true));
  await (await editor.apps()).getByRole('link', {name: 'mirror', exact: true}).click();
  await expect(page).toHaveURL(/\/example\/mirror$/);
  await expect(editor.box('cam')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/example\/hello$/);
  await expect(editor.box('cam')).toHaveCount(0);
  await expect(editor.nodes().first()).toBeVisible();
  await page.goForward();
  await expect(editor.box('cam')).toBeVisible();
  expect(await shell.evaluate(() => (window as any).isSame)).toBe(true);
});

test('a no to leaving unsaved work keeps the app and its address [router]', async ({editor}) => {
  const {page} = editor;
  await editor.load(wired);
  await editor.box('hslider').getByRole('slider').fill('66');
  page.on('dialog', (dialog) => dialog.dismiss());
  await (await editor.apps()).getByRole('link', {name: 'mirror', exact: true}).click();
  await expect(page).toHaveURL(/\/new$/);
  await expect(editor.nodes()).toHaveCount(2);
});

test('the addresses with a # of before open the same, at their new address [router]', async ({editor}) => {
  const {page} = editor;
  await page.addInitScript((html) => localStorage.setItem('meemoo.app.dots', html), wired);
  await page.route('https://api.github.com/gists/*', (route) =>
    route.fulfill({
      json: {html_url: 'https://gist.github.com/abc123', files: {'a.meemoo.html': {content: wired}}},
    })
  );
  for (const [old, now] of [
    ['/#example/mirror', '/example/mirror'],
    ['/#local/dots', '/local/dots'],
    ['/#gist/abc123', '/gist/abc123'],
    ['/#new', '/new'],
  ]) {
    // Not only its hash changes: this loads
    await editor.shell.goto('/img/meemoo-icon-48.png');
    await editor.open(old);
    await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).hash).toBe(now);
    if (old !== '/#new') await expect(editor.nodes().first()).toBeVisible();
  }
  // Also in a page that is open already
  await editor.shell.evaluate(() => void (location.hash = '#example/mirror'));
  await expect(editor.box('cam')).toBeVisible();
  await expect(page).toHaveURL(/\/example\/mirror$/);
});

test.describe('gist', () => {
  const gist = (id: string, owner: string, content: string) => ({
    id,
    html_url: `https://gist.github.com/${id}`,
    description: `Shared dots – https://app.meemoo.org/gist/${id}`,
    updated_at: '2012-01-01T00:00:00Z',
    owner: {login: owner},
    files: {'dots.meemoo.html': {content}},
  });

  test('a public app opens from its address or a pasted URL [gist] [router]', async ({editor}) => {
    const {page} = editor;
    await page.route('https://api.github.com/gists/*', (route) =>
      route.fulfill({json: gist('abc123', 'someone', wired)})
    );
    await editor.open('/gist/abc123');
    await expect(editor.nodes()).toHaveCount(2);
    await editor.open('/new');
    const apps = await editor.apps();
    await apps.getByRole('textbox', {name: 'gist url'}).fill('https://gist.github.com/someone/abc123');
    await apps.getByRole('button', {name: 'load'}).click();
    await expect(editor.nodes()).toHaveCount(2);
    const panel = await editor.openPanel('app');
    await expect(page).toHaveURL(/\/gist\/abc123$/);
    await expect(panel.getByRole('link', {name: 'latest public version'})).toHaveAttribute(
      'href',
      /\/gist\/abc123$/
    );
    await expect(panel.getByRole('link', {name: 'the gist'})).toHaveAttribute(
      'href',
      'https://gist.github.com/abc123'
    );
    await editor.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await panel.getByRole('button', {name: 'copy the link'}).click();
    await expect
      .poll(() => editor.shell.evaluate(() => navigator.clipboard.readText()))
      .toMatch(/localhost:\d+\/gist\/abc123$/);
  });

  test('a gist from 2012 offers the old version, one from now does not [gist] [import-json]', async ({
    editor,
  }) => {
    const {page} = editor;
    const old = JSON.stringify({
      info: {title: 'Old'},
      nodes: [{id: 1, src: 'meemoo:ui/button', x: 9, y: 9}],
      edges: [],
    });
    await page.route('https://api.github.com/gists/*', (route) => {
      const id = route.request().url().split('/').at(-1)!;
      const {files, ...rest} = gist(id, 'someone', wired);
      return route.fulfill({
        json: {...rest, files: id === '2012' ? {'old.meemoo.json': {content: old}} : files},
      });
    });
    await editor.open('/gist/2012');
    const note = page.getByRole('complementary', {name: 'an app of 2012'});
    await expect(note.getByRole('link')).toHaveAttribute('href', 'https://2012.meemoo.org/#gist/2012');
    await note.getByRole('button', {name: 'close'}).click();
    await expect(note).toHaveCount(0);
    await editor.open('/gist/abc123');
    await expect(editor.nodes()).toHaveCount(2);
    await expect(note).toHaveCount(0);
  });

  test('a gist address spelled otherwise is put right, and Back leaves it [gist] [router]', async ({
    editor,
  }) => {
    const {page, shell} = editor;
    await page.route('https://api.github.com/gists/*', (route) =>
      route.fulfill({json: gist('abc123', 'someone', wired)})
    );
    for (const odd of ['/gist/abc123/', '/gist/abc123#x', '/#gist/https://gist.github.com/someone/abc123']) {
      await editor.open('/example/mirror');
      await editor.open(odd);
      await expect(page).toHaveURL(/\/gist\/abc123$/);
      await shell.goBack();
      await expect(page).toHaveURL(/\/example\/mirror$/);
    }
  });

  test('a gist that comes late does not replace what was opened since [gist] [router]', async ({editor}) => {
    const {page, shell} = editor;
    const come: Record<string, () => void> = {};
    await page.route('https://api.github.com/gists/*', async (route) => {
      const id = route.request().url().split('/').at(-1)!;
      await new Promise<void>((resolve) => (come[id] = resolve));
      await route.fulfill({json: gist(id, 'someone', wired)});
    });
    const arrive = async (id: string) => {
      await expect.poll(() => id in come).toBe(true);
      const response = shell.waitForResponse(`https://api.github.com/gists/${id}`);
      come[id]();
      await (await response).finished();
      await shell.waitForTimeout(300);
    };
    const ask = (hash: string) => shell.evaluate((hash) => void (location.hash = hash), hash);
    await editor.open('/example/hello');
    // From the address
    await ask('#gist/a1');
    await expect(page).toHaveURL(/\/gist\/a1$/);
    await ask('#example/mirror');
    await expect(editor.box('cam')).toBeVisible();
    await arrive('a1');
    await expect(page).toHaveURL(/\/example\/mirror$/);
    await expect(editor.box('cam')).toBeVisible();
    // From the field, and a second gist that is faster
    const apps = await editor.apps();
    await apps.getByRole('textbox', {name: 'gist url'}).fill('a2');
    await apps.getByRole('button', {name: 'load'}).click();
    await expect.poll(() => 'a2' in come).toBe(true);
    await ask('#gist/a3');
    await arrive('a2');
    await expect(editor.box('cam')).toBeVisible();
    // What is no address changes nothing
    await editor.apps();
    await apps.getByRole('textbox', {name: 'gist url'}).fill('nonsense');
    await apps.getByRole('button', {name: 'load'}).click();
    await expect(page.getByText('not a gist address')).toBeVisible();
    await arrive('a3');
    await expect(editor.box('circle')).toBeVisible();
    await expect(page).toHaveURL(/\/gist\/a3$/);
    await shell.goBack();
    await expect(page).toHaveURL(/\/example\/mirror$/);
    await expect(editor.box('cam')).toBeVisible();
  });

  for (const late of ['before the question', 'after it'])
    test(`make public writes over no gist that opens ${late} [gist]`, async ({editor}) => {
      const {page, shell} = editor;
      const come: Record<string, (() => void)[]> = {user: [], gist: [], publish: []};
      const wait = (what: string) => new Promise<void>((resolve) => come[what].push(resolve));
      const sent: string[] = [];
      const questions: string[] = [];
      page.on('dialog', (dialog) => {
        questions.push(dialog.message());
        return dialog.accept();
      });
      await page.addInitScript(() => localStorage.setItem('meemoo_gist_token', 'secret'));
      let isSlow = false;
      await page.route('https://api.github.com/**', async (route) => {
        const request = route.request();
        const {pathname} = new URL(request.url());
        if (request.method() !== 'GET') {
          sent.push(`${request.method()} ${pathname}`);
          await wait('publish');
          return route.fulfill({json: gist('beef', 'me', '')});
        }
        if (pathname === '/user') {
          if (isSlow) await wait('user');
          return route.fulfill({json: {login: 'me'}});
        }
        if (pathname === '/gists') return route.fulfill({json: []});
        await wait('gist');
        return route.fulfill({json: gist('abc123', 'me', wired)});
      });
      isSlow = late === 'before the question';
      await editor.open('/example/hello');
      const panel = await editor.openPanel('app');
      await shell.evaluate(() => void (location.hash = '#gist/abc123'));
      await expect.poll(() => come.gist.length).toBe(1);
      await panel.getByRole('button', {name: 'make public'}).click();
      // The page asks who this is as it opens; making public asks again
      await expect.poll(() => (isSlow ? come.user.length === 2 : come.publish.length === 1)).toBe(true);
      // Pressing again makes no second one
      await panel.getByRole('button', {name: 'make public'}).click();
      await expect(page.getByText('Still making an app public')).toBeVisible();
      come.gist[0]();
      await expect(editor.box('circle')).toBeVisible();
      for (const go of isSlow ? come.user : come.publish) go();
      if (isSlow) {
        await expect(page.getByText('another app was opened')).toBeVisible();
        expect(questions).toEqual([]);
        expect(sent).toEqual([]);
      } else {
        await expect(page.getByText(/“.*” is public now/)).toBeVisible();
        expect(sent).toEqual(['POST /gists']);
      }
      // What is open is still the gist it was
      await expect(page).toHaveURL(/\/gist\/abc123$/);
      isSlow = false;
      await (await editor.openPanel('app')).getByRole('button', {name: 'make public'}).click();
      await expect.poll(() => sent.at(-1)).toBe('PATCH /gists/abc123');
    });

  test('a gist from 2012 that can’t be read here offers the old version too [gist]', async ({editor}) => {
    const {page} = editor;
    await page.route('https://api.github.com/gists/*', (route) =>
      route.fulfill({
        json: {...gist('2012', 'someone', ''), files: {'old.meemoo.json': {content: '{broken'}}},
      })
    );
    await editor.open('/gist/2012');
    await expect(page.getByRole('status')).toContainText('not a Meemoo app');
    await expect(page.getByRole('link', {name: 'Open it in the old version'})).toBeVisible();
  });

  test('log in, publish, update and list public apps [gist]', async ({editor}) => {
    const {page} = editor;
    const sent: {method: string; body: any; auth: string | null}[] = [];
    const mine: ReturnType<typeof gist>[] = [];
    await page.route('https://auth.meemoo.org/**', (route) => {
      const back = new URL(new URL(route.request().url()).searchParams.get('redirect')!);
      back.searchParams.set('token', 'secret');
      return route.fulfill({
        contentType: 'text/html',
        body: `<script>location.replace(${JSON.stringify(back.href)})</script>`,
      });
    });
    await page.route('https://api.github.com/**', async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === '/user') return route.fulfill({json: {login: 'me'}});
      if (request.method() === 'GET') return route.fulfill({json: mine});
      const body = request.postDataJSON();
      sent.push({
        method: request.method(),
        body,
        auth: request.headers().authorization ?? null,
      });
      const [name, file] = Object.entries<any>(body.files).find(([, file]) => file)!;
      mine[0] = {...gist('f00d', 'me', ''), files: {[name]: file} as any};
      return route.fulfill({json: mine[0]});
    });
    await editor.open('/new');
    page.on('dialog', (dialog) => dialog.accept());
    // The login page returns to the shell, which shows the list
    const apps = await editor.apps();
    await apps.getByRole('button', {name: 'login'}).click();
    await expect(apps.getByRole('button', {name: 'logout'})).toBeVisible();
    await expect(page).toHaveURL(/\/new$/);
    await expect(apps.getByText('none yet').last()).toBeVisible();
    await apps.getByRole('button', {name: 'close'}).click();
    await editor.load(wired);
    const panel = await editor.openPanel('app');
    await panel.getByRole('button', {name: 'make public'}).click();
    await expect(page).toHaveURL(/\/gist\/f00d$/);
    await expect(panel.getByRole('link', {name: 'the gist'})).toBeVisible();
    // A new name takes the old file's place
    await panel.getByRole('textbox', {name: 'name', exact: true}).fill('dots');
    await panel.getByRole('textbox', {name: 'name', exact: true}).press('Enter');
    await panel.getByRole('button', {name: 'make public'}).click();
    await expect.poll(() => sent.map((s) => s.method)).toEqual(['POST', 'PATCH']);
    expect(sent[1].body.files['untitled.meemoo.html']).toBeNull();
    expect(sent[1].body.files['dots.meemoo.html']?.content).toContain('data-url="dots"');
    expect(sent[0].auth).toBe('token secret');
    expect(sent[0].body.public).toBe(true);
    expect(sent[0].body.files['untitled.meemoo.html'].content).toContain('<mm-wire from="hslider"');
    await editor.apps();
    await expect(apps.getByRole('link', {name: 'dots', exact: true})).toBeVisible();
    await apps.getByRole('button', {name: 'logout'}).click();
    await expect(apps.getByRole('button', {name: 'login'})).toBeVisible();
  });
});

test('unsaved work is not replaced without asking [unsaved-warning]', async ({editor}) => {
  const {page} = editor;
  await page.route('https://api.github.com/**', (route) => route.abort());
  await editor.load(app(...pair));
  await editor.select('circle');
  await page.keyboard.press('ArrowRight');
  const questions: string[] = [];
  page.on('dialog', (dialog) => {
    questions.push(dialog.type());
    dialog.dismiss();
  });
  const panel = await editor.openPanel('app');
  await panel.getByRole('button', {name: 'new'}).click();
  await panel.locator('input[type=file]').setInputFiles({
    name: 'b.html',
    mimeType: 'text/html',
    buffer: Buffer.from(app()),
  });
  const apps = await editor.apps();
  await apps.getByRole('textbox', {name: 'gist url'}).fill('abc123');
  await apps.getByRole('button', {name: 'load'}).click();
  await apps.getByRole('link', {name: 'cam2gif', exact: true}).click();
  await expect.poll(() => questions).toEqual(['confirm', 'confirm', 'confirm', 'confirm']);
  await expect(editor.nodes()).toHaveCount(2);
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => dialog.accept());
  await panel.getByRole('button', {name: 'new'}).click();
  await expect(editor.nodes()).toHaveCount(0);
  await expect(page.locator('.menu-library')).toBeVisible();
});

test('a copy says what it came from, and keeps who made that [save-local] [app-info]', async ({editor}) => {
  const {page} = editor;
  const parents = 'https://gist.github.com/forresto/1 https://meemoo.org/examples/quartet.html';
  await editor.load(
    app(...pair).replace('data-title="Test"', `data-url="mine" data-author="ada" data-parents="${parents}"`)
  );
  page.on('dialog', (dialog) => dialog.accept(dialog.type() === 'prompt' ? 'yours' : undefined));
  const panel = await editor.openPanel('app');
  await panel.getByRole('button', {name: 'copy', exact: true}).click();
  await expect(page).toHaveURL(/\/local\/yours$/);
  const saved = await editor.shell.evaluate(() => localStorage.getItem('meemoo.app.yours'));
  expect(saved).toContain(`data-parents="${parents}"`);
  expect(saved).toContain('data-author="ada"');
  // A page is no gist
  await expect(panel.getByRole('link', {name: 'latest public version'})).toHaveAttribute(
    'href',
    'https://meemoo.org/examples/quartet.html'
  );
  await expect(panel.getByRole('link', {name: 'the gist'})).toHaveCount(0);
});

test('a copy that is not saved leaves the name alone [save-local]', async ({editor}) => {
  const {page} = editor;
  await page.addInitScript(() => localStorage.setItem('meemoo.app.taken', '<mm-graph></mm-graph>'));
  await editor.load(app(...pair).replace('data-title="Test"', 'data-url="mine"'));
  page.on('dialog', (dialog) => (dialog.type() === 'prompt' ? dialog.accept('taken') : dialog.dismiss()));
  const panel = await editor.openPanel('app');
  await panel.getByRole('button', {name: 'copy', exact: true}).click();
  await expect(panel.getByRole('textbox', {name: 'name', exact: true})).toHaveValue('mine');
  await expect((await editor.apps()).getByRole('link', {name: 'mine', exact: true})).toHaveCount(0);
});

test('an app brings its own look, and nothing of the theme [app-style] [export-html]', async ({
  editor,
  browser,
}) => {
  const {page} = editor;
  await page.addInitScript(() => localStorage.setItem('meemoo.theme', 'blender'));
  await editor.load(wired);
  const save = async () => {
    const panel = await editor.openPanel('app');
    const file = await editor.download(() => panel.getByRole('button', {name: 'save as HTML'}).click());
    return file.data.toString();
  };
  const looks = async (html: string) => {
    const alone = await browser.newPage();
    await alone.setContent(html);
    const look = await alone.evaluate(() => {
      const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
      return {
        page: style('body').backgroundColor,
        font: style('body').fontFamily === style('html').fontFamily && style('body').fontSize,
        circle: style('#circle').position,
      };
    });
    await alone.close();
    return look;
  };
  const bare = await save();
  expect(bare).not.toMatch(/data-theme|blender|Noto Sans/);
  expect(await looks(bare)).toEqual({page: 'rgba(0, 0, 0, 0)', font: '16px', circle: 'static'});

  const css = 'body { background: rgb(1, 2, 3); }\n#circle { position: relative; }\n/* </style> */';
  const source = await editor.openPanel('source');
  await source.getByRole('combobox', {name: 'file'}).selectOption('style.css');
  await expect.poll(() => codeText(page)).toBe('');
  await writeCode(page, () => css);
  await source.getByRole('button', {name: 'apply changes'}).click();
  // Without its lid the app looks as the editor does
  await expect(page.locator('body')).not.toHaveCSS('background-color', 'rgb(1, 2, 3)');
  const styled = await save();
  expect(await looks(styled)).toMatchObject({page: 'rgb(1, 2, 3)', circle: 'relative'});

  await editor.load(styled);
  await editor.openPanel('source');
  await source.getByRole('combobox', {name: 'file'}).selectOption('style.css');
  await expect.poll(() => codeText(page)).toContain('#circle { position: relative; }');
  expect((await save()).match(/<style>\nbody[\s\S]*?<\/style>/)![0]).toBe(
    styled.match(/<style>\nbody[\s\S]*?<\/style>/)![0]
  );
});
