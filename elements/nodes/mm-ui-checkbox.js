import {MmElement} from '../mm-element.js';

export class MmUiCheckbox extends MmElement {
  static info = {title: 'checkbox', author: 'meemoo', description: 'a checkbox to send boolean on/off'};
  static inputs = {
    value: {type: 'boolean', description: 'initial value'},
    label: {type: 'string', description: 'text beside the box'},
    on: {type: 'bang', description: 'check the box'},
    off: {type: 'bang', description: 'uncheck the box'},
    toggle: {type: 'bang', description: 'toggle on/off'},
    send: {type: 'bang', description: 'send the boolean'},
  };
  static outputs = {
    checked: {type: 'boolean', retain: true},
    on: {type: 'bang'},
    off: {type: 'bang'},
  };
  static css = `
    mm-ui-checkbox { display: block; padding: 4px; }
    mm-ui-checkbox input { width: 3em; height: 3em; }
    mm-ui-checkbox label:has(span:not(:empty)) input { width: auto; height: auto; }
  `;

  setup() {
    const {box, text} = this.render(
      '<label><input type="checkbox" data-ref="box" aria-label="value"> <span data-ref="text"></span></label>'
    );
    Object.assign(this, {box, text});
    this.box.addEventListener('change', () => {
      this.persist('value', this.box.checked);
      this.onSend();
    });
  }

  onValue(value) {
    this.box.checked = value;
    this.onSend();
  }

  onLabel(label) {
    this.text.textContent = label;
    this.box.setAttribute('aria-label', label || 'value');
  }

  onOn() {
    this.receive('value', true);
  }

  onOff() {
    this.receive('value', false);
  }

  onToggle() {
    this.receive('value', !this.values.value);
  }

  onSend() {
    const checked = Boolean(this.values.value);
    this.emit('checked', checked);
    this.emit(checked ? 'on' : 'off', true);
  }
}
MmUiCheckbox.define('mm-ui-checkbox');
