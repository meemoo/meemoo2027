import {MmElement} from '../mm-element.js';
import {copyImage, isImage, sizeOf} from '../lib/image.js';

// Images on wires are borrowed, and change after they arrive
const keep = (value) => (isImage(value) && sizeOf(value).width ? copyImage(value) : value);

export class MmTimeDelay extends MmElement {
  static info = {title: 'delay', author: 'meemoo', description: 'holds x values until the next one comes'};
  static inputs = {
    data: {type: 'all', description: 'data to hold'},
    hold: {
      type: 'int',
      description: 'a value comes out when this many are held; 1 passes straight through',
      default: 1,
      min: 1,
    },
  };
  static outputs = {data: {type: 'all'}};
  static css = `mm-time-delay { display: block; padding: 4px; }`;

  setup() {
    this.queue = [];
    this.info = this.render('<div class="mm-info" data-ref="info"></div>').info;
  }

  onData(data) {
    this.queue.push(this.values.hold > 1 ? keep(data) : data);
    this.release();
  }

  onHold(hold) {
    this.info.textContent = hold;
    // Keep only the newest values that the shorter line has room for
    this.queue.splice(0, this.queue.length - Math.max(0, hold - 1));
  }

  release() {
    if (this.queue.length >= this.values.hold) this.emit('data', this.queue.shift());
  }
}
MmTimeDelay.define('mm-time-delay');
