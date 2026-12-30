// Checks the borders that AGENTS.md draws (rules 1 to 4, and 6): which folder may
// import what, and what only a few files may do. Where a new exception is right,
// it goes in here with its reason.
import {existsSync} from 'node:fs';
import {list, read} from './nodes.ts';

/** All that these may import: folders, files and packages. What isn't listed here is free. */
const mayImport: Record<string, string[]> = {
  'elements/': ['elements/'],
  'src/model/': ['src/model/', 'src/util.ts'],
  // Beside the login: nothing that parses an app
  'src/shell/': [
    'src/shell/',
    'src/bridge.ts',
    'src/origins.ts',
    'src/examples/',
    'src/util.ts',
    'themes/index.css',
    'preact',
    '@preact/signals',
  ],
  // What those lean on leans on nothing
  'src/examples/': ['src/examples/'],
  'src/bridge.ts': [],
  'src/origins.ts': [],
  'src/util.ts': [],
};
/** Only its own page loads the shell. The way to it is src/bridge.ts. */
const closed = 'src/shell/';

/** What only these files of src/ do, and what for. */
const only: {what: string; instead: string; pattern: RegExp; files: Record<string, string>}[] = [
  {
    what: 'measures the page',
    instead: 'positions come from src/view/geometry.ts',
    pattern:
      /\b(getBoundingClientRect|getClientRects|ResizeObserver|(offset|client|scroll)(Width|Height)|offset(Top|Left))\b/,
    files: {
      'src/view/Canvas.tsx': 'how wide the list may be',
      'src/view/camera.ts': 'the part of the window the canvas is in',
      'src/view/addNode.ts': 'the middle of that',
      'src/view/navigation.ts': 'whether what is under the wheel scrolls',
      'src/view/TextField.tsx': 'a field as high as its text',
    },
  },
  {
    what: 'moves elements that run',
    instead: 'order is `z-index` on the canvas, and `order` in the list',
    pattern: /\b(moveBefore|insertBefore)\(/,
    files: {
      'src/view/Nodes.tsx': 'nodes that change groups, or their place in the list',
      'src/runtime/boxes.ts': 'the same, in a box',
    },
  },
  {
    what: 'uses the storage of the browser',
    instead: 'where apps run there may be none: use `storage` of src/host.ts',
    pattern: /\b(localStorage|sessionStorage|indexedDB)\b/,
    files: {
      'src/shell/savedApps.ts': 'saved apps',
      'src/shell/prefs.ts': 'preferences',
      'src/shell/github.ts': 'the login',
      'src/shell/imgur.ts': 'the list of public images',
    },
  },
];

/** The code, with comments left out and lines kept. */
const withoutComments = (code: string) =>
  code.replace(/\/\*[\s\S]*?\*\//g, (text) => text.replace(/[^\n]/g, '')).replace(/^\s*\/\/.*$/gm, '');
/** Prettier writes them all like this: at the start of a line, or as a call. */
const imports = /(?:^(?:import|export|\})[^'"]*\bfrom |^import |\bimport\(\s*)'([^']+)'/g;
/** A path from the root, or the name of a package. */
const resolve = (from: string, to: string) =>
  to.startsWith('.') ? new URL(to, `file:///${from}`).pathname.slice(1) : to;
const isIn = (path: string, place: string) =>
  path === place || (place.endsWith('/') ? path.startsWith(place) : path.startsWith(place + '/'));

const problems: string[] = [];
const files = [
  ...(await list('elements/', '.js')).filter((file) => !file.startsWith('elements/vendor/')),
  ...(await list('src/', '.ts')),
  ...(await list('src/', '.tsx')),
];
for (const file of files) {
  const lines = withoutComments(await read(file)).split('\n');
  const place = Object.keys(mayImport).find((item) => isIn(file, item));
  lines.forEach((line, index) => {
    const at = `${file}:${index + 1}`;
    for (const [, to] of line.matchAll(imports)) {
      const path = resolve(file, to);
      // In the text of a template for new nodes; tsc knows the ones that are really missing
      if (to.startsWith('.') && !existsSync(new URL(`../${path}`, import.meta.url))) continue;
      if (place && !mayImport[place].some((item) => isIn(path, item)))
        problems.push(`${at}: ${place} may not import ${path}`);
      if (isIn(path, closed) && !isIn(file, closed))
        problems.push(`${at}: only its own page may import ${path}; ask through src/bridge.ts`);
    }
    if (!file.startsWith('src/')) return;
    for (const {what, instead, pattern, files: known} of only)
      if (!known[file] && pattern.test(line)) problems.push(`${at}: ${what}; ${instead}`);
  });
}
// An exception that is no longer needed would let the next one in unseen
for (const {what, pattern, files: known} of only)
  for (const file of Object.keys(known)) {
    const code = files.includes(file) ? withoutComments(await read(file)) : '';
    if (!pattern.test(code)) problems.push(`scripts/check-borders.ts: ${file} no longer ${what}`);
  }

for (const problem of problems) console.error(`✗ ${problem}`);
if (problems.length) process.exit(1);
console.log(`✓ borders of ${files.length} files`);
