// Example apps. New ones are saved pages; those of 2012 are still the JSON
// they were, which keeps the importer in daily use.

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
/** In the order of the list: simple ones first, then a bit of everything. */
const about: Record<string, string> = {
  hello: 'a slider, a circle, a wire',
  lissajous: 'two sines draw a curve that never quite repeats',
  mirror: 'camera, mirrored tiles and Atkinson dither, with its effects in a group',
  'recursive-spiral': 'squares inside squares, all the way in: they turn, breathe and change colors',
  cam2gif: 'a creature looks, remembers, and prints: webcam to animated gif',
  'rainbow-roller': 'doodle a stamp, and your strokes with it become wallpaper',
  quartet: 'four heads sing one melody in harmony',
  teleprinter: 'camera or picture, printed in letters you can copy',
  'mic-check': 'low, middle and high tones swell in three inks',
  'one-two-four-eight': 'a picture carries two of itself, and each of those two more',
  'pixel-wiggle': 'you in one bit, with a tail that wiggles',
  'stop-motion': 'camera, a button and an animation: move, capture, repeat',
  intro: 'Meemoo introduction by @aut0mata, 2012, with iframe modules',
  kiosk: 'webcam to animated gif, for an exhibition',
  macro: 'webcam plus two titles',
  flipbook: 'paint doodles to an animated gif',
  camdoodle: 'draw on the camera picture with its own colors',
};
const order = Object.keys(about);
/** One that is not in the list yet comes last. */
const placeOf = ({key}: Example) => (key in about ? order.indexOf(key) : order.length);
const read = (files: typeof html, old: boolean): Example[] =>
  Object.entries(files)
    .map(([path, load]) => {
      const key = path.replace(/^.*\/|\.\w+$/g, '');
      return {key, about: about[key] ?? '', old, read: load};
    })
    .sort((a, b) => placeOf(a) - placeOf(b));
export const examples: Example[] = [...read(html, false), ...read(json, true)];
