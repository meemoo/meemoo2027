import {MmImageElement, copyImage, sizeOf} from '../lib/image.js';

export class MmImageIn extends MmImageElement {
  static info = {title: 'image', author: 'meemoo', description: 'hold a canvas or get image from url'};
  static inputs = {
    image: {type: 'image', description: 'image to hold'},
    url: {type: 'string', description: 'address of an image to load'},
    send: {type: 'bang', description: 'send the canvas'},
  };

  setup() {
    this.message = this.render('<div class="mm-info" data-ref="message"></div>').message;
  }

  onImage() {
    // Newer than whatever is still loading
    this.loading = null;
    this.message.textContent = '';
    this.requestUpdate();
  }

  onUrl(url) {
    if (!url) return;
    delete this.values.image;
    const image = (this.loading = new Image());
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (this.loading !== image) return;
      this.message.textContent = '';
      this.hold(image);
    };
    image.onerror = () => {
      if (this.loading !== image) return;
      this.message.textContent = 'Could not load image. Its site may not let other pages use it.';
    };
    this.message.textContent = 'Loading image…';
    image.src = url;
  }

  update() {
    this.hold(this.values.image);
  }

  hold(image) {
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    copyImage(image, this.canvas);
    this.emit('image', this.canvas);
  }
}
MmImageIn.define('mm-image-in');
