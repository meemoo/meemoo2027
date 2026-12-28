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
const about: Record<string, string> = {
  hello: 'a slider, a circle, a wire',
  lissajous: 'two sines draw a curve that never quite repeats',
  mirror: 'camera, mirrored tiles and Atkinson dither, with its effects in a group',
  'stop-motion': 'camera, a button and an animation: move, capture, repeat',
  quartet: 'four heads sing one melody in harmony',
  intro: 'Meemoo introduction by @aut0mata, 2012, with iframe modules',
  cam2gif: 'a creature looks, remembers, and prints: webcam to animated gif',
  kiosk: 'webcam to animated gif, for an exhibition',
  macro: 'webcam plus two titles',
  flipbook: 'paint doodles to an animated gif',
  camdoodle: 'draw on the camera picture with its own colors',
};
const read = (files: typeof html, old: boolean): Example[] =>
  Object.entries(files).map(([path, load]) => {
    const key = path.replace(/^.*\/|\.\w+$/g, '');
    return {key, about: about[key] ?? '', old, read: load};
  });
export const examples: Example[] = [...read(html, false), ...read(json, true)];
