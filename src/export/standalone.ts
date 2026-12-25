// Saves an app as a page that needs nothing else: its markup, the modules of
// the nodes it uses, and the theme's look for controls. The same file opens in
// the editor again.
import {theme, type Theme} from '../../themes/index.ts';
import type {Doc} from '../model/doc.ts';
import {toHtml} from '../model/html.ts';
import {fileOf, neededSources} from '../model/sources.ts';
import {hasFile, readFile} from '../runtime/modules.ts';
import {embedImages} from './embed.ts';
import {link} from './link.ts';

const styles = import.meta.glob('../../themes/*/controls.css', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const pageCss = `
html, body { margin: 0; min-height: 100%; }
body { font: 12px Verdana, "DejaVu Sans", sans-serif; }
* { box-sizing: border-box; }
`;

export async function standalone(source: Doc, look: Theme = theme.peek()): Promise<string> {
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
    ['elements/mm-graph.js', ...entries],
    (path) => written.get(path) ?? readFile(path)
  );
  const controls = (await styles[`../../themes/${look.id}/controls.css`]?.()) ?? '';
  const elsewhere = [...new Set(doc.nodes.map((node) => node.attrs['data-module']).filter(Boolean))];
  const {title, description, author} = doc.info;
  // Room for everything, whatever its position on the canvas
  const width = Math.max(0, ...doc.nodes.map((node) => node.x + node.w)) + 20;
  const height = Math.max(0, ...doc.nodes.map((node) => node.y + node.h)) + 20;

  return `<!doctype html>
<html lang="en" data-theme="${look.id}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title || 'Meemoo app')}</title>
<meta name="description" content="${escape(description)}">
${author ? `<meta name="author" content="${escape(author)}">\n` : ''}<meta name="generator" content="Meemoo https://meemoo.org/">
<!--
  Thanks for viewing source! This page is a Meemoo app. The nodes and wires are
  right below; the code that runs them follows. Open this file in the editor at
  https://app.meemoo.org/ to change it (drop it on the canvas).
-->
<style>${pageCss}mm-graph { min-width: ${Math.ceil(width)}px; min-height: ${Math.ceil(height)}px; }
${controls}</style>
</head>
<body>

${toHtml(doc, {'data-theme': look.id})}

<script type="module">
${code}</script>
${elsewhere.map((url) => `<script type="module" src="${escape(url)}"></script>\n`).join('')}</body>
</html>
`;
}
