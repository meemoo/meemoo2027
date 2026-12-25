import {MmElement} from '../mm-element.js';
import {onKeys} from '../lib/keys.js';

export class MmUiButton extends MmElement {
  static info = {
    title: 'button',
    author: 'meemoo',
    description: 'a button sends a bang, and you can attach a keyboard key',
  };
  static inputs = {
    bang: {type: 'bang', description: 'press the button'},
    label: {type: 'string', description: 'text on the button'},
    color: {type: 'color', description: 'color of the text'},
    background: {type: 'color', description: 'color of the button'},
    key: {
      type: 'string',
      description: 'keyboard shortcut, like "a", "shift+r", "space", or the sequence "a b c"',
    },
  };
  static outputs = {bang: {type: 'bang'}};
  static css = `
    mm-ui-button { display: block; min-height: 2em; }
    mm-ui-button > button { width: 100%; height: 100%; margin: 0; padding: 0; font-size: 120%; }
  `;

  setup() {
    this.button = this.render('<button type="button" data-ref="button"></button>').button;
    this.button.addEventListener('click', () => this.onBang());
  }

  connected() {
    this.listen();
  }

  disconnected() {
    this.stopListening?.();
  }

  onBang() {
    this.emit('bang', true);
    this.button.classList.add('active');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.button.classList.remove('active'), 100);
  }

  onKey() {
    this.listen();
    this.requestUpdate();
  }

  update() {
    const {label = '', key, color = '', background = ''} = this.values;
    this.button.textContent = key ? `${label} (${key})` : label;
    this.button.style.color = color;
    this.button.style.background = background;
  }

  listen() {
    this.stopListening?.();
    this.stopListening = onKeys(this.values.key || '', () => this.onBang());
  }
}
MmUiButton.define('mm-ui-button');
