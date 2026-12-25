import {MmElement} from '../mm-element.js';

export class MmUtilColorHsla extends MmElement {
  static info = {
    title: 'color-hsla',
    author: 'meemoo',
    description: 'make hsla() css color (hue, saturation, lightness, alpha)',
  };
  static inputs = {
    hue: {type: 'float', description: 'hue value, 0-1 (translated to 0-360)', default: 0},
    saturation: {type: 'float', description: 'saturation value, 0-1', default: 1},
    lightness: {type: 'float', description: 'lightness value, 0-1', default: 0.5},
    alpha: {type: 'float', description: 'alpha value, 0-1', default: 1},
  };
  static outputs = {color: {type: 'color:hsla', retain: true}};
  static css = `
    mm-util-color-hsla { display: block; padding: 4px; }
    mm-util-color-hsla .mm-checker { width: 100px; height: 100px;
      background: repeating-conic-gradient(#999 0 25%, #fff 0 50%) 0 0 / 20px 20px; }
    mm-util-color-hsla .mm-sample { height: 100%; }
  `;

  setup() {
    const {sample, info} = this.render(`
      <div class="mm-checker"><div class="mm-sample" data-ref="sample"></div></div>
      <div class="mm-info" data-ref="info">...</div>`);
    this.sample = sample;
    this.info = info;
  }

  update() {
    const {hue, saturation, lightness, alpha} = this.values;
    // toFixed keeps tiny hues out of exponent notation, which CSS may refuse
    const color = `hsla(${(hue * 360).toFixed(3)}, ${saturation * 100}%, ${lightness * 100}%, ${alpha})`;
    this.sample.style.backgroundColor = color;
    this.info.textContent = color;
    this.emit('color', color);
  }
}
MmUtilColorHsla.define('mm-util-color-hsla');
