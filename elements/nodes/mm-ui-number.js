import {MmElement} from '../mm-element.js';

export class MmUiNumber extends MmElement {
  static info = {title: 'number', author: 'meemoo', description: 'a number box to save and send int/float'};
  static inputs = {
    value: {type: 'float', description: 'the number'},
    label: {type: 'string', description: 'label for input'},
    send: {type: 'bang', description: 'send the number'},
  };
  static outputs = {number: {type: 'float', retain: true}};
  static css = `
    mm-ui-number { display: block; padding: 4px; }
    mm-ui-number input { box-sizing: border-box; width: 100%; }
  `;

  setup() {
    const {button, label, input} = this.render(`
      <div class="mm-row">
        <label><span data-ref="label"></span> <input type="number" step="any" data-ref="input"></label>
        <button type="button" data-ref="button">send</button>
      </div>`);
    this.labelText = label;
    this.input = input;
    // No <form>: a sandboxed frame never submits one
    const submit = () => {
      if (Number.isNaN(input.valueAsNumber)) return;
      this.persist('value', input.valueAsNumber);
      this.onSend();
    };
    button.addEventListener('click', submit);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') submit();
    });
  }

  onValue(value) {
    this.input.value = value;
    this.onSend();
  }

  onLabel(label) {
    this.labelText.textContent = label;
  }

  onSend() {
    if (this.values.value !== undefined) this.emit('number', this.values.value);
  }
}
MmUiNumber.define('mm-ui-number');
