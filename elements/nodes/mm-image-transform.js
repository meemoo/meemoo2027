import {MmImageElement, compositeInput, sizeOf} from '../lib/image.js';

export class MmImageTransform extends MmImageElement {
  static info = {title: 'transform', author: 'meemoo', description: 'scale, translate, and/or rotate image'};
  static inputs = {
    image: {type: 'image', description: 'image to center and transform'},
    background: {type: 'image', description: 'background image'},
    width: {type: 'int', description: 'canvas width', min: 1, default: 500},
    height: {type: 'int', description: 'canvas height', min: 1, default: 500},
    scale: {type: 'float', description: 'how much to scale: 1 is the original size', default: 1},
    translateX: {type: 'float', description: 'pixels to move right from the center', default: 0},
    translateY: {type: 'float', description: 'pixels to move down from the center', default: 0},
    rotate: {type: 'float', description: 'rotation in turns: 0.25 is a quarter turn', default: 0},
    composite: compositeInput,
    smoothing: {
      type: 'boolean',
      description: 'true for smooth scaling, false for hard pixels',
      default: true,
    },
    send: {type: 'bang', description: 'send the image'},
  };

  update() {
    const {context, canvas} = this;
    const {image, background, scale, translateX, translateY, rotate, composite, smoothing} = this.values;
    this.resizeCanvas(this.values.width, this.values.height);
    this.clearCanvas();
    context.save();
    context.imageSmoothingEnabled = smoothing;
    if (sizeOf(background).width) context.drawImage(background, 0, 0);
    const size = sizeOf(image);
    if (size.width && size.height) {
      const width = size.width * Math.max(0, scale);
      const height = size.height * Math.max(0, scale);
      context.globalCompositeOperation = composite;
      context.translate(canvas.width / 2 + translateX, canvas.height / 2 + translateY);
      context.rotate(rotate * 2 * Math.PI);
      context.drawImage(image, -width / 2, -height / 2, width, height);
    }
    context.restore();
    this.emit('image', canvas);
  }
}
MmImageTransform.define('mm-image-transform');
