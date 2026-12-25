import {MmElement} from '../mm-element.js';

export class MmUiText extends MmElement {
  static info = {title: 'text', author: 'meemoo', description: 'a text box to save and send text'};
  static inputs = {
    value: {type: 'string', description: 'the text'},
    label: {type: 'string', description: 'label for input'},
    send: {type: 'bang', description: 'send the text'},
  };
  static outputs = {string: {type: 'string', retain: true}};
  static css = `
    mm-ui-text { display: block; padding: 4px; }
    mm-ui-text input { box-sizing: border-box; width: 100%; }
  `;

  setup() {
    const {button, label, input} = this.render(`
      <div class="mm-row">
        <label><span data-ref="label"></span> <input type="text" data-ref="input"></label>
        <button type="button" data-ref="button">send</button>
      </div>`);
    this.labelText = label;
    this.input = input;
    // No <form>: a sandboxed frame never submits one
    const submit = () => {
      this.persist('value', input.value);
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
    if (this.values.value !== undefined) this.emit('string', this.values.value);
  }
}
MmUiText.define('mm-ui-text');
