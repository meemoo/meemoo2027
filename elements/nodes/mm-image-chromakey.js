import {MmImageElement, checkerboard, copyImage, sizeOf} from '../lib/image.js';

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  const delta = max - min;
  const l = (min + max) / 2;
  if (!delta) return [0, 0, l];
  let h = r === max ? (g - b) / delta : g === max ? 2 + (b - r) / delta : 4 + (r - g) / delta;
  h = Math.min(h * 60, 360);
  if (h < 0) h += 360;
  const s = l <= 0.5 ? delta / (max + min) : delta / (2 - max - min);
  return [h / 360, s, l];
}

const unit = (description, value) => ({type: 'float', description, default: value, min: 0, max: 1});

const near = (value, center, range) => value >= center - range && value <= center + range;

// With help from https://timtaubert.de/blog/2012/10/building-a-live-green-screen-with-getusermedia-and-mediastreams/
export class MmImageChromakey extends MmImageElement {
  static info = {title: 'chromakey', description: 'alpha key based on hue'};
  static inputs = {
    image: {type: 'image', description: 'image to key'},
    hue: unit('hue, 0 = red, .33 = green, .67 = blue', 0.33),
    hueRange: unit('hue range plus or minus', 0.2),
    sat: unit('saturation', 0.55),
    satRange: unit('saturation range plus or minus', 0.4),
    lightness: unit('lightness', 0.5),
    lightnessRange: unit('lightness range plus or minus', 0.4),
    send: {type: 'bang', description: 'send the image'},
  };
  static css = checkerboard('mm-image-chromakey');
  static contextOptions = {willReadFrequently: true};

  update() {
    const {context, canvas} = this;
    const {image, hue, hueRange, sat, satRange, lightness, lightnessRange} = this.values;
    const {width, height} = sizeOf(image);
    this.clearCanvas();
    if (!width || !height) return;
    copyImage(image, canvas);
    const frame = context.getImageData(0, 0, width, height);
    const {data} = frame;
    for (let i = 0; i < data.length; i += 4) {
      const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (near(h, hue, hueRange) && near(s, sat, satRange) && near(l, lightness, lightnessRange)) {
        data[i + 3] = 0;
      }
    }
    context.putImageData(frame, 0, 0);
    this.emit('image', canvas);
  }
}
MmImageChromakey.define('mm-image-chromakey');
