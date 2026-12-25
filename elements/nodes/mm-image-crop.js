import {MmImageElement, sizeOf} from '../lib/image.js';

export class MmImageCrop extends MmImageElement {
  static info = {title: 'crop', author: 'meemoo', description: 'crop an image to x, y, width, height'};
  static inputs = {
    image: {type: 'image', description: 'image to crop and size'},
    x: {type: 'int', min: 0, default: 0},
    y: {type: 'int', min: 0, default: 0},
    width: {type: 'int', min: 1, max: 2000, default: 100},
    height: {type: 'int', min: 1, max: 2000, default: 100},
    // After x, y, width, height, so that a saved rect wins over their defaults
    rect: {type: 'array:f4', description: 'a rectangle array with x, y, width, height'},
    send: {type: 'bang', description: 'send the image'},
  };
  static outputs = {image: {type: 'image', description: 'sized and cropped image', retain: true}};

  onRect(rect) {
    const [x, y, width, height] = rect.map(Math.round);
    Object.assign(this.values, {x, y, width, height});
    this.requestUpdate();
  }

  update() {
    const {image, x, y, width, height} = this.values;
    const size = sizeOf(image);
    if (!size.width || !size.height) return;
    this.resizeCanvas(width, height);
    this.clearCanvas();
    this.context.drawImage(image, x, y, width, height, 0, 0, width, height);
    this.emit('image', this.canvas);
  }
}
MmImageCrop.define('mm-image-crop');
