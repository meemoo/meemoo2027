import {MmElement} from '../mm-element.js';

export class MmUiMouse extends MmElement {
  static info = {title: 'mouse', author: 'meemoo', description: 'sends mouse coordinates as percentage'};
  static outputs = {
    x: {type: 'float', description: 'across the window, 0 to 1', retain: true},
    y: {type: 'float', description: 'down the window, 0 to 1', retain: true},
  };
  static css = `mm-ui-mouse { display: block; padding: 4px; }`;

  setup() {
    const {info, active} = this.render(`
      <div class="mm-info" data-ref="info">(0.5,0.5)</div>
      <label><input type="checkbox" data-ref="active" checked> active</label>`);
    this.move = (event) => {
      if (!active.checked) return;
      const {clientWidth, clientHeight} = document.documentElement;
      const x = event.clientX / clientWidth;
      const y = event.clientY / clientHeight;
      info.textContent = `(${Math.round(x * 1000) / 1000},${Math.round(y * 1000) / 1000})`;
      this.emit('x', x);
      this.emit('y', y);
    };
  }

  connected() {
    window.addEventListener('pointermove', this.move);
  }

  disconnected() {
    window.removeEventListener('pointermove', this.move);
  }
}
MmUiMouse.define('mm-ui-mouse');
