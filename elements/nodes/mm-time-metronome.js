import {MmElement} from '../mm-element.js';

export class MmTimeMetronome extends MmElement {
  static info = {title: 'metronome', author: 'forresto', description: 'metronome tick tock'};
  static inputs = {
    bpm: {type: 'float', description: 'beats per minute', default: 120},
    start: {type: 'bang', description: 'start the beat'},
    stop: {type: 'bang', description: 'stop the beat'},
  };
  static outputs = {bang: {type: 'bang'}};
  static css = `mm-time-metronome { display: block; padding: 4px; }`;

  setup() {
    const {start, stop, status, info} = this.render(`
      <div data-ref="status">stopped</div>
      <div class="mm-info" data-ref="info"></div>
      <button type="button" data-ref="start">start</button>
      <button type="button" data-ref="stop">stop</button>`);
    this.status = status;
    this.info = info;
    start.addEventListener('click', () => this.onStart());
    stop.addEventListener('click', () => this.onStop());
  }

  // Started before it was taken out of the page: beat again
  connected() {
    this.schedule();
  }

  disconnected() {
    clearInterval(this.interval);
  }

  onBpm(bpm) {
    this.info.textContent = `${bpm}bpm, ${Math.round(6000000 / bpm) / 100}ms`;
    this.schedule();
  }

  onStart() {
    this.running = true;
    this.status.textContent = 'started';
    this.schedule();
  }

  onStop() {
    this.running = false;
    this.status.textContent = 'stopped';
    this.schedule();
  }

  schedule() {
    clearInterval(this.interval);
    const {bpm} = this.values;
    if (!this.running || !this.isConnected || !(bpm > 0)) return;
    this.interval = setInterval(() => this.emit('bang', true), 60000 / bpm);
  }
}
MmTimeMetronome.define('mm-time-metronome');
