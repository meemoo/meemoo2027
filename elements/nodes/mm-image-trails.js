import {MmImageElement, compositeInput, sizeOf} from '../lib/image.js';

export class MmImageTrails extends MmImageElement {
  static info = {
    title: 'trails',
    author: 'meemoo',
    description: 'draws image without clearing, leaving motion trails',
  };
  static inputs = {
    image: {type: 'image', description: 'image to stack'},
    composite: compositeInput,
    clear: {type: 'bang', description: 'clear the trails'},
    send: {type: 'bang', description: 'send the image'},
  };
  static outputs = {image: {type: 'image', description: 'image with trails', retain: true}};

  setup() {
    this.message = this.render('<div class="mm-info" data-ref="message"></div>').message;
  }

  // Applies from the next image on: drawing again now would add to the trail
  onComposite(mode) {
    this.context.save();
    this.context.globalCompositeOperation = mode;
    const supported = this.context.globalCompositeOperation === mode;
    this.context.restore();
    this.message.textContent = supported
      ? ''
      : `globalCompositeOperation '${mode}' not supported in this browser`;
  }

  onClear() {
    this.clearCanvas();
  }

  update() {
    const {image, composite} = this.values;
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    this.resizeCanvas(width, height);
    this.context.globalCompositeOperation = composite;
    this.context.drawImage(image, 0, 0);
    this.context.globalCompositeOperation = 'source-over';
    this.emit('image', this.canvas);
  }
}
MmImageTrails.define('mm-image-trails');
