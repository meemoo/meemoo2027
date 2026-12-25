import {MmElement} from '../mm-element.js';

export class MmTimeCountdown extends MmElement {
  static info = {title: 'countdown', author: 'forresto', description: 'countdown to bang'};
  static inputs = {
    duration: {type: 'float', description: 'seconds to countdown', default: 3, min: 0},
    start: {type: 'bang', description: 'start the countdown'},
    stop: {type: 'bang', description: 'stop the countdown'},
  };
  static outputs = {bang: {type: 'bang'}};
  static css = `
    mm-time-countdown { display: block; padding: 4px; }
    mm-time-countdown progress { display: block; width: 100%; }
  `;

  setup() {
    this.ui = this.render(`
      <progress data-ref="bar" max="100" value="100" aria-label="time left"></progress>
      <button type="button" data-ref="start">start</button>
      <button type="button" data-ref="stop">stop</button>
      <div class="mm-info" data-ref="info"></div>`);
    this.ui.start.addEventListener('click', () => this.onStart());
    this.ui.stop.addEventListener('click', () => this.onStop());
  }

  onStart() {
    this.startTime = performance.now();
    this.running = true;
    this.requestUpdate();
  }

  onStop() {
    this.running = false;
  }

  update() {
    if (!this.running) return;
    const duration = this.values.duration * 1000;
    const passed = performance.now() - this.startTime;
    if (passed < duration) {
      this.show((1 - passed / duration) * 100, Math.round((duration - passed) / 10) / 100);
      this.requestUpdate();
      return;
    }
    this.running = false;
    this.show(0, this.values.duration);
    this.emit('bang', true);
  }

  show(percent, seconds) {
    this.ui.bar.value = percent;
    this.ui.info.textContent = seconds + 's';
  }
}
MmTimeCountdown.define('mm-time-countdown');
