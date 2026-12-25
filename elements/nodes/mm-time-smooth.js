import {MmElement} from '../mm-element.js';

const round = (number) => Math.round(number * 100000) / 100000;

export class MmTimeSmooth extends MmElement {
  static info = {title: 'smooth', author: 'meemoo', description: 'smooth changes in numbers'};
  static inputs = {
    number: {type: 'float', description: 'number to smooth'},
    speed: {
      type: 'float',
      description: 'how much of the remaining way to go each frame, 0 to 1',
      default: 0.1,
      min: 0,
      max: 1,
    },
  };
  static outputs = {number: {type: 'float', retain: true}};
  static css = `mm-time-smooth { display: block; padding: 4px; }`;

  setup() {
    this.current = 0;
    this.info = this.render('<div class="mm-info" data-ref="info"></div>').info;
  }

  onNumber() {
    this.active = true;
    this.requestUpdate();
  }

  // One step per frame until the target is reached
  update() {
    const {number, speed} = this.values;
    if (!this.active || !(speed > 0)) return;
    this.current += (number - this.current) * speed;
    const rounded = round(this.current);
    this.active = rounded !== round(number);
    this.info.textContent = rounded;
    this.emit('number', rounded);
    if (this.active) this.requestUpdate();
  }
}
MmTimeSmooth.define('mm-time-smooth');
