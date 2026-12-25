import {MmImageElement, createCanvas, sizeOf} from '../lib/image.js';

export class MmImageTile extends MmImageElement {
  static info = {
    title: 'tile',
    author: 'forresto',
    description: 'tile to fill canvas, reflect mirror tile for seamless',
  };
  static inputs = {
    image: {type: 'image', description: 'image to tile'},
    width: {type: 'int', description: 'canvas width', min: 1, default: 500},
    height: {type: 'int', description: 'canvas height', min: 1, default: 500},
    x: {type: 'float', description: 'start x', default: 0},
    y: {type: 'float', description: 'start y', default: 0},
    mirror: {
      type: 'string',
      description: "'none', 'x', 'y', or 'xy' mirror reflection",
      options: ['none', 'x', 'y', 'xy'],
      default: 'xy',
    },
    send: {type: 'bang', description: 'send the image'},
  };

  setup() {
    this.pattern = createCanvas();
  }

  update() {
    const {context, canvas} = this;
    const {image, width, height, x, y} = this.values;
    this.resizeCanvas(width, height);
    if (sizeOf(image).width && sizeOf(image).height) {
      this.clearCanvas();
      context.fillStyle = context.createPattern(this.mirrored(image), 'repeat');
      context.translate(x, y);
      context.fillRect(-x, -y, canvas.width, canvas.height);
      context.resetTransform();
    }
    this.emit('image', canvas);
  }

  // One repeat of the pattern: the image, with its reflections beside it
  mirrored(image) {
    const {width, height} = sizeOf(image);
    const {mirror} = this.values;
    const flipX = mirror === 'x' || mirror === 'xy';
    const flipY = mirror === 'y' || mirror === 'xy';
    const {pattern} = this;
    pattern.width = width * (flipX ? 2 : 1);
    pattern.height = height * (flipY ? 2 : 1);
    const context = pattern.getContext('2d');
    context.drawImage(image, 0, 0, width, height);
    if (flipX) {
      context.setTransform(-1, 0, 0, 1, 2 * width, 0);
      context.drawImage(image, 0, 0, width, height);
      context.resetTransform();
    }
    if (flipY) {
      context.setTransform(1, 0, 0, -1, 0, 2 * height);
      context.drawImage(pattern, 0, 0, pattern.width, height, 0, 0, pattern.width, height);
    }
    return pattern;
  }
}
MmImageTile.define('mm-image-tile');
