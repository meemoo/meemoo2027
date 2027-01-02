// Elements of another repository, by the address of one: …/elements/nodes/chimera-lyrics.js. They
// are written as if they were in elements/ here. What they import is ours if we have it, so that
// there is one of each (two lib/sound.js would not hear each other), and else from beside them.
// In a page mm-graph.js does the same.
import {fileOf} from '../model/sources.ts';
import {readUnit} from '../model/unit.ts';
import {hasFile, importFile} from './modules.ts';

/** Where the elements/ with this module is, if it is in one. */
export const rootOf = (address: string) => address.match(/^(.*\/)elements\/nodes\/[\w-]+\.js$/)?.[1];

const texts = new Map<string, Promise<string>>();
export function readFrom(root: string, path: string): Promise<string> {
  const address = root + path;
  if (!texts.has(address)) {
    const text = fetch(address).then((answer) => {
      if (!answer.ok) throw new Error(`${address}: ${answer.status}`);
      return answer.text();
    });
    texts.set(address, text);
    text.catch(() => texts.delete(address));
  }
  return texts.get(address)!;
}

const running = new Map<string, Promise<Record<string, unknown>>>();
function run(root: string, path: string): Promise<Record<string, unknown>> {
  if (hasFile(path)) return importFile(path)!;
  const address = root + path;
  if (!running.has(address)) {
    const result = evaluate(root, path);
    running.set(address, result);
    result.catch(() => running.delete(address));
  }
  return running.get(address)!;
}

async function evaluate(root: string, path: string) {
  const {imports, exports, body} = readUnit(path, await readFrom(root, path));
  const modules = await Promise.all(
    imports.map(({from, web}) => (web ? import(/* @vite-ignore */ from) : run(root, from)))
  );
  const header = imports.map(({take}, i) => (take ? `const ${take} = $modules[${i}];` : '')).join(' ');
  return new Function(
    '$modules',
    `"use strict"; ${header} ${body}\nreturn {${exports.join(', ')}};\n//# sourceURL=${root}${path}`
  )(modules);
}

const roots = new Map<string, string>();

/** Runs the module of an element from elsewhere. */
export const importNode = (address: string, tag: string) => {
  const root = rootOf(address);
  if (!root) return import(/* @vite-ignore */ address);
  roots.set(tag, root);
  return run(root, fileOf(tag));
};

/** The address of an element that the box with this tag is made of, if that is beside it and not ours. */
export function besideBox(box: string, tag: string): string | undefined {
  const root = roots.get(box);
  return root && tag.includes('-') && !hasFile(fileOf(tag)) ? root + fileOf(tag) : undefined;
}
