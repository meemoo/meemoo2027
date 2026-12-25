import {MmImageElement, checkerboard, copyImage, sizeOf} from '../lib/image.js';

export class MmImageLumakey extends MmImageElement {
  static info = {title: 'lumakey', description: 'alpha key based on luma'};
  static inputs = {
    image: {type: 'image', description: 'image to key'},
    threshold: {type: 'float', description: 'luma value, 0-1', default: 0.8},
    invert: {
      type: 'boolean',
      description: 'checked: cut what is darker than the threshold; not checked: what is lighter',
      default: false,
    },
    send: {type: 'bang', description: 'send the image'},
  };
  static css = checkerboard('mm-image-lumakey');
  static contextOptions = {willReadFrequently: true};

  update() {
    const {context, canvas} = this;
    const {image, threshold, invert} = this.values;
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    copyImage(image, canvas);
    const frame = context.getImageData(0, 0, width, height);
    const {data} = frame;
    for (let i = 0; i < data.length; i += 4) {
      // 0.11 for blue, not the usual 0.114: apps are tuned to it
      const luma = (0.299 * data[i] + 0.587 * data[i + 1] + 0.11 * data[i + 2]) / 255;
      if (invert ? luma < threshold : luma >= threshold) data[i + 3] = 0;
    }
    context.putImageData(frame, 0, 0);
    this.emit('image', canvas);
  }
}
MmImageLumakey.define('mm-image-lumakey');
