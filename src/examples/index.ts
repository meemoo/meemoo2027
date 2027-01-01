// Example apps. New ones are saved pages; those of 2012 are still the JSON
// they were, which keeps the importer in daily use.
import {about} from './about.ts';

const html = import.meta.glob('./*.html', {query: '?raw', import: 'default'}) as Record<
  string,
  () => Promise<string>
>;
const json = import.meta.glob('./2012/*.json', {query: '?raw', import: 'default'}) as Record<
  string,
  () => Promise<string>
>;

export interface Example {
  key: string;
  about: string;
  old: boolean;
  read: () => Promise<string>;
}
const order = Object.keys(about);
/** One that is not in the list yet comes last. */
const placeOf = ({key}: Example) => (key in about ? order.indexOf(key) : order.length);
const read = (files: typeof html, old: boolean): Example[] =>
  Object.entries(files)
    .map(([path, load]) => {
      const key = path.replace(/^.*\/|\.\w+$/g, '');
      return {key, about: about[key]?.about ?? '', old, read: load};
    })
    .sort((a, b) => placeOf(a) - placeOf(b));
export const examples: Example[] = [...read(html, false), ...read(json, true)];
