import {MmImageElement, sizeOf} from '../lib/image.js';

export class MmImageSlitscan extends MmImageElement {
  static info = {title: 'slitscan', author: 'forresto', description: 'slitscan in different directions'};
  static inputs = {
    stream: {type: 'image', description: 'video stream to scan'},
    width: {type: 'int', description: 'image width', min: 1, default: 500},
    height: {type: 'int', description: 'image height', min: 1, default: 500},
    direction: {
      type: 'string',
      description: 'direction to scan',
      options: ['up', 'right', 'down', 'left'],
      default: 'right',
    },
    speed: {type: 'int', description: 'thickness of the scan line in pixels', min: 1, default: 1},
    fixed: {
      type: 'boolean',
      description: 'fixes the input column of pixels for a continuous scan',
      default: false,
    },
    start: {type: 'bang', description: 'start scanning'},
    stop: {type: 'bang', description: 'stop scanning'},
    clear: {type: 'bang', description: 'clear the image'},
    send: {type: 'bang', description: 'send the image'},
  };

  setup() {
    this.scanning = false;
    this.position = 0;
    const {start, stop} = this.render(
      '<button type="button" data-ref="start">start</button> <button type="button" data-ref="stop">stop</button>'
    );
    start.addEventListener('click', () => this.onStart());
    stop.addEventListener('click', () => this.onStop());
  }

  onWidth(width) {
    this.resizeCanvas(width, this.canvas.height);
  }

  onHeight(height) {
    this.resizeCanvas(this.canvas.width, height);
  }

  // One scan line for each frame that arrives
  onStream() {
    this.arrived = true;
    this.requestUpdate();
  }

  onStart() {
    this.scanning = true;
    this.position = 0;
    if (!this.values.fixed) this.clearCanvas();
  }

  onStop() {
    this.scanning = false;
    this.position = 0;
  }

  onClear() {
    this.onStop();
    this.clearCanvas();
  }

  update() {
    if (!this.arrived) return;
    this.arrived = false;
    const {stream, direction, fixed} = this.values;
    const {width, height} = sizeOf(stream);
    if (!this.scanning || !width || !height) return;
    const speed = Math.max(1, this.values.speed);
    const vertical = direction === 'up' || direction === 'down';
    const backwards = direction === 'up' || direction === 'left';
    const length = vertical ? height : width;
    const across = vertical ? width : height;
    // A strip of the stream, `speed` thick, from `from` to `to`
    const strip = (from, to) => {
      if (vertical) this.context.drawImage(stream, 0, from, across, speed, 0, to, across, speed);
      else this.context.drawImage(stream, from, 0, speed, across, to, 0, speed, across);
    };

    if (fixed) {
      // Push the picture along and add the middle of the stream behind it
      const shift = backwards ? -speed : speed;
      this.context.drawImage(this.canvas, vertical ? 0 : shift, vertical ? shift : 0);
      const edge = (vertical ? this.canvas.height : this.canvas.width) - speed;
      strip(Math.floor(length / 2), backwards ? edge : 0);
      this.onSend();
      return;
    }

    const offset = this.position * speed;
    const at = backwards ? length - 1 - offset : offset;
    strip(at, at);
    this.position++;
    if (this.position * speed >= length + speed) {
      this.onStop();
      this.onSend();
    }
  }
}
MmImageSlitscan.define('mm-image-slitscan');
