import {MmElement} from '../mm-element.js';

export class MmUiTextarea extends MmElement {
  static info = {
    title: 'textarea',
    author: 'meemoo',
    description: 'a multiline text box to save and send text',
  };
  static inputs = {
    value: {type: 'string', lines: true, description: 'the text'},
    send: {type: 'bang', description: 'send the text'},
  };
  static outputs = {string: {type: 'string', retain: true}};
  static css = `
    mm-ui-textarea { display: block; height: 100%; min-height: 8em; }
    mm-ui-textarea .mm-row { display: flex; flex-direction: column; align-items: start; height: 100%; min-height: 8em; }
    mm-ui-textarea textarea { box-sizing: border-box; flex: 1; width: 100%; resize: none; }
  `;

  setup() {
    const {button, input} = this.render(`
      <div class="mm-row">
        <textarea data-ref="input" aria-label="value"></textarea>
        <button type="button" data-ref="button">send</button>
      </div>`);
    this.input = input;
    // No <form>: a sandboxed frame never submits one
    button.addEventListener('click', () => {
      this.persist('value', input.value);
      this.onSend();
    });
  }

  onValue(value) {
    this.input.value = value;
    this.onSend();
  }

  onSend() {
    if (this.values.value !== undefined) this.emit('string', this.values.value);
  }
}
MmUiTextarea.define('mm-ui-textarea');
