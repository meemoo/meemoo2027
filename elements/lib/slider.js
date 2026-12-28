// What the horizontal and the vertical slider share.
import {MmElement} from '../mm-element.js';

export class MmSliderElement extends MmElement {
  static inputs = {
    value: {type: 'float', description: 'the value; moving the slider sets it', default: 0},
    min: {type: 'float', description: 'smallest value', default: 0},
    max: {type: 'float', description: 'largest value', default: 1},
    step: {type: 'float', description: 'jump by this amount; 0 is smooth', default: 0},
    label: {type: 'string', description: 'text beside the value'},
  };
  static outputs = {value: {type: 'float', retain: true}};

  setup() {
    const {slider, info} = this.render(
      '<input type="range" data-ref="slider" aria-label="value"><div class="mm-info" data-ref="info"></div>'
    );
    this.slider = slider;
    this.info = info;
    slider.addEventListener('input', () => {
      this.persist('value', slider.valueAsNumber);
      this.show();
      this.onSend();
    });
  }

  onValue() {
    this.show();
    this.onSend();
  }

  onSend() {
    this.emit('value', this.values.value);
  }

  onLabel(label) {
    this.slider.setAttribute('aria-label', label || 'value');
    this.show();
  }

  // min, max or step changed
  update() {
    this.show();
  }

  show() {
    const {value, min, max, step, label = ''} = this.values;
    this.slider.min = min;
    this.slider.max = max;
    this.slider.step = step > 0 ? step : 'any';
    this.slider.value = value;
    this.info.textContent = `${Math.round(value * 1e6) / 1e6} ${label}`.trim();
  }
}
