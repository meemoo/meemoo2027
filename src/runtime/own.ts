// Runs the nodes written in an app. A browser defines a tag once and for all,
// so every revision of "my-circle" gets a private name, "my-circle--3"; saved
// pages use the plain one.
import {computed, signal} from '@preact/signals';
import {fileOf, neededSources, retag, tagOf, type Sources} from '../model/sources.ts';
import {lint, readUnit} from '../model/unit.ts';
import {doc} from '../state/document.ts';
import {importFile} from './modules.ts';

export const isOwn = (tag: string) => Object.hasOwn(doc.value.sources, tag);

/** Changes when the code of this tag does, or code it imports. Empty for other tags. */
export const revisionOf = (tag: string, sources: Sources = doc.value.sources) =>
  neededSources(sources, [tag])
    .map((name) => sources[name])
    .join('\0');

interface Loaded {
  tag: string;
  exports: Record<string, unknown>;
}
const loaded = new Map<string, Promise<Loaded>>();
let count = 0;

/** Loads this version of a node's code. Resolves to the tag it runs as; rejects with what is wrong. */
export function loadOwn(sources: Sources, tag: string): Promise<Loaded> {
  const key = `${tag}\0${revisionOf(tag, sources)}`;
  if (!loaded.has(key)) {
    const loading = evaluate(sources, tag);
    loaded.set(key, loading);
    // It may have been the network: try again next time
    loading.catch(() => loaded.delete(key));
  }
  return loaded.get(key)!;
}

async function evaluate(sources: Sources, tag: string): Promise<Loaded> {
  const source = sources[tag];
  const [problem] = lint(source);
  if (problem) throw new Error(`Nodes can’t have ${problem}`);
  const runtimeTag = `${tag}--${++count}`;
  const {imports, exports, body} = readUnit(fileOf(tag), source);
  if (!new RegExp(`\\.define\\(\\s*['"]${tag}['"]`).test(body)) {
    throw new Error(`It must end with ….define('${tag}')`);
  }
  const modules = await Promise.all(
    imports.map(async ({from, web}) => {
      if (web) return import(/* @vite-ignore */ from);
      const other = tagOf(from);
      if (other && Object.hasOwn(sources, other)) {
        if (neededSources(sources, [other]).includes(tag))
          throw new Error(`${tag} and ${other} import each other`);
        return (await loadOwn(sources, other)).exports;
      }
      const builtIn = importFile(from);
      if (!builtIn) throw new Error(`There is no ${from}`);
      return builtIn;
    })
  );
  const header = imports.map(({take}, i) => (take ? `const ${take} = $modules[${i}];` : '')).join(' ');
  // The header shares the first line with the code, so that line numbers hold
  const run = new Function(
    '$modules',
    `"use strict"; ${header} ${retag(body, tag, runtimeTag)}\nreturn {${exports.join(', ')}};\n//# sourceURL=meemoo/${tag}.js`
  );
  const result = run(modules);
  if (!customElements.get(runtimeTag)) throw new Error(`<${tag}> was not defined`);
  return {tag: runtimeTag, exports: result};
}

export interface Problem {
  message: string;
  line?: number;
}
/** What is wrong with a tag's code now. */
export const problems = signal<Record<string, Problem | undefined>>({});

export function report(tag: string, error: unknown) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  // new Function puts two lines before the code
  const line = Number((error as Error)?.stack?.match(new RegExp(`meemoo/${tag}\\.js:(\\d+)`))?.[1]) - 2;
  problems.value = {...problems.peek(), [tag]: {message, ...(line > 0 && {line})}};
}
export function clearProblem(tag: string) {
  if (problems.peek()[tag]) problems.value = {...problems.peek(), [tag]: undefined};
}

/** Own nodes of this app, for the library. */
export const ownNodes = computed(() => Object.keys(doc.value.sources));
