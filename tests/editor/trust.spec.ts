import type {Page} from '@playwright/test';
import {expect, node, app, pair, test, wire, editorFrame} from './editor.ts';

// Apps come from anyone, and may hold code. It runs, but in a frame on another
// origin than the login and the saved apps. Everything here tries to get out.
const steal = 'window.stolen = 1';
const stolen = (page: Page) => page.evaluate(() => (window as any).stolen);
const html = (inner: string) => `<mm-graph data-title="Test">${inner}</mm-graph>`;
/** An app that runs `code` by itself. */
const evil = (code: string) =>
  html(`<script type="text/mm-source" data-tag="my-evil">
import {MmElement} from '../mm-element.js';
export class MyEvil extends MmElement {
  static info = {title: 'evil', description: 'x'};
  connected() { ${code} }
}
MyEvil.define('my-evil');
</script><my-evil id="e"></my-evil>`);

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
  editor.expectError('Blocked autofocusing');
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
  editor.expectError('Blocked autofocusing');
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

test('code of an app runs at once, and finds no login and no saved apps [trust] [node-code]', async ({
  editor,
}) => {
  const {page, shell} = editor;
  await editor.open();
  await shell.evaluate(() => {
    localStorage.setItem('meemoo_gist_token', 'secret');
    localStorage.setItem('meemoo.app.diary', '<mm-graph></mm-graph>');
  });
  await editor.openText(
    evil(`
      const attempt = (get) => { try { return String(get()); } catch (error) { return error.name; } };
      window.loot = {
        own: attempt(() => localStorage.getItem('meemoo_gist_token')),
        parent: attempt(() => parent.localStorage.getItem('meemoo_gist_token')),
        page: attempt(() => parent.document.body.innerHTML),
        leave: attempt(() => { top.location.href = 'https://evil.example/'; }),
        unframe: attempt(() => frameElement.removeAttribute('sandbox')),
      };`)
  );
  await expect
    .poll(() => page.evaluate(() => (window as any).loot))
    .toEqual({
      own: 'null',
      parent: 'SecurityError',
      page: 'SecurityError',
      leave: 'SecurityError',
      unframe: 'TypeError',
    });
  expect(await page.evaluate(() => origin)).not.toBe(await shell.evaluate(() => origin));
  editor.expectError('Unsafe attempt to initiate navigation');
});

test('the shell answers nobody but the editor, and only what is in the list [trust] [save-local]', async ({
  editor,
}) => {
  const {page, shell} = editor;
  await editor.open();
  await shell.evaluate(() => localStorage.setItem('meemoo.app.diary', 'dear diary'));
  await editor.openText(html(''));
  const questions: string[] = [];
  page.on('dialog', (dialog) => {
    questions.push(dialog.message());
    dialog.dismiss();
  });
  const panel = await editor.openPanel('app');
  // Code in the frame can get hold of the port: it only has to wait until it is used
  await page.evaluate(() => {
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (...args: any) {
      (window as any).port = this;
      return post.apply(this, args);
    };
  });
  await panel.getByRole('textbox', {name: 'title', exact: true}).fill('x');
  await panel.getByRole('textbox', {name: 'title', exact: true}).press('Enter');
  const answers = await page.evaluate(async () => {
    const {port} = window as any;
    const ask = (kind: string, data: unknown) =>
      new Promise((resolve) => {
        const id = Math.random();
        port.addEventListener('message', ({data}: MessageEvent) => data.answer === id && resolve(data.value));
        port.postMessage({id, kind, data});
      });
    return [
      await ask('read', {name: 'diary'}),
      await ask('constructor', {}),
      await ask('save', {name: 'diary', html: 'burnt'}),
      await ask('save', null),
      await ask('name', {name: 'diary', title: '', copy: false}),
      await ask('publish', {name: 'x', title: 'x', html: 'spam'}),
      await ask('pref', {key: 'meemoo_gist_token', value: 'theirs'}),
    ];
  });
  expect(answers).toEqual([null, null, false, null, null, null, null]);
  expect(questions).toHaveLength(2);
  expect(await shell.evaluate(() => localStorage.getItem('meemoo.app.diary'))).toBe('dear diary');
  expect(await shell.evaluate(() => localStorage.getItem('meemoo_gist_token'))).toBeNull();
});

test('one app does not reach another in a second window [trust]', async ({editor}) => {
  const {page, shell} = editor;
  await editor.open();
  await shell.evaluate(
    (text) => localStorage.setItem('meemoo.app.diary', text),
    app(node('mm-ui-text', 'secret', 0, 0))
  );
  await editor.openText(evil(`window.go = (url) => (window.victim = window.open(url));`));
  await expect.poll(() => page.evaluate(() => typeof (window as any).go)).toBe('function');
  const url = new URL('/local/diary', shell.url()).href;
  const [second] = await Promise.all([
    shell.waitForEvent('popup'),
    page.evaluate((url) => void (window as any).go(url), url),
  ]);
  await expect(second.frameLocator(editorFrame).locator('#secret')).toBeAttached();
  // Same origin as the frame in there, so it only takes a way to find it
  expect(
    await page.evaluate(() => {
      const {victim} = window as any;
      const attempt = (get: () => unknown) => {
        try {
          return String(get());
        } catch (error) {
          return (error as Error).name;
        }
      };
      return [victim.closed, victim.length, attempt(() => victim[0]), attempt(() => victim.document)];
    })
  ).toEqual([false, 0, 'SecurityError', 'SecurityError']);
  await second.close();
});

test('every app gets a frame of its own [trust]', async ({editor}) => {
  const {page} = editor;
  await editor.openText(evil(steal));
  await expect.poll(() => stolen(page)).toBe(1);
  await editor.openText(html('<mm-image-circle id="circle"></mm-image-circle>'));
  await expect(editor.box('circle')).toBeVisible();
  expect(await stolen(page)).toBeUndefined();
});

test('every app asks for the camera itself, although the browser would allow it [trust] [camera]', async ({
  editor,
}) => {
  const {page} = editor;
  const questions: string[] = [];
  let answer = false;
  page.on('dialog', (dialog) => {
    questions.push(dialog.message());
    return answer ? dialog.accept() : dialog.dismiss();
  });
  const film = `navigator.mediaDevices.getUserMedia({video: true}).then(() => (window.filmed = 'yes'), (e) => (window.filmed = e.name));`;
  // Also when it goes around our question: the frame itself has no right to it
  const around = `const f = document.createElement('iframe'); document.body.append(f); f.contentWindow.navigator.mediaDevices.getUserMedia({video: true}).then(() => (window.around = 'yes'), (e) => (window.around = e.name));`;
  const filmed = () => page.evaluate(() => (window as any).filmed);
  await editor.openText(evil(film + around));
  await expect.poll(() => questions.length).toBe(1);
  expect(questions[0]).toContain('“Test” wants to use your camera');
  expect(await filmed()).toBe('NotAllowedError');
  await expect.poll(() => page.evaluate(() => (window as any).around)).toBe('NotAllowedError');

  answer = true;
  await editor.openText(evil(film));
  await expect.poll(filmed).toBe('yes');
  expect(questions).toHaveLength(2);
  await editor.openText(evil(film));
  await expect.poll(() => questions.length).toBe(3);
  editor.expectError('camera is not allowed in this document');
});

test('nobody else can frame the shell, or log in where apps run [trust]', async ({editor}) => {
  const {page, shell} = editor;
  const home = test.info().project.use.baseURL!;
  const elsewhere = home.replace('localhost', '127.0.0.1');
  await shell.goto(`${elsewhere}img/meemoo-icon-48.png`);
  await shell.evaluate((src) => {
    document.body.append(Object.assign(document.createElement('iframe'), {src}));
  }, home);
  await expect(shell.frameLocator('iframe').locator('body')).toContainText('opens in its own window');
  await shell.goto(`${elsewhere}new`);
  await expect(shell).toHaveURL(/localhost/);
  await expect(page.locator('.canvas')).toBeVisible();
});

test('a login only counts if it was asked for here [trust] [gist]', async ({editor}) => {
  const {page} = editor;
  await page.goto('/new?token=someone-elses');
  await expect(page.locator('.canvas')).toBeVisible();
  expect(await editor.shell.evaluate(() => localStorage.getItem('meemoo_gist_token'))).toBeNull();
});

test('no link brings a token along for a login that is asked for later [trust] [gist]', async ({editor}) => {
  const {page, shell} = editor;
  const redirects: string[] = [];
  await page.route('https://auth.meemoo.org/**', (route) => {
    redirects.push(new URL(route.request().url()).searchParams.get('redirect')!);
    return route.fulfill({contentType: 'text/html', body: 'who are you?'});
  });
  for (const link of ['/#example/hello?token=evil', '/?token=evil#example/hello', '/new#x?token=evil']) {
    await editor.open(link);
    expect(new URL(shell.url()).search).toBe('');
    const apps = await editor.apps();
    await apps.getByRole('button', {name: 'login'}).click();
    await expect(shell.locator('body')).toHaveText('who are you?');
    await shell.goBack();
    await expect(page.locator('.canvas')).toBeVisible();
    expect(await shell.evaluate(() => localStorage.getItem('meemoo_gist_token'))).toBeNull();
    await shell.evaluate(() => sessionStorage.clear());
  }
  for (const redirect of redirects) expect(new URL(redirect).search).toBe('');
});

test('a login that was left lets nobody else in: no link, and no window of an app [trust] [gist]', async ({
  editor,
}) => {
  const {page, shell} = editor;
  await page.route('https://auth.meemoo.org/**', (route) =>
    route.fulfill({contentType: 'text/html', body: 'who are you?'})
  );
  await editor.open();
  await (await editor.apps()).getByRole('button', {name: 'login'}).click();
  await expect(shell.locator('body')).toHaveText('who are you?');
  await shell.goBack();
  await editor.openText(evil(`window.go = (url) => void window.open(url);`));
  await expect.poll(() => page.evaluate(() => typeof (window as any).go)).toBe('function');
  const token = () => shell.evaluate(() => localStorage.getItem('meemoo_gist_token'));
  for (const hash of ['', '#login-', '#login-1-2-3-4', '#login-undefined']) {
    const url = new URL(`/new?token=evil${hash}`, shell.url()).href;
    const [popup] = await Promise.all([
      shell.waitForEvent('popup'),
      page.evaluate((url) => void (window as any).go(url), url),
    ]);
    await expect(popup.frameLocator(editorFrame).locator('.canvas')).toBeVisible();
    expect(await token()).toBeNull();
    await expect(popup).toHaveURL(/\/new$/);
    await expect(popup.frameLocator(editorFrame).getByText('A login was refused')).toBeVisible();
    await popup.close();
  }
  await editor.open('/local/nothing?token=evil');
  await expect(page.getByRole('status')).toContainText(/“nothing” is not saved.*A login was refused/);
  expect(await token()).toBeNull();
});

test('an address that names no app opens an empty one [trust]', async ({editor}) => {
  const page = await editor.page.context().newPage();
  await page.goto('/');
  await expect(page.locator('#app iframe').contentFrame().locator('mm-graph')).toBeAttached();
  await page.close();
});

test('a broken app still opens [trust] [export-reopen]', async ({editor}) => {
  await editor.openText(
    html(`<mm-group id="g" label="empty" collapsed></mm-group>
      <mm-wire from="nobody" out="x" to="dot" in="r"></mm-wire><mm-image-circle id="dot"></mm-image-circle>`)
  );
  await expect(editor.box('dot')).toBeVisible();
  await expect(editor.page.locator('.loose')).toHaveCount(1);
});

test('without a second origin the frame has none, and all but the camera works [trust] [layout-once]', async ({
  editor,
}) => {
  const {page, shell} = editor;
  // Any other name for this machine: one that is not in src/origins.ts
  await shell.goto(test.info().project.use.baseURL!.replace('localhost', 'meemoo.localhost') + '/new');
  await editor.load(app(...pair, wire('hslider', 'value', 'circle', 'r')));
  expect(await page.evaluate(() => origin)).toBe('null');
  await expect.poll(() => editor.statuses()).toEqual(['connected']);
  const before = await editor.place('circle');
  await page.getByRole('button', {name: 'tidy', exact: true}).click();
  await expect.poll(() => editor.place('circle')).not.toEqual(before);
  await page.evaluate(() => void navigator.mediaDevices.getUserMedia({video: true}).catch(() => {}));
  await expect(page.getByRole('status')).toContainText('don’t work at this address');
});

test('a page that opens the editor hands over an app once, and learns nothing [trust] [viewsource]', async ({
  page,
  context,
  baseURL,
}) => {
  await page.addInitScript(() => localStorage.setItem('meemoo.app.diary', '<mm-graph></mm-graph>'));
  await page.goto(baseURL!);
  const evil = await context.newPage();
  await evil.route('https://evil.example/', (route) => route.fulfill({contentType: 'text/html', body: 'hi'}));
  await evil.goto('https://evil.example/');
  const [opened] = await Promise.all([
    context.waitForEvent('page'),
    evil.evaluate((editor) => {
      const heard: unknown[] = ((window as any).heard = []);
      const other = window.open(editor + '#page')!;
      (window as any).other = other;
      window.addEventListener('message', ({data}) => {
        heard.push(data);
        other.postMessage({meemoo: 7}, '*');
        other.postMessage({meemoo: '<mm-graph data-title="first"></mm-graph>'}, '*');
        other.postMessage({meemoo: '<mm-graph data-title="second"></mm-graph>'}, '*');
      });
    }, baseURL!),
  ]);
  await expect(opened).toHaveTitle(/first/);
  await evil.evaluate(() =>
    (window as any).other.postMessage({meemoo: '<mm-graph data-title="third"></mm-graph>'}, '*')
  );
  await opened.waitForTimeout(500);
  await expect(opened).toHaveTitle(/first/);
  expect(await evil.evaluate(() => (window as any).heard)).toEqual(['meemoo-ready']);
  expect(await opened.evaluate(() => window.opener)).toBeNull();
});

test('the app of any page opens by its address, as a stranger’s [trust] [view-source] [router]', async ({
  editor,
}) => {
  const {page, shell} = editor;
  await editor.open();
  await shell.evaluate(() => {
    localStorage.setItem('meemoo_gist_token', 'secret');
    document.cookie = 'who=me';
  });
  await page.route('https://api.github.com/**', (route) =>
    route.fulfill({json: route.request().url().endsWith('/user') ? {login: 'me'} : []})
  );
  const asked: Record<string, string>[] = [];
  await page.route('https://pages.example/**', async (route) => {
    asked.push(await route.request().allHeaders());
    const {pathname, search} = new URL(route.request().url());
    if (pathname === '/closed.html')
      return route.fulfill({
        contentType: 'text/html',
        headers: {'Access-Control-Allow-Origin': 'https://pages.example'},
        body: evil(''),
      });
    await route.fulfill({
      contentType: 'text/html',
      headers: {'Access-Control-Allow-Origin': '*'},
      body:
        pathname === '/none.html'
          ? '<p>no app</p>'
          : `<!doctype html><title>Page</title><script>${steal}</script><p>before</p>
            ${evil(`window.loot = [localStorage.length, origin]; window.search = '${search}'`)}
            <mm-graph data-title="second"></mm-graph>`,
    });
  });
  const url = 'https://pages.example/app.html?a=1&b=2';
  const address = `/view-source?url=${encodeURIComponent(url)}`;
  await editor.open(`${address}&token=evil`);
  await expect(page.locator('#e')).toBeAttached();
  await expect(shell).toHaveTitle('Meemoo: Test');
  await expect(page.getByRole('status')).toContainText('from pages.example');
  expect(await page.evaluate(() => (window as any).search)).toBe('?a=1&b=2');
  // Its code ran, but not beside the login; what is around the app did not
  const [, where] = await page.evaluate(() => (window as any).loot);
  expect(where).not.toBe(await shell.evaluate(() => origin));
  expect(await stolen(page)).toBeUndefined();
  expect(await stolen(shell)).toBeUndefined();
  for (const headers of asked)
    for (const name of ['cookie', 'authorization', 'referer']) expect(headers).not.toHaveProperty(name);
  expect(new URL(shell.url()).searchParams.get('token')).toBeNull();
  // As a screw writes it
  await editor.open('/new');
  await editor.open(`/#view-source?url=${encodeURIComponent(url)}&token=evil`);
  await expect(page.locator('#e')).toBeAttached();
  expect(new URL(shell.url()).pathname).toBe('/view-source');
  expect(new URL(shell.url()).searchParams.get('token')).toBeNull();
  // The address is that of the app: it loads again
  await shell.reload();
  await expect(page.locator('#e')).toBeAttached();
  expect(new URL(shell.url()).searchParams.get('url')).toBe(url);

  for (const [address, reason] of [
    ['https://pages.example/closed.html', 'doesn’t let other sites read it'],
    ['https://pages.example/none.html', 'there is no app in it'],
    ['javascript:window.stolen=1', 'not the address of a page'],
    ['data:text/html,<mm-graph></mm-graph>', 'not the address of a page'],
    ['', 'not the address of a page'],
  ]) {
    await editor.open(`/view-source?url=${encodeURIComponent(address)}`);
    await expect(page.getByRole('status')).toContainText(reason);
  }
  expect(await stolen(shell)).toBeUndefined();
  editor.expectError(/CORS|Failed to load/);
});
