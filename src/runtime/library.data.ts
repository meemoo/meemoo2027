// The library menu: which nodes there are, in the order of 2012.
// Titles repeat those of the nodes, so that the menu opens without loading 60
// modules; `npm run check` compares them. Descriptions here say what a node is
// good for.
import {singer} from '../model/chimera.ts';

export interface LibraryItem {
  tag: string;
  title: string;
  description: string;
  /** For nodes that load a page: its address. */
  src?: string;
  /** For an element of another repository: the address of its module. */
  module?: string;
}

export const everything: Record<string, LibraryItem[]> = {
  image: [
    {
      tag: 'mm-camera',
      title: 'camera',
      description: 'webcam (cam) with snapshots and an onion skin: a box, take its lid off',
    },
    {
      tag: 'mm-image-paint',
      title: 'paint',
      description: 'paint on, trace, or cut out an image',
    },
    {
      tag: 'mm-image-transform',
      title: 'transform',
      description: 'scale, translate, and/or rotate image (centered)',
    },
    {
      tag: 'mm-image-fit',
      title: 'fit',
      description: 'scale and crop an image to fit the given size. easy way to make thumbnails.',
    },
    {
      tag: 'mm-image-blend',
      title: 'blend',
      description: 'one picture over another, with opacity: an onion skin',
    },
    {
      tag: 'mm-image-crop',
      title: 'crop',
      description: 'crop an image to a rectangle',
    },
    {
      tag: 'mm-image-rectangle',
      title: 'rectangle',
      description: 'draw a rectangle',
    },
    {tag: 'mm-image-circle', title: 'circle', description: 'draw a circle'},
    {
      tag: 'mm-image-triangle',
      title: 'triangle',
      description: 'draw a triangle',
    },
    {tag: 'mm-image-text', title: 'text', description: 'draw text to a canvas'},
    {tag: 'mm-video-player', title: 'video', description: 'HTML5 video player'},
    {
      tag: 'mm-video-camera',
      title: 'camera source',
      description: 'only the picture of a camera, to build with',
    },
    {
      tag: 'mm-image-file',
      title: 'choose image',
      description: 'a button to choose an image from this device',
    },
    {
      tag: 'mm-image-in',
      title: 'image',
      description: 'hold a canvas or get image from url or service',
    },
    {
      tag: 'mm-image-layers',
      title: 'layers',
      description: 'make a stack of images',
    },
    {
      tag: 'mm-image-mapper',
      title: 'mapper',
      description: 'projection mapping corner pin image warp',
    },
    {
      tag: 'mm-animation',
      title: 'animation',
      description: 'collects pictures as frames, and plays them: a box, take its lid off',
    },
    {
      tag: 'mm-animation-frames',
      title: 'frames',
      description: 'only keeps the frames of an animation, to build with',
    },
    {
      tag: 'mm-animation-player',
      title: 'player',
      description: 'plays the frames of an animation, or shows one',
    },
    {
      tag: 'mm-animation-export',
      title: 'animation export',
      description: 'makes a gif or a spritesheet of an animation, to download: a box, take its lid off',
    },
    {
      tag: 'mm-animation-gif',
      title: 'gif',
      description: 'makes a gif of an animation',
    },
    {
      tag: 'mm-animation-sheet',
      title: 'spritesheet',
      description: 'all frames of an animation in one picture',
    },
    {
      tag: 'mm-view-layers',
      title: 'view layers',
      description: 'show a stack of images',
    },
  ],
  effects: [
    {
      tag: 'mm-image-chromakey',
      title: 'chromakey',
      description: 'greenscreen chromakey',
    },
    {
      tag: 'mm-image-lumakey',
      title: 'lumakey',
      description: 'remove white or black, lumakey',
    },
    {
      tag: 'mm-image-grid',
      title: 'grid',
      description: 'images stack up in a grid',
    },
    {
      tag: 'mm-image-interlace',
      title: 'interlace',
      description: 'interlace images together',
    },
    {
      tag: 'mm-image-slitscan',
      title: 'slitscan',
      description: 'slitscan effect',
    },
    {
      tag: 'mm-image-tile',
      title: 'tile',
      description: 'tile to fill canvas, reflect mirror tile for seamless',
    },
    {
      tag: 'mm-image-particles',
      title: 'particles',
      description: 'make a stream of particles from an image or spritesheet',
    },
    {
      tag: 'mm-image-trails',
      title: 'trails',
      description: 'draws image without clearing, leaving motion trails',
    },
    {
      tag: 'mm-image-monochrome',
      title: 'monochrome',
      description: 'monochrome by atkinson, bayer, floydsteinberg, or no dither',
    },
    {
      tag: 'mm-image-ascii',
      title: 'ascii',
      description: 'ascii text or emoji art',
    },
    {
      tag: 'mm-seriously-exposure',
      title: 'exposure',
      description: 'change image exposure (WebGL)',
    },
    {
      tag: 'mm-seriously-noise',
      title: 'noise',
      description: 'image noise (WebGL)',
    },
    {
      tag: 'mm-seriously-vignette',
      title: 'vignette',
      description: 'image vignette (WebGL)',
    },
    {
      tag: 'mm-webgl-sphere',
      title: 'sphere',
      description: 'map an image onto a sphere (WebGL)',
    },
  ],
  util: [
    {tag: 'mm-util-stats', title: 'stats.js', description: 'fps stats graph'},
    {
      tag: 'mm-image-palette',
      title: 'palette',
      description: 'get color palette from image color quantize',
    },
    {
      tag: 'mm-util-color-hsla',
      title: 'color-hsla',
      description: 'make hsla() css color (hue, saturation, lightness, alpha)',
    },
    {
      tag: 'mm-util-math',
      title: 'math',
      description: 'math equation evaluator',
    },
    {
      tag: 'mm-util-logic',
      title: 'logic',
      description: 'greater than (>) less than (<) equal (==) not equal (!=) logic',
    },
    {
      tag: 'mm-file-download',
      title: 'download',
      description: 'save images and data urls as files',
    },
    {
      tag: 'mm-file-webm',
      title: 'webm',
      description: 'Canvas to WebM video encoder',
    },
    {
      tag: 'mm-string-markov',
      title: 'markov',
      description: 'makes a markov chain based on seed text. useful for gibberish, a kind of cutup method.',
    },
    {
      tag: 'mm-file-lottie',
      title: 'lottie',
      description: 'Canvas animation to lottie.json encoder',
    },
  ],
  flow: [
    {
      tag: 'mm-util-gate',
      title: 'gate',
      description: 'stop the data flow and let one through',
    },
    {
      tag: 'mm-time-throttle',
      title: 'throttle',
      description: 'too many fps? use throttle to limit data rate passing through flow.',
    },
    {
      tag: 'mm-time-delay',
      title: 'delay',
      description: 'holds x values until the next one comes',
    },
    {
      tag: 'mm-util-count',
      title: 'count',
      description: 'count the times that the data input is hit',
    },
    {
      tag: 'mm-util-relay',
      title: 'relay',
      description: 'passes data on: a joint for wires, and a named port for a group',
    },
  ],
  time: [
    {
      tag: 'mm-time-tween',
      title: 'tween',
      description: 'Interpolate between two values.',
    },
    {
      tag: 'mm-time-countdown',
      title: 'countdown',
      description: 'Countdown to a bang.',
    },
    {
      tag: 'mm-time-metronome',
      title: 'metronome',
      description: 'Metronome beats per minute',
    },
    {
      tag: 'mm-time-smooth',
      title: 'smooth',
      description: 'smooth out changes of a number',
    },
  ],
  ui: [
    {
      tag: 'mm-ui-button',
      title: 'button',
      description: 'a button sends a bang, and you can attach a keyboard key',
    },
    {
      tag: 'mm-viewsource',
      title: 'view source',
      description: 'a screw that takes the lid off the app, here and in its saved page',
    },
    {tag: 'mm-ui-hslider', title: 'hslider', description: 'horizontal slider'},
    {tag: 'mm-ui-vslider', title: 'vslider', description: 'vertical slider'},
    {tag: 'mm-ui-number', title: 'number', description: 'simple number box'},
    {
      tag: 'mm-ui-text',
      title: 'text',
      description: 'a text box to save and send text',
    },
    {
      tag: 'mm-ui-textarea',
      title: 'textarea',
      description: 'a multiline text box to edit and send text',
    },
    {
      tag: 'mm-ui-checkbox',
      title: 'checkbox',
      description: 'a checkbox to send boolean on/off',
    },
    {tag: 'mm-ui-select', title: 'select', description: 'a menu to choose one of several'},
    {
      tag: 'mm-ui-xy',
      title: 'xy pad',
      description: 'sends coordinates as percentage',
    },
    {
      tag: 'mm-ui-mouse',
      title: 'mouse',
      description: 'sends mouse coordinates as percentage',
    },
    {
      tag: 'mm-ui-motion',
      title: 'motion',
      description: 'sends device motion (accelerometer) data as percentage (Chrome and iOS only)',
    },
    {tag: 'mm-ui-leap', title: 'leap', description: 'leap motion hand tracker'},
    {
      tag: 'mm-ui-facetracker',
      title: 'facetracker',
      description: 'checks image for face, sends coordinates',
    },
    {
      tag: 'mm-ui-makeymakey',
      title: 'makeymakey',
      description: 'makeymakey board',
    },
    {
      tag: 'mm-audio-mic',
      title: 'mic',
      description: 'HTML5 microphone with getUserMedia.',
    },
  ],
  sound: [
    {
      tag: 'mm-audio-out',
      title: 'audio out',
      description: 'plays the sounds wired to it: every patch ends here',
    },
    {
      tag: 'chimera-singer',
      title: 'singer',
      description:
        'a head that sings your words to a melody, in 3D or 2D (choir, voice, vocal synth): a box, take its lid off',
      module: singer,
    },
    {tag: 'mm-melody-notes', title: 'melody', description: 'write a melody, and drag its notes'},
    {
      tag: 'mm-melody-harmony',
      title: 'harmony',
      description: 'four voices from one melody: soprano, alto, tenor and bass',
    },
    {tag: 'mm-audio-synth', title: 'synth', description: 'plays a melody with a simple tone'},
    {
      tag: 'mm-audio-osc',
      title: 'oscillator',
      description: 'a steady tone, or a slow wave to move others with',
    },
    {tag: 'mm-audio-gain', title: 'mixer', description: 'mix sounds: volume (gain) and left or right (pan)'},
    {tag: 'mm-audio-filter', title: 'filter', description: 'lowpass, highpass and bandpass filter'},
    {tag: 'mm-audio-echo', title: 'echo', description: 'delay with feedback'},
    {tag: 'mm-audio-reverb', title: 'reverb', description: 'a room, or a great hall'},
  ],
  pages: [
    {
      tag: 'mm-iframe',
      title: 'paint',
      description: 'canvas pixel paint',
      src: 'https://forresto.github.io/meemoo-paint/paint.html',
    },
    {
      tag: 'mm-iframe',
      title: 'processing.js',
      description: 'processing code loader',
      src: 'https://forresto.github.io/meemoo-modules/processing.html',
    },
    {
      tag: 'mm-iframe',
      title: 'imgur',
      description: 'image data url to Imgur image sharing service',
      src: 'https://forresto.github.io/meemoo-modules/imgur.html',
    },
    {
      tag: 'mm-iframe',
      title: 'delay',
      description: 'hold a stack of stack of data until buffer is full',
      src: 'https://forresto.github.io/meemoo-modules/delay.html',
    },
    {
      tag: 'mm-iframe',
      title: 'clock',
      description: 'time: hours minutes seconds with percentages',
      src: 'https://forresto.github.io/meemoo-modules/clock.html',
    },
    {
      tag: 'mm-iframe',
      title: 'taptempo',
      description: 'tap out your rhythm, averages last 4 taps',
      src: 'https://forresto.github.io/meemoo-modules/taptempo.html',
    },
    {
      tag: 'mm-iframe',
      title: 'speech2text',
      description: 'speech to text with x-webkit-speech',
      src: 'https://forresto.github.io/meemoo-modules/speech2text.html',
    },
    {
      tag: 'mm-iframe',
      title: 'text2speech',
      description: 'text to speech with speak.js',
      src: 'https://forresto.github.io/meemoo-speak.js/text2speech.html',
    },
  ],
};
