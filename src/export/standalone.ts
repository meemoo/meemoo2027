// Saves an app as a page that needs nothing else: its markup, with its own
// style in it, and the modules of the nodes it uses. The same file opens in the
// editor again. The editor's theme stays behind: how an app looks is up to it.
import type {Doc} from '../model/doc.ts';
import {toHtml} from '../model/html.ts';
import {fileOf, neededSources} from '../model/sources.ts';
import {hasFile, readFile} from '../runtime/modules.ts';
import {can} from '../host.ts';
import {shellAddress} from '../shell.ts';
import {embedImages} from './embed.ts';
import {link} from './link.ts';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// Not a look, but what the elements are made for. In the layer of their own
// styles, so any rule of the app wins.
const pageCss = '@layer mm { mm-graph, mm-graph * { box-sizing: border-box; } }';

export async function standalone(source: Doc): Promise<string> {
  const embedded = await embedImages(source);
  const tags = [...new Set(embedded.nodes.map((node) => node.tag))];
  // Only the own nodes in use, or used by one of those
  const own = neededSources(embedded.sources, tags);
  const doc = {...embedded, sources: Object.fromEntries(own.map((tag) => [tag, embedded.sources[tag]]))};
  const written = new Map(own.map((tag) => [fileOf(tag), doc.sources[tag]]));
  const entries = tags.map(fileOf).filter((path) => written.has(path) || hasFile(path));
  // Linking follows the imports, so a node of one's own brings along the
  // built-in elements it extends
  const code = await link(
    // The screw first: it keeps the app as it was written
    [...(can.save ? ['elements/mm-screw.js'] : []), 'elements/mm-graph.js', ...entries],
    (path) => written.get(path) ?? readFile(path)
  );
  const elsewhere = [...new Set(doc.nodes.map((node) => node.attrs['data-module']).filter(Boolean))];
  const {title, description, author} = doc.info;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title || 'Meemoo app')}</title>
<meta name="description" content="${escape(description)}">
${author ? `<meta name="author" content="${escape(author)}">\n` : ''}<meta name="generator" content="Meemoo https://meemoo.org/">
<!--
  Thanks for viewing source! This page is a Meemoo app. Its style, nodes
  and wires are right below; the code that runs them follows. Open this file in the editor at
  https://app.meemoo.org/ to change it (drop it on the canvas).
-->
<style>${pageCss}</style>
</head>
<body>

${toHtml(doc)}
${can.save ? `<mm-screw editor="${escape(shellAddress)}"></mm-screw>\n` : ''}
<script type="module">
${code}</script>
${elsewhere.map((url) => `<script type="module" src="${escape(url)}"></script>\n`).join('')}</body>
</html>
`;
}
