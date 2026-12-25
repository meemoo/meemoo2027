// The files of elements/, by path ("elements/nodes/mm-ui-button.js"): as modules
// to run, and as text to read, edit and export. Each is loaded when first needed.
type Files<T> = Record<string, (() => Promise<T>) | undefined>;
const modules = import.meta.glob('../../elements/**/*.js') as Files<Record<string, unknown>>;
const texts = import.meta.glob('../../elements/**/*.js', {query: '?raw', import: 'default'}) as Files<string>;

const key = (path: string) => `../../${path}`;

export const importFile = (path: string) => modules[key(path)]?.();
export const hasFile = (path: string) => key(path) in texts;
export async function readFile(path: string): Promise<string> {
  const read = texts[key(path)];
  if (!read) throw new Error(`There is no ${path}`);
  return read();
}

/** Tags of all built-in nodes. */
export const builtInTags = Object.keys(modules)
  .filter((path) => path.includes('/nodes/'))
  .map((path) => path.replace(/^.*\/|\.js$/g, ''));
