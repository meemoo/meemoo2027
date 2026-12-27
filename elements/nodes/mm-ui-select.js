import {MmElement} from '../mm-element.js';

export class MmUiSelect extends MmElement {
  static info = {title: 'select', author: 'meemoo', description: 'a menu to choose one of several'};
  static inputs = {
    options: {type: 'array', description: 'what to choose from: texts, or objects with value and label'},
    value: {type: 'string', description: 'the choice'},
    label: {type: 'string', description: 'label for the menu'},
    keep: {type: 'boolean', description: 'save the choice with the app', default: true},
    send: {type: 'bang', description: 'send the choice'},
  };
  static outputs = {value: {type: 'string', description: 'the choice', retain: true}};
  static css = `
    mm-ui-select { display: block; padding: 4px; }
    mm-ui-select label { display: flex; align-items: center; gap: 6px; }
    mm-ui-select select { flex: 1; min-width: 0; }
  `;

  setup() {
    const {text, select} = this.render(`
      <label><span data-ref="text"></span> <select data-ref="select" aria-label="choice"></select></label>`);
    Object.assign(this, {text, select});
    this.fill([]);
    select.addEventListener('change', () => {
      if (this.values.keep) this.persist('value', select.value);
      else this.values.value = select.value;
      this.onSend();
    });
  }

  onOptions(options) {
    this.fill(Array.isArray(options) ? options : []);
  }

  onLabel(label) {
    this.text.textContent = label;
    this.select.setAttribute('aria-label', label || 'choice');
  }

  onKeep() {}

  onValue() {
    this.fill();
    this.onSend();
  }

  onSend() {
    if (this.values.value !== undefined) this.emit('value', this.values.value);
  }

  // For CSS: the attribute "empty" while there is nothing to choose
  fill(options = this.values.options ?? []) {
    const items = options.map((item) =>
      item && typeof item === 'object' ? item : {value: String(item), label: String(item)}
    );
    this.toggleAttribute('empty', !items.length);
    const {value} = this.values;
    // A choice from elsewhere is shown too
    if (items.length && value !== undefined && !items.some((item) => String(item.value) === value))
      items.push({value, label: value});
    this.select.replaceChildren(...items.map((item) => new Option(item.label ?? item.value, item.value)));
    if (value !== undefined) this.select.value = value;
    else if (items.length) {
      // What shows is what is chosen
      this.values.value = this.select.value;
      this.onSend();
    }
  }
}
MmUiSelect.define('mm-ui-select');
