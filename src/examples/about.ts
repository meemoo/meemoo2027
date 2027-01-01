// The list of examples, in its order: simple ones first, then a bit of everything.
// The featured ones are also in the gallery of meemoo.org: `npm run pages`.
// Without Vite's features, as Node reads this too.
export const about: Record<string, {about: string; featured?: true}> = {
  hello: {about: 'a slider, a circle, a wire'},
  lissajous: {about: 'two sines draw a curve that never quite repeats'},
  mirror: {about: 'camera, mirrored tiles and Atkinson dither, with its effects in a group'},
  'recursive-spiral': {
    about: 'squares inside squares, all the way in: they turn, breathe and change colors',
    featured: true,
  },
  cam2gif: {about: 'a creature looks, remembers, and prints: webcam to animated gif', featured: true},
  'rainbow-roller': {about: 'doodle a stamp, and your strokes with it become wallpaper', featured: true},
  quartet: {about: 'four heads sing one melody in harmony', featured: true},
  'thin-walls': {
    about: 'press the windows of a house, and its neighbours play together',
    featured: true,
  },
  teleprinter: {about: 'camera or picture, printed in letters you can copy', featured: true},
  'mic-check': {about: 'low, middle and high tones swell in three inks', featured: true},
  'one-two-four-eight': {
    about: 'a picture carries two of itself, and each of those two more',
    featured: true,
  },
  'pixel-wiggle': {about: 'you in one bit, with a tail that wiggles', featured: true},
  'stop-motion': {about: 'camera, a button and an animation: move, capture, repeat'},
  intro: {about: 'Meemoo introduction by @aut0mata, 2012, with iframe modules'},
  kiosk: {about: 'webcam to animated gif, for an exhibition'},
  macro: {about: 'webcam plus two titles'},
  flipbook: {about: 'paint doodles to an animated gif'},
  camdoodle: {about: 'draw on the camera picture with its own colors'},
};
