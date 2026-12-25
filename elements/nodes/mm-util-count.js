import {MmElement} from '../mm-element.js';

export class MmUtilCount extends MmElement {
  static info = {title: 'count', author: 'meemoo', description: 'count the times that the data input is hit'};
  static inputs = {
    data: {type: 'all', description: 'data to count'},
    from: {type: 'float', description: 'from where to count, 0 to reset', default: 0},
    increment: {type: 'float', description: '1 to count up, -1 to count down', default: 1},
  };
  static outputs = {count: {type: 'float', retain: true}};
  static css = `mm-util-count { display: block; padding: 4px; }`;

  setup() {
    this.count = 0;
  }

  onData() {
    this.count += this.values.increment ?? 1;
    this.show();
    this.emit('count', this.count);
  }

  onFrom(from) {
    this.count = from;
    this.show();
  }

  show() {
    this.textContent = this.count;
  }
}
MmUtilCount.define('mm-util-count');
