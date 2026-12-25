import {MmImageElement, sizeOf} from '../lib/image.js';

export class MmImageInterlace extends MmImageElement {
  static info = {title: 'interlace', author: 'forresto', description: 'interlace images together'};
  static inputs = {
    image: {type: 'image', description: 'image to interlace'},
    count: {
      type: 'int',
      description: 'how many images to interlace together, usually 2 or 3',
      min: 2,
      max: 10,
      default: 3,
    },
    size: {type: 'int', description: 'strip width', min: 1, default: 25},
    clear: {type: 'bang', description: 'start over'},
    send: {type: 'bang', description: 'send the image'},
  };
  static css = `
    mm-image-interlace details { font-size: 90%; }
  `;

  setup() {
    this.added = 0;
    const {button} = this.render(`
      <button type="button" data-ref="button">export</button>
      <details>
        <summary>how to use</summary>
        <p><a href="https://meemoo.org/hack-tivities/physical-gif.html" target="_blank" rel="noopener">How this works.</a>
        If interlacing 3 images, input the one to be viewed from the right first, then middle,
        then left. If interlacing 2 images, input the one to be viewed from the left first,
        then right.</p>
      </details>`);
    button.addEventListener('click', () => this.saveImage());
  }

  // A different layout starts over
  onCount() {
    this.added = 0;
  }

  onSize() {
    this.added = 0;
  }

  onClear() {
    this.added = 0;
    this.resizeCanvas(10, 10);
    this.clearCanvas();
  }

  // Every image counts, so draw as it arrives instead of once a frame
  onImage(image) {
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    const {count = 3} = this.values;
    const strip = Math.max(1, this.values.size || 25);
    if (this.added === 0) {
      this.resizeCanvas(width * count, height);
      this.clearCanvas();
    }
    for (let sx = 0, dx = this.added * strip; sx < width; sx += strip, dx += strip * count) {
      this.context.drawImage(image, sx, 0, strip, height, dx, 0, strip, height);
    }
    this.added++;
    if (this.added >= count) {
      this.added = 0;
      this.onSend();
    }
  }
}
MmImageInterlace.define('mm-image-interlace');
