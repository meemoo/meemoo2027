// Reads elements/ for the other scripts, without a browser.
import {readFile, readdir} from 'node:fs/promises';
import {link} from '../src/export/link.ts';

const root = new URL('../', import.meta.url);
/** Reads a file of this repository. */
export const read = (path: string) => readFile(new URL(path, root), 'utf8');

/** Paths of the files in a folder, and the folders in it, with this ending. */
export const list = async (folder: string, ending: string) =>
  (await readdir(new URL(folder, root), {recursive: true}))
    .filter((name) => name.endsWith(ending))
    .sort()
    .map((name) => folder + name);

/** Reads a file of elements/, or one of meemoo-chimera that is written as if it were there. */
const readElement = (path: string) =>
  read(path.includes('/chimera') ? `node_modules/meemoo-chimera/${path}` : path);

/** Runs the module of a node with the least possible DOM, and returns its class. */
export async function loadNode(tag: string): Promise<any> {
  const code = await link([`elements/nodes/${tag}.js`], readElement);
  const defined = new Map<string, any>();
  new Function('HTMLElement', 'customElements', code)(class {}, {
    get: (name: string) => defined.get(name),
    define: (name: string, constructor: any) => defined.set(name, constructor),
  });
  return defined.get(tag);
}
