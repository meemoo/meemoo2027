// The examples are pages: src/examples/<name>.html is the app, one script tag for the elements
// it is made of, and what other sites need to show a link to it. It runs from anywhere, as it is.
// Someone who writes one only needs the <mm-graph>: `npm run pictures` puts the rest around it.
//
//   npm run pages -- ../www      copies them to ../www/examples/, for a server
//
// They run apps, so they are for a server without a login, and are no part of the build of the
// editor. The dev server shows them at /examples/, with the elements/ that are here.
import {cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import type {Connect, Plugin} from 'vite';

/** Where these pages are, for the rest of the web. */
export const site = 'https://meemoo.org/';
/** What their screws open, with the address of the page after it: the editor reads the app from there. */
const viewSource = 'https://app.meemoo.org/view-source?url=';
/** The elements of the version in package.json, which is a tag. What is behind such an address never changes. */
const {version} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
export const elementsUrl = `https://cdn.jsdelivr.net/gh/meemoo/meemoo2027@${version}/elements/mm-graph.js`;
export const pictureSize = {width: 1200, height: 630};

const root = new URL('../', import.meta.url);
export const exampleNames = readdirSync(new URL('src/examples/', root))
  .filter((file) => file.endsWith('.html'))
  .map((file) => file.slice(0, -'.html'.length));
const fileOf = (name: string) => new URL(`src/examples/${name}.html`, root);
/** Only the app, without what is around it, and as if its screw knew no editor. */
export function readExample(name: string): string {
  const [app] = readFileSync(fileOf(name), 'utf8').match(/^<mm-graph\b[^]*^<\/mm-graph>/m) ?? [];
  if (!app) throw new Error(`src/examples/${name}.html has no <mm-graph> at the start of a line`);
  return app.replace(/(<mm-viewsource\b[^>]*?) editor="[^"]*"/, '$1') + '\n';
}
/** Taken by scripts/pictures.ts. */
export const pictureOf = (name: string) => new URL(`src/examples/${name}.jpg`, root);

/** What an app says about itself, as it is in the markup: ready to be put in an attribute again. */
export const infoOf = (app: string, key: string) =>
  app.match(/<mm-graph\b[^>]*>/)?.[0].match(new RegExp(`\\sdata-${key}="([^"]*)"`))?.[1] ?? '';

/** The whole page, as it should be in src/examples/. */
function examplePage(name: string): string {
  const app = readExample(name);
  const [title, description, author] = ['title', 'description', 'author'].map((key) => infoOf(app, key));
  const address = `${site}examples/${name}.html`;
  const screw = `<mm-viewsource editor="${viewSource}${address}"`;
  const hasScrew = /<mm-viewsource\b/.test(app);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="author" content="${author}">
<link rel="canonical" href="${address}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Meemoo">
<meta property="og:url" content="${address}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${site}examples/${name}.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="${pictureSize.width}">
<meta property="og:image:height" content="${pictureSize.height}">
<meta property="og:image:alt" content="${title}, an app made with Meemoo, in use">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="https://app.meemoo.org/img/meemoo-icon-48.png">
<!--
  Thanks for viewing source! This page is a Meemoo app: its style, nodes and wires are
  right below, and the one script loads the elements it is made of. Turn the screw in
  the page to open it in the editor.
-->
<script type="module" src="${elementsUrl}"></script>
</head>
<body>

${hasScrew ? app.replace(/<mm-viewsource\b/, screw) : `${app.trimEnd()}\n${screw}></mm-viewsource>\n`}
</body>
</html>
`;
}

export const isComplete = (name: string) => readFileSync(fileOf(name), 'utf8') === examplePage(name);
/** Puts around the app what belongs there, for this version. */
export const complete = (name: string) => writeFileSync(fileOf(name), examplePage(name));

/** The page of the folder itself: a picture of each, that leads to it. */
function indexPage(): string {
  const cards = exampleNames.map((name) => {
    const [title, description] = ['title', 'description'].map((key) => infoOf(readExample(name), key));
    return `<li><a href="${name}.html">
  <img src="${name}.jpg" width="${pictureSize.width}" height="${pictureSize.height}" alt="">
  <h2>${title}</h2>
</a>
<p>${description}</p></li>`;
  });
  const about = 'Small apps made with Meemoo. Turn the screw in one to see how it is wired, and change it.';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Meemoo examples</title>
<meta name="description" content="${about}">
<link rel="canonical" href="${site}examples/">
<link rel="icon" href="https://app.meemoo.org/img/meemoo-icon-48.png">
<style>
:root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif; }
body { max-width: 1200px; margin: 0 auto; padding: 24px 16px; }
ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 32px 24px; margin: 32px 0; padding: 0; list-style: none; }
img { display: block; width: 100%; height: auto; border-radius: 8px; box-shadow: 0 0 0 1px #8886; }
a:is(:hover, :focus-visible) img { box-shadow: 0 0 0 3px #29c6ad; }
h1, h2, p { margin: 0; }
h2 { margin-top: 12px; font-size: 1.25rem; }
</style>
</head>
<body>
<h1><a href="${site}">Meemoo</a> examples</h1>
<p>${about}</p>
<ul>
${cards.join('\n')}
</ul>
</body>
</html>
`;
}

/** Writes `examples/` in `folder`: the pages, their pictures, and one that shows them all. */
export function writePages(folder: string) {
  const out = join(folder, 'examples');
  mkdirSync(out, {recursive: true});
  writeFileSync(join(out, 'index.html'), indexPage());
  for (const name of exampleNames) {
    cpSync(fileOf(name), join(out, `${name}.html`));
    cpSync(pictureOf(name), join(out, `${name}.jpg`));
  }
  return out;
}

const types: Record<string, string> = {html: 'text/html', jpg: 'image/jpeg', js: 'text/javascript'};

/** The same, but with the elements/ and the editor of this server: those someone is working on. */
const serve: Connect.NextHandleFunction = ({url = '', headers: {host = ''}}, response, next) => {
  if (/^\/examples\/(index\.html)?(\?|$)/.test(url)) {
    response.setHeader('Content-Type', types.html);
    return void response.end(indexPage());
  }
  const [, path, ending] =
    url.match(/^\/examples\/((?:elements\/(?:\w+\/)?)?[\w-]+\.(html|jpg|js))(?:\?|$)/) ?? [];
  if (!path) return next();
  const name = path.slice(0, -ending.length - 1);
  const file = ending === 'jpg' ? pictureOf(name) : new URL(path, root);
  if (ending === 'js' ? !path.startsWith('elements/') || !existsSync(file) : !exampleNames.includes(name))
    return next();
  // Of its two names the editor has this one: src/origins.ts
  const editor = `http://${host.replace('127.0.0.1', 'localhost')}/view-source?url=`;
  response.setHeader('Content-Type', types[ending]);
  response.end(
    ending === 'html'
      ? examplePage(name)
          .replace(elementsUrl, 'elements/mm-graph.js')
          .replace(`${viewSource}${site}`, `${editor}http://${host}/`)
      : readFileSync(file)
  );
};

export const examplePages = (): Plugin => ({
  name: 'example-pages',
  configureServer: ({middlewares}) => void middlewares.use(serve),
  configurePreviewServer: ({middlewares}) => void middlewares.use(serve),
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2];
  if (!folder) throw new Error('Where to? npm run pages -- <folder>');
  console.log(`✓ ${writePages(folder)}: ${exampleNames.length} pages`);
}
