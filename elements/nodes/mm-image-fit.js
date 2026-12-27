import {MmImageElement, sizeOf, drawCover} from '../lib/image.js';

export class MmImageFit extends MmImageElement {
  static info = {
    title: 'fit',
    author: 'meemoo',
    description: 'scale and crop an image to fit the given size',
  };
  static inputs = {
    image: {type: 'image', description: 'image to crop and size'},
    width: {type: 'int', min: 1, max: 2000, default: 320},
    height: {type: 'int', min: 1, max: 2000, default: 240},
    size: {type: 'string', description: 'width and height at once, such as 640x480'},
    send: {type: 'bang', description: 'send the image'},
  };
  static outputs = {image: {type: 'image', description: 'sized and cropped image', retain: true}};

  setup() {
    this.message = this.render('<div class="mm-info" data-ref="message"></div>').message;
  }

  onSize(size) {
    const [, width, height] = size.match(/^\s*(\d+)\s*[x×*]\s*(\d+)\s*$/i) ?? [];
    if (!width) return;
    this.receive('width', width);
    this.receive('height', height);
  }

  update() {
    const {image, width, height} = this.values;
    const size = sizeOf(image);
    if (!size.width || !size.height) return;
    this.resizeCanvas(width, height);
    this.clearCanvas();
    drawCover(this.context, image, this.canvas.width, this.canvas.height);
    this.message.textContent = `input: ${size.width}x${size.height}, output: ${this.canvas.width}x${this.canvas.height}`;
    this.emit('image', this.canvas);
  }
}
MmImageFit.define('mm-image-fit');
