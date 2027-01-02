// The feature catalog. features.json is the source; this writes FEATURES.md,
// and with --check fails when the catalog, the code and the tests disagree.
// Test titles name the features they cover: "it wires [wire-connect]".
import {access, writeFile} from 'node:fs/promises';
import {everything as library} from '../src/runtime/library.data.ts';
import {list, loadNode, read} from './nodes.ts';

interface Feature {
  id: string;
  area: string;
  title: string;
  about?: string;
  status: 'done' | 'partial' | 'todo' | 'dropped';
  since: '2012' | '2.0';
  code: string[];
  legacy?: string[];
  todo?: string[];
  /** Why a done feature has no tagged test. */
  untested?: string;
  /** A library menu title that differs from the node's own on purpose. */
  libraryTitle?: string;
}
interface Catalog {
  areas: {id: string; title: string; about: string}[];
  features: Feature[];
}

const root = new URL('../', import.meta.url);
const exists = (path: string) =>
  access(new URL(path, root)).then(
    () => true,
    () => false
  );

const {areas, features}: Catalog = JSON.parse(await read('features.json'));

/** Id → what the node says about itself. */
const nodes = new Map<string, {title: string; description: string}>();
for (const file of await list('elements/nodes/', '.js')) {
  const tag = file.slice('elements/nodes/'.length, -'.js'.length);
  nodes.set(tag.replace(/^mm-/, ''), (await loadNode(tag)).info);
}
// Those of other repositories that are in the library
for (const {tag, module} of Object.values(library).flat())
  if (module) nodes.set(tag, (await loadNode(tag)).info);

// --- tags in test titles; "[theme-${id}]" in a loop covers every theme-…
const tags: {pattern: RegExp; text: string; file: string}[] = [];
for (const file of await list('tests/', '.spec.ts')) {
  const titles = (await read(file)).matchAll(/\b(?:test|it)(?:\.[\w.]+)?\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g);
  for (const [, , title] of titles) {
    for (const [, text] of title.matchAll(/\[([a-z](?:[a-z0-9-]|\$\{[^}]*\})*)\]/g)) {
      tags.push({
        pattern: new RegExp(`^${text.replace(/\$\{[^}]*\}/g, '.+')}$`),
        text,
        file,
      });
    }
  }
}
const testsOf = (id: string) => [
  ...new Set(tags.filter((tag) => tag.pattern.test(id)).map((tag) => tag.file)),
];

// --- FEATURES.md

const statuses = ['done', 'partial', 'todo', 'dropped'] as const;
const marks = {done: '✅', partial: '🟡', todo: '⬜', dropped: '➖'};
const cell = (text: string) => text.replace(/</g, '&lt;').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const name = (path: string) => path.split('/').at(-1)!;
const links = (paths: string[]) => paths.map((path) => `[${name(path)}](${path})`).join(' ');
const about = (feature: Feature) => feature.about ?? nodes.get(feature.id)?.description ?? '';

const table = (rows: Feature[]) =>
  [
    '| | Feature | About | Code | Test |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map((feature) => {
      const tests = links(testsOf(feature.id));
      const note = feature.untested ? `untested: ${cell(feature.untested)}` : '';
      const since = feature.since === '2.0' ? ' *(new)*' : '';
      return `| ${marks[feature.status]} | ${cell(feature.title)}<br>\`${feature.id}\`${since} | ${cell(about(feature))} | ${links(feature.code)} | ${tests || note} |`;
    }),
  ].join('\n');

/** Nodes in the order and categories of the library menu. */
function nodeTables(rows: Feature[]) {
  const left = new Set(rows);
  const sections = Object.entries(library).flatMap(([category, items]) => {
    const found = items.flatMap((item) =>
      rows.filter((row) => `mm-${row.id}` === item.tag && left.delete(row))
    );
    return found.length ? [`### ${category}\n\n${table(found)}`] : [];
  });
  if (left.size) sections.push(`### not in the library\n\n${table([...left])}`);
  return sections.join('\n\n');
}

function markdown() {
  const count = (rows: Feature[]) =>
    statuses.map((status) => rows.filter((row) => row.status === status).length);
  const summary = [
    `| Area | ${statuses.map((status) => `${marks[status]} ${status}`).join(' | ')} |`,
    '| --- | ---: | ---: | ---: | ---: |',
    ...areas.map(
      (area) =>
        `| [${area.title}](#${anchor(area.title)}) | ${count(features.filter((item) => item.area === area.id)).join(' | ')} |`
    ),
    `| **all** | ${count(features)
      .map((n) => `**${n}**`)
      .join(' | ')} |`,
  ].join('\n');
  const todos = areas.flatMap((area) => {
    const lines = features
      .filter((item) => item.area === area.id && (item.status === 'partial' || item.status === 'todo'))
      .flatMap((item) =>
        (item.todo ?? []).map((task) => `- [ ] \`${item.id}\` ${task.replace(/</g, '&lt;')}`)
      );
    return lines.length ? [`### ${area.title}\n\n${lines.join('\n')}`] : [];
  });
  const sections = areas.map((area) => {
    const rows = features.filter((item) => item.area === area.id);
    return `## ${area.title}\n\n${area.about}\n\n${area.id === 'nodes' ? nodeTables(rows) : table(rows)}`;
  });
  return `<!-- Generated from features.json by scripts/features.ts. Do not edit. -->
# Features

This is the map of Meemoo and its to-do list, for people and agents. To change it, edit [features.json](features.json) and run \`npm run features\` (\`npm run check\` verifies it against the code and the test titles).

${summary}

## How the parts relate

\`\`\`mermaid
flowchart LR
  storage["Saved apps<br/>local, gist, 2012 JSON"] <--> doc["Document<br/>src/model/doc.ts"]
  doc <--> html["HTML format<br/>src/model/html.ts"]
  panels["Panels<br/>src/panels"] --> store
  canvas["Canvas and wires<br/>src/view"] --> store["Commands and undo<br/>src/state"]
  store --> doc
  doc --> canvas
  layout["ELK layout<br/>src/layout"] --> store
  themes["Themes<br/>themes/"] --> canvas
  canvas --> graph["Runtime<br/>mm-graph, mm-wire"]
  graph <--> nodes["Node elements<br/>elements/nodes"]
  html --> page["Exported page<br/>src/export"]
  graph --> page
  nodes --> page
  themes --> page
\`\`\`

## To do

${todos.join('\n\n')}

Status: ${statuses.map((status) => `${marks[status]} ${status}`).join(', ')}. *(new)* means since 2.0; the rest was in the 2012 app.

${sections.join('\n\n')}
`;
}
/** The id GitHub gives a heading. */
function anchor(title: string) {
  return title
    .toLowerCase()
    .replace(/[^\w\- ]/g, '')
    .replace(/ /g, '-');
}

// --- checks

async function check(): Promise<number> {
  const problems: string[] = [];
  const untagged: string[] = [];
  const ids = new Set<string>();
  for (const feature of features) {
    const {id, status, todo} = feature;
    if (ids.has(id)) problems.push(`${id}: this id is used twice`);
    ids.add(id);
    if (!areas.some((area) => area.id === feature.area))
      problems.push(`${id}: there is no area "${feature.area}"`);
    if (!statuses.includes(status)) problems.push(`${id}: there is no status "${status}"`);
    if ((status === 'partial' || status === 'todo') && !todo?.length)
      problems.push(`${id}: ${status} needs a "todo"`);
    if (status === 'dropped' && !feature.about) problems.push(`${id}: dropped needs the reason in "about"`);
    for (const path of feature.code) if (!(await exists(path))) problems.push(`${id}: there is no ${path}`);
    if (status === 'done' && !testsOf(id).length && !feature.untested) untagged.push(id);
  }
  for (const {text, pattern, file} of tags) {
    if (![...ids].some((id) => pattern.test(id))) problems.push(`${file}: [${text}] is not in features.json`);
  }
  for (const id of nodes.keys()) {
    if (!features.some((item) => item.id === id && item.area === 'nodes'))
      problems.push(`elements/nodes/mm-${id}.js: no feature "${id}"`);
  }
  for (const item of Object.values(library).flat()) {
    // Pages of the library are named after what they load, not after mm-iframe
    if (item.src) continue;
    const id = item.tag.replace(/^mm-/, '');
    const own = nodes.get(id)?.title;
    const expected = features.find((feature) => feature.id === id)?.libraryTitle ?? own;
    if (own === undefined) problems.push(`library.data.ts: there is no node ${item.tag}`);
    else if (item.title !== expected)
      problems.push(`library.data.ts: ${item.tag} is "${item.title}", its static info says "${own}"`);
  }
  const written = await read('FEATURES.md').catch(() => '');
  if (written !== markdown()) problems.push('FEATURES.md is stale: run npm run features');

  for (const problem of problems) console.error(`✗ ${problem}`);
  if (untagged.length) {
    console.error(
      `✗ ${untagged.length} done feature(s) without a test: put the id in a test title in tests/**/*.spec.ts, as [id],`
    );
    console.error(
      '  or give a reason as "untested" in features.json. (Editor features are tested in tests/editor/.)'
    );
    console.error(`  ${untagged.join(' ')}`);
  }
  const failed = problems.length + untagged.length;
  if (!failed) console.log(`✓ ${features.length} features`);
  return failed ? 1 : 0;
}

if (process.argv.includes('--check')) process.exit(await check());
await writeFile(new URL('FEATURES.md', root), markdown());
console.log(
  `✓ FEATURES.md: ${statuses.map((status) => `${features.filter((item) => item.status === status).length} ${status}`).join(', ')}`
);
