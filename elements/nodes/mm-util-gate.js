import {MmElement} from '../mm-element.js';

export class MmUtilGate extends MmElement {
  static info = {title: 'gate', author: 'meemoo', description: 'stop the data flow and let one through'};
  static inputs = {
    data: {type: 'all', description: 'data to gate'},
    open: {type: 'boolean', description: 'let all data through', default: false},
    one: {type: 'bang', description: 'let the next data through'},
    prev: {type: 'bang', description: 'send the previous data'},
    send: {type: 'bang', description: 'send the previous data, or the first that comes if there is none yet'},
    cancel: {type: 'bang', description: 'no longer wait for data to let through'},
  };
  static outputs = {data: {type: 'all'}};
  static css = `mm-util-gate { display: block; padding: 4px; }`;

  onData(data) {
    if (!this.values.open) {
      if (!this.letOne) return;
      this.letOne = false;
    }
    this.emit('data', data);
  }

  onOpen(open) {
    this.textContent = open ? 'open' : 'closed';
  }

  onOne() {
    this.letOne = true;
  }

  onSend() {
    if (this.values.data === undefined) this.letOne = true;
    else this.onPrev();
  }

  onCancel() {
    this.letOne = false;
  }

  onPrev() {
    if (this.values.data !== undefined) this.emit('data', this.values.data);
  }
}
MmUtilGate.define('mm-util-gate');
