// The examples are pages: src/examples/<name>.html is the app, one script tag for the elements
// it is made of, and what other sites need to show a link to it. It runs from anywhere, as it is.
// Someone who writes one only needs the <mm-graph>: `npm run pictures` puts the rest around it.
//
//   npm run pages -- ../meemoo.github.io    puts the featured ones there, and a gallery of them
//
// They run apps, so they are for a server without a login, and are no part of the build of the
// editor. The dev server shows them at /examples/, with the elements/ that are here.
import {spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {basename, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import type {Connect, Plugin} from 'vite';
import {about} from '../src/examples/about.ts';

/** Where these pages are, for the rest of the web. */
export const site = 'https://meemoo.org/';
/** The elements of the version in package.json, which is a tag. What is behind such an address never changes. */
const {version} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
export const elementsUrl = `https://cdn.jsdelivr.net/gh/meemoo/meemoo2027@${version}/elements/mm-graph.js`;
/** For links to it elsewhere. */
export const pictureSize = {width: 1200, height: 630};
/** For the gallery. */
export const portraitSize = {width: 780, height: 1040};

const root = new URL('../', import.meta.url);
export const exampleNames = readdirSync(new URL('src/examples/', root))
  .filter((file) => file.endsWith('.html'))
  .map((file) => file.slice(0, -'.html'.length));
/** Those in the gallery of meemoo.org, in this order. The others are for the editor and for tests. */
export const featured = Object.keys(about).filter((name) => about[name].featured);
const fileOf = (name: string) => new URL(`src/examples/${name}.html`, root);
/** Only the app, without what is around it. */
export function readExample(name: string): string {
  const [app] = readFileSync(fileOf(name), 'utf8').match(/^<mm-graph\b[^]*^<\/mm-graph>/m) ?? [];
  if (!app) throw new Error(`src/examples/${name}.html has no <mm-graph> at the start of a line`);
  return app + '\n';
}
/** Both are taken by scripts/pictures.ts, the second one of those that are featured. */
export const pictureOf = (name: string) => new URL(`src/examples/${name}.jpg`, root);
export const portraitOf = (name: string) => new URL(`src/examples/${name}-portrait.jpg`, root);

/** What an app says about itself, as it is in the markup: ready to be put in an attribute again. */
export const infoOf = (app: string, key: string) =>
  app.match(/<mm-graph\b[^>]*>/)?.[0].match(new RegExp(`\\sdata-${key}="([^"]*)"`))?.[1] ?? '';

/** The whole page, as it should be in src/examples/. */
function examplePage(name: string): string {
  const app = readExample(name);
  const [title, description, author] = ['title', 'description', 'author'].map((key) => infoOf(app, key));
  if (!author) throw new Error(`src/examples/${name}.html doesn't say who made it: data-author`);
  const address = `${site}examples/${name}.html`;
  const screw = /<mm-viewsource\b/.test(app) ? '' : '<mm-viewsource></mm-viewsource>\n';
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

${app}${screw}
</body>
</html>
`;
}

export const isComplete = (name: string) => readFileSync(fileOf(name), 'utf8') === examplePage(name);
/** Puts around the app what belongs there, for this version. */
export const complete = (name: string) => writeFileSync(fileOf(name), examplePage(name));

/** The gallery: a picture of each, that leads to it. To be put in a page of the same site. */
const gallery =
  () => `<!-- Written by \`npm run pages\` in meemoo2027: change it there, in src/examples/about.ts -->
<style>
.mm-gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 28px 20px; margin: 20px 0 40px; padding: 0; list-style: none; }
.mm-gallery img { display: block; box-sizing: border-box; width: 100%; height: auto; margin-bottom: 8px; border-radius: 10px; box-shadow: 0 0 0 1px #0002; }
.mm-gallery a:is(:hover, :focus-visible) img { box-shadow: 0 0 0 3px #29c6ad; }
.mm-gallery :is(b, i) { display: block; }
@media (max-width: 600px) { .mm-gallery { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 20px 12px; } }
</style>
<ul class="mm-gallery">
${featured
  .map((name) => {
    const [title, author] = ['title', 'author'].map((key) => infoOf(readExample(name), key));
    return `<li><a href="/examples/${name}.html"><img src="/examples/${name}-portrait.jpg" width="${portraitSize.width}" height="${portraitSize.height}" alt=""><b>${title}</b></a><i>${author}</i></li>`;
  })
  .join('\n')}
</ul>
`;

/** At the address of the folder itself: on to the gallery. */
const toGallery = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Meemoo examples</title>
<link rel="canonical" href="${site}hack-our-apps/">
<meta http-equiv="refresh" content="0; url=/hack-our-apps/">
<a href="/hack-our-apps/">Meemoo examples</a>
</html>
`;

/** Writes the featured examples and the gallery into `folder`, the site of meemoo.org. What else is there stays. */
export function writePages(folder: string) {
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(folder, path)), {recursive: true});
    writeFileSync(join(folder, path), text);
  };
  write('_includes/examples.html', gallery());
  write('examples/index.html', toGallery);
  for (const name of featured)
    for (const file of [fileOf(name), pictureOf(name), portraitOf(name)])
      cpSync(file, join(folder, 'examples', basename(file.pathname)));
}

/** The pages load the elements of the tag of this version: so it has to exist, and have what they need. */
function checkReleased() {
  const tag = `v${version}`;
  const git = (...args: string[]) => spawnSync('git', args, {cwd: root, encoding: 'utf8'});
  if (git('fetch', '--quiet', 'origin', 'tag', tag, '--no-tags').status)
    throw new Error(`GitHub has no tag ${tag} yet: its checks may still run`);
  const changed = git('diff', '--name-only', tag, '--', 'elements', 'src/examples/*.html').stdout.trim();
  if (changed) throw new Error(`Not released yet, as these changed since ${tag}:\n${changed}`);
}

const types: Record<string, string> = {html: 'text/html', jpg: 'image/jpeg', js: 'text/javascript'};

/** The same, but with the elements/ and the editor of this server: those someone is working on. */
const serve: Connect.NextHandleFunction = ({url = '', headers: {host = ''}}, response, next) => {
  if (/^\/examples\/(index\.html)?(\?|$)/.test(url)) {
    response.setHeader('Content-Type', types.html);
    return void response.end(
      `<!doctype html><meta name="viewport" content="width=device-width"><title>Examples</title>${gallery()}`
    );
  }
  const [, path, ending] =
    url.match(/^\/examples\/((?:elements\/(?:\w+\/)?)?[\w-]+\.(html|jpg|js))(?:\?|$)/) ?? [];
  if (!path) return next();
  const name = path.slice(0, -ending.length - 1);
  const file = new URL(ending === 'js' ? path : `src/examples/${path}`, root);
  const known =
    ending === 'js' ? path.startsWith('elements/') : exampleNames.includes(name.replace(/-portrait$/, ''));
  if (!known || !existsSync(file)) return next();
  // Of its two names the editor has this one: src/origins.ts
  const editor = `http://${host.replace('127.0.0.1', 'localhost')}/`;
  response.setHeader('Content-Type', types[ending]);
  response.end(
    ending === 'html'
      ? examplePage(name)
          .replace(elementsUrl, 'elements/mm-graph.js')
          .replace('<mm-viewsource', `$& editor="${editor}"`)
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
  if (!folder || !existsSync(folder))
    throw new Error('Where is the site? npm run pages -- ../meemoo.github.io');
  checkReleased();
  writePages(folder);
  console.log(`✓ ${folder}: examples/ and _includes/examples.html, with ${featured.join(', ')}`);
}
