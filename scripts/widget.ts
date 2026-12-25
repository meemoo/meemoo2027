// Builds the editor into one HTML file, dist-widget/meemoo.html, for a Pi Roam
// widget: at most 2 MiB, and nothing it loads may come from Pi itself.
import {readFile, rm, writeFile} from 'node:fs/promises';
import {build} from 'vite';

const root = new URL('../', import.meta.url);
const out = new URL('dist-widget/', root);
process.env.NODE_ENV = 'production';
await build({configFile: new URL('widget/vite.config.mjs', root).pathname, mode: 'widget'});

const types: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  woff: 'font/woff',
  woff2: 'font/woff2',
};
let css = await readFile(new URL('widget.css', out), 'utf8');
for (const [whole, path] of new Set([
  ...css.matchAll(/url\(["']?((?:\.\/|\/)?(?:img|icons|fonts)\/[^"')]+)["']?\)/g),
])) {
  const data = await readFile(new URL('public/' + path.replace(/^\.?\//, ''), root));
  css = css.replaceAll(
    whole,
    `url(data:${types[path.split('.').at(-1)!]};base64,${data.toString('base64')})`
  );
}
const js = await readFile(new URL('widget.js', out), 'utf8');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Meemoo</title>
<style>${css.replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body>
<script type="module">${js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>
</body>
</html>
`;
await writeFile(new URL('meemoo.html', out), html);
await rm(new URL('widget.js', out));
await rm(new URL('widget.css', out));
const size = Buffer.byteLength(html);
console.log(`dist-widget/meemoo.html  ${(size / 1024).toFixed(0)} KB of 2048`);
if (size > 2 * 1024 * 1024) throw new Error('Too large for a widget');
