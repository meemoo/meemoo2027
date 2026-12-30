// Each src/examples/<name>.html as a page of its own, examples/<name>.html: the app as it is
// written, one script tag, and what other sites need to show a link to it. It runs without a
// build of any kind, so elements/ goes along as it is.
import {readdirSync, readFileSync} from 'node:fs';
import type {Connect, Plugin} from 'vite';

/** Where these pages are, for the rest of the web. Not where the login is: they run apps. */
export const site = 'https://run.meemoo.org/';
export const pictureSize = {width: 1200, height: 630};

const root = new URL('../', import.meta.url);
export const exampleNames = readdirSync(new URL('src/examples/', root))
  .filter((file) => file.endsWith('.html'))
  .map((file) => file.slice(0, -'.html'.length));
export const readExample = (name: string) => readFileSync(new URL(`src/examples/${name}.html`, root), 'utf8');

/** What an app says about itself, as it is in the markup: ready to be put in an attribute again. */
export const infoOf = (app: string, key: string) =>
  app.match(/<mm-graph\b[^>]*>/)?.[0].match(new RegExp(`\\sdata-${key}="([^"]*)"`))?.[1] ?? '';

/** @param editor the address of the editor, seen from the page, without the name of the app */
export function examplePage(name: string, app: string, editor: string): string {
  const [title, description, author] = ['title', 'description', 'author'].map((key) => infoOf(app, key));
  const address = `${site}examples/${name}.html`;
  const screw = `<mm-viewsource editor="${editor}${name}"`;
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
<link rel="icon" href="../img/meemoo-icon-48.png">
<!--
  Thanks for viewing source! This page is a Meemoo app: its style, nodes and wires are
  right below, and the one script loads the elements it is made of. Turn the screw in
  the page to open it in the editor.
-->
<script type="module" src="../elements/mm-graph.js"></script>
</head>
<body>

${hasScrew ? app.replace(/<mm-viewsource\b/, screw) : `${app.trimEnd()}\n${screw}></mm-viewsource>\n`}
</body>
</html>
`;
}

/** Of the two names of a dev server, "localhost" stands for app.meemoo.org: see netlify.toml and src/origins.ts. */
const toRunOrigin: Connect.NextHandleFunction = ({url = '', headers: {host = ''}}, response, next) => {
  if (!/^(?!\/src\/).*\/examples\//.test(url) || !/^localhost(:|$)/.test(host)) return next();
  response.writeHead(302, {Location: `http://${host.replace('localhost', '127.0.0.1')}${url}`}).end();
};

export function examplePages(): Plugin {
  let editor = '';
  return {
    name: 'example-pages',
    configResolved({base, command}) {
      // As in src/shell/address.ts: only from the root there are addresses without a "#"
      editor = command === 'build' && base.startsWith('.') ? '../#example/' : '../example/';
    },
    configureServer({middlewares}) {
      middlewares.use(toRunOrigin);
      middlewares.use((request, response, next) => {
        const name = request.url?.match(/^\/examples\/([\w-]+)\.html(?:\?|$)/)?.[1];
        if (!name || !exampleNames.includes(name)) return next();
        response.setHeader('Content-Type', 'text/html');
        response.end(examplePage(name, readExample(name), editor));
      });
    },
    configurePreviewServer({middlewares}) {
      middlewares.use(toRunOrigin);
    },
    generateBundle() {
      for (const name of exampleNames)
        this.emitFile({
          type: 'asset',
          fileName: `examples/${name}.html`,
          source: examplePage(name, readExample(name), editor),
        });
      const elements = readdirSync(new URL('elements/', root), {recursive: true, encoding: 'utf8'});
      for (const file of elements.filter((path) => path.endsWith('.js')))
        this.emitFile({
          type: 'asset',
          fileName: `elements/${file}`,
          source: readFileSync(new URL(`elements/${file}`, root)),
        });
    },
  };
}
