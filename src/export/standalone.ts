// Saves an app as a page that needs nothing else: its markup, with its own
// style in it, and the modules of the nodes it uses. The same file opens in the
// editor again. The editor's theme stays behind: how an app looks is up to it.
import {emptyDoc, hasScrew, type Doc} from '../model/doc.ts';
import {remove} from '../model/edits.ts';
import {toHtml} from '../model/html.ts';
import {insideOf, kindsFor} from '../model/kinds.ts';
import {fileOf, neededSources} from '../model/sources.ts';
import {readFrom, rootOf} from '../runtime/elsewhere.ts';
import {hasFile, readFile} from '../runtime/modules.ts';
import {can} from '../host.ts';
import {shellAddress} from '../shell.ts';
import {embedImages} from './embed.ts';
import {link} from './link.ts';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// Not a look, but what the elements are made for. In the layer of their own
// styles, so any rule of the app wins.
const pageCss = '@layer mm { mm-graph, mm-graph * { box-sizing: border-box; } }';

/** Without definitions that nothing in the app is made of. */
function onlyUsed(doc: Doc): Doc {
  const used = kindsFor(
    doc,
    insideOf(doc).nodes.map((node) => node.tag)
  );
  const unused = doc.groups.filter((group) => group.kind && !used.includes(group));
  return unused.length
    ? remove(
        doc,
        unused.map((group) => group.id)
      )
    : doc;
}

/** Its own screws open the editor it was saved in. */
const withEditor = (doc: Doc): Doc => ({
  ...doc,
  nodes: doc.nodes.map((node) =>
    node.tag === 'mm-viewsource' ? {...node, attrs: {...node.attrs, editor: shellAddress}} : node
  ),
});

/** The modules that this app is made of, as one script that ends with the definition of its boxes. */
async function scriptOf(embedded: Doc, others: string[] = []) {
  const kinds = new Set(embedded.groups.map((group) => group.kind));
  const tags = [...new Set(embedded.nodes.map((node) => node.tag))].filter((tag) => !kinds.has(tag));
  // Only the own nodes in use, or used by one of those
  const own = neededSources(embedded.sources, tags);
  const doc = {...embedded, sources: Object.fromEntries(own.map((tag) => [tag, embedded.sources[tag]]))};
  const written = new Map(own.map((tag) => [fileOf(tag), doc.sources[tag]]));
  const roots = new Map<string, string>(); // where the files of others are
  for (const {tag, attrs} of doc.nodes) {
    const root = rootOf(attrs['data-module'] ?? '');
    if (root && !hasFile(fileOf(tag))) roots.set(fileOf(tag), root);
  }
  const entries = tags.map(fileOf).filter((path) => written.has(path) || hasFile(path) || roots.has(path));
  const hasBoxes = embedded.groups.some((group) => group.kind);
  // Linking follows the imports, so a node of one's own brings along the
  // built-in elements it extends
  const code = await link(
    [...others, 'elements/mm-graph.js', ...entries, ...(hasBoxes ? ['elements/mm-box.js'] : [])],
    (path, by) => {
      if (written.has(path)) return written.get(path)!;
      if (hasFile(path)) return readFile(path);
      const root = roots.get(path) ?? roots.get(by!);
      if (!root) return readFile(path);
      roots.set(path, root);
      return readFrom(root, path);
    }
  );
  const elsewhere = [
    ...new Set(doc.nodes.map((node) => node.attrs['data-module']).filter((url) => url && !rootOf(url))),
  ];
  return {doc, code, elsewhere, hasBoxes};
}

/** A box as a module of its own: any page that loads it has the element. */
export async function elementModule(source: Doc, tag: string): Promise<string> {
  const kinds = kindsFor(source, [tag]);
  const parts = kinds.map((kind) => insideOf(source, kind));
  const only: Doc = {
    ...source,
    info: emptyDoc().info,
    nodes: parts.flatMap((part) => part.nodes),
    groups: [...kinds, ...parts.flatMap((part) => part.groups)],
    wires: parts.flatMap((part) => part.wires),
  };
  const {doc, code, elsewhere} = await scriptOf(await embedImages(only));
  const markup = toHtml({...doc, sources: {}}).replace(/[\\`]|\$(?={)/g, '\\$&');
  return `// <${tag}>, made with Meemoo: https://meemoo.org/
//
//   <script type="module" src="${tag}.js"></script>
//   <${tag}></${tag}>
//
// What it is made of is at the end; the code that runs it comes first. Paste
// the markup on the canvas of the editor to change it.
${elsewhere.map((url) => `import '${url}';\n`).join('')}
${code}
const page = document.createElement('template');
page.innerHTML = \`
${markup}\`;
$mm_box.defineBoxes(page.content);
`;
}

export async function standalone(source: Doc): Promise<string> {
  const own = hasScrew(source);
  const {doc, code, elsewhere, hasBoxes} = await scriptOf(
    withEditor(onlyUsed(await embedImages(source))),
    // The screw first: it keeps the app as it was written
    own || can.save ? [fileOf('mm-viewsource')] : []
  );
  // Last: a box is defined once the elements it is made of are there
  const define = hasBoxes ? '\n$mm_box.defineBoxes(document);\n' : '';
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
${can.save && !own ? `<mm-viewsource editor="${escape(shellAddress)}"></mm-viewsource>\n` : ''}
<script type="module">
${code}${define}</script>
${elsewhere.map((url) => `<script type="module" src="${escape(url)}"></script>\n`).join('')}</body>
</html>
`;
}
