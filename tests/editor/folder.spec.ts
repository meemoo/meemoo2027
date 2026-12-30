// A plain build, in a folder of a server that knows nothing of our addresses.
import {tmpdir} from 'node:os';
import {mkdtempSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {build, preview} from 'vite';
import {expect, test} from './editor.ts';

test('a build works in any folder, with addresses that load again, and pages of the examples [router] [deployment] [example-pages]', async ({
  editor,
}) => {
  test.skip(!process.env.BUILD, 'only for npm run test:build');
  test.setTimeout(60_000);
  const {page} = editor;
  const outDir = mkdtempSync(join(tmpdir(), 'meemoo-'));
  await build({logLevel: 'error', build: {outDir: join(outDir, 'sub'), emptyOutDir: true}});
  const server = await preview({appType: 'mpa', build: {outDir}, preview: {port: 0, strictPort: false}});
  try {
    const {port} = server.httpServer.address() as {port: number};
    await page.goto(`http://localhost:${port}/sub/#example/hello`);
    await expect(editor.nodes().first()).toBeVisible();
    await (await editor.apps()).getByRole('link', {name: 'mirror', exact: true}).click();
    await expect(editor.box('cam')).toBeVisible();
    await expect(page).toHaveURL(`http://localhost:${port}/sub/#example/mirror`);
    await page.reload();
    await expect(editor.box('cam')).toBeVisible();
    await editor.shell.goto(`http://127.0.0.1:${port}/sub/examples/hello.html`);
    await expect(editor.shell.locator('mm-image-circle canvas')).toBeVisible();
    await editor.shell.locator('mm-viewsource a').click();
    await expect(page).toHaveURL(`http://localhost:${port}/sub/#example/hello`);
    await expect(editor.nodes().first()).toBeVisible();
  } finally {
    await server.close();
    rmSync(outDir, {recursive: true});
  }
});
