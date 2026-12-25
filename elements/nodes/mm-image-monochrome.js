import {MmImageElement, copyImage, createCanvas, sizeOf} from '../lib/image.js';
import {imageWorker} from '../lib/worker.js';

// Atkinson thanks to https://github.com/ticky/canvas-dither
// and https://github.com/flickr/FlickrDithr
// Bayer parsed from https://en.wikipedia.org/wiki/Ordered_dithering
// Runs in the worker, so it can't use anything from outside.
function dither() {
  const bayer = [
    [15, 135, 45, 165],
    [195, 75, 225, 105],
    [60, 180, 30, 150],
    [240, 120, 210, 90],
  ];

  self.onmessage = ({data: {imageData, threshold, type}}) => {
    // The order of clamping and rounding matters: keep the Uint8ClampedArray
    const {data, width: w} = imageData;
    // Grey luminance, kept in the red channel
    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.floor(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    }
    for (let i = 0; i < data.length; i += 4) {
      if (type === 'none') {
        data[i] = data[i] < threshold ? 0 : 255;
      } else if (type === 'bayer') {
        const x = (i / 4) % w;
        const y = Math.floor(i / 4 / w);
        data[i] = Math.floor((data[i] + bayer[x % 4][y % 4]) / 2) < threshold ? 0 : 255;
      } else if (type === 'floydsteinberg') {
        const pixel = data[i] < 129 ? 0 : 255;
        const error = Math.floor((data[i] - pixel) / 16);
        data[i] = pixel;
        data[i + 4] += error * 7;
        data[i + 4 * w - 4] += error * 3;
        data[i + 4 * w] += error * 5;
        data[i + 4 * w + 4] += error;
      } else {
        // Bill Atkinson's dithering
        const pixel = data[i] < 129 ? 0 : 255;
        const error = Math.floor((data[i] - pixel) / 8);
        data[i] = pixel;
        data[i + 4] += error;
        data[i + 8] += error;
        data[i + 4 * w - 4] += error;
        data[i + 4 * w] += error;
        data[i + 4 * w + 4] += error;
        data[i + 8 * w] += error;
      }
      data[i + 1] = data[i + 2] = data[i];
    }
    self.postMessage(imageData, [data.buffer]);
  };
}

export class MmImageMonochrome extends MmImageElement {
  static info = {
    title: 'monochrome',
    author: 'ticky+flickr+forresto',
    description: 'monochrome by atkinson, bayer, floydsteinberg, or no dither',
  };
  static inputs = {
    image: {type: 'image', description: 'image to dither'},
    type: {
      type: 'string',
      description:
        '"atkinson" is like Mac, "bayer" is like Gameboy, "floydsteinberg" is normal dithering, "none" is black and white with no dithering',
      options: ['atkinson', 'bayer', 'floydsteinberg', 'none'],
      default: 'atkinson',
    },
    threshold: {type: 'float', description: 'percentage grey to go black', default: 0.5, min: 0, max: 1},
    send: {type: 'bang', description: 'send the image'},
  };
  // Scaling a dithered image spoils it, so it keeps its own size
  static css = `
    mm-image-monochrome { overflow: auto; }
    mm-image-monochrome > .mm-canvas { max-width: none; }
  `;

  setup() {
    this.scratch = createCanvas().getContext('2d', {willReadFrequently: true});
    this.worker = imageWorker({
      run: dither,
      job: () => this.sample(),
      done: (imageData) => {
        this.resizeCanvas(imageData.width, imageData.height);
        this.context.putImageData(imageData, 0, 0);
        this.emit('image', this.canvas);
      },
    });
  }

  disconnected() {
    this.worker.stop();
  }

  update() {
    this.worker.run();
  }

  // The pixels of the image for the worker
  sample() {
    const {image, type, threshold} = this.values;
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    copyImage(image, this.scratch.canvas);
    const imageData = this.scratch.getImageData(0, 0, width, height);
    return {imageData, type, threshold: Math.floor(threshold * 255)};
  }
}
MmImageMonochrome.define('mm-image-monochrome');
