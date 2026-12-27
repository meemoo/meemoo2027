import {MmImageElement, compositeInput, copyImage, createCanvas, sizeOf} from '../lib/image.js';

export class MmImageBlend extends MmImageElement {
  static info = {
    title: 'blend',
    author: 'meemoo',
    description: 'one picture over another, as an onion skin does',
  };
  static inputs = {
    under: {type: 'image', description: 'the lower picture, which gives the size'},
    over: {type: 'image', description: 'the upper picture; it is kept as it is now'},
    opacity: {type: 'float', description: 'of the upper picture', min: 0, max: 1, default: 0.5},
    show: {type: 'boolean', description: 'show the upper picture', default: true},
    mirror: {type: 'boolean', description: 'left becomes right', default: false},
    composite: compositeInput,
    send: {type: 'bang', description: 'send the image'},
  };

  onOver(image) {
    this.kept = copyImage(image, this.kept ?? createCanvas());
    this.requestUpdate();
  }

  unplugged(name) {
    if (name === 'over') this.kept = null;
    super.unplugged(name);
  }

  update() {
    const {under, opacity, show, mirror, composite} = this.values;
    const over = show ? this.kept : null;
    const size = [under, over].map(sizeOf).find(({width}) => width);
    if (!size) return this.clearCanvas();
    const {context, canvas} = this;
    this.resizeCanvas(size.width, size.height);
    this.clearCanvas();
    context.save();
    if (mirror) context.setTransform(-1, 0, 0, 1, canvas.width, 0);
    if (sizeOf(under).width) context.drawImage(under, 0, 0);
    if (over) {
      context.globalAlpha = Math.min(1, Math.max(0, opacity));
      context.globalCompositeOperation = composite;
      context.drawImage(over, 0, 0, canvas.width, canvas.height);
    }
    context.restore();
    this.emit('image', canvas);
  }
}
MmImageBlend.define('mm-image-blend');
