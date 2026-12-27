import {MmElement} from '../mm-element.js';

// Passes data on. In a plain group, where a port is one port inside, it makes
// one of several: wire it to the patch bay, and everything else to the relay.
export class MmUtilRelay extends MmElement {
  static info = {
    title: 'relay',
    author: 'meemoo',
    description: 'passes data on: a joint for wires, and a named port for a group',
  };
  static inputs = {
    data: {type: 'all', description: 'data to pass on'},
    label: {type: 'string', description: 'name of this relay'},
  };
  static outputs = {data: {type: 'all', retain: true}};
  static css = `mm-util-relay { display: block; padding: 4px; }`;

  onData(data) {
    this.emit('data', data);
  }

  update() {
    this.textContent = this.values.label || '';
  }
}
MmUtilRelay.define('mm-util-relay');
