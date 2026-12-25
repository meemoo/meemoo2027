import {MmElement} from '../mm-element.js';

// After stats.js by mr.doob, https://github.com/mrdoob/stats.js: frames per
// second, or milliseconds per frame. Click to switch.
const width = 74; // of the graph, one pixel per sample
const height = 30;

export class MmUtilStats extends MmElement {
  static info = {title: 'stats', author: 'mr.doob', description: 'fps stats graph'};
  static css = `
    mm-util-stats { display: block; padding: 4px; }
    mm-util-stats button { display: block; margin: 0; padding: 3px; text-align: left; font-variant-numeric: tabular-nums; }
    mm-util-stats span { display: block; font-size: 80%; }
    mm-util-stats canvas { display: block; width: ${width}px; height: ${height}px; }
  `;

  setup() {
    const {button, text, canvas} = this.render(`
      <button type="button" data-ref="button">
        <span data-ref="text"></span><canvas data-ref="canvas" width="${width}" height="${height}"></canvas>
      </button>`);
    this.text = text;
    this.canvas = canvas;
    this.meters = [
      {unit: 'FPS', full: 100, history: [], value: 0, low: Infinity, high: 0},
      {unit: 'MS', full: 200, history: [], value: 0, low: Infinity, high: 0},
    ];
    this.mode = 0;
    button.addEventListener('click', () => {
      this.mode = 1 - this.mode;
      this.draw();
    });
    this.draw();
  }

  connected() {
    this.last = this.since = undefined;
    this.count = 0;
  }

  tick(time) {
    if (this.last === undefined) {
      this.last = this.since = time;
      return;
    }
    const [fps, ms] = this.meters;
    this.record(ms, Math.round(time - this.last));
    this.last = time;
    this.count++;
    const second = time - this.since > 1000;
    if (second) {
      this.record(fps, Math.round((this.count * 1000) / (time - this.since)));
      this.since = time;
      this.count = 0;
    }
    if (second || this.mode === 1) this.draw();
  }

  record(meter, value) {
    meter.value = value;
    meter.low = Math.min(meter.low, value);
    meter.high = Math.max(meter.high, value);
    meter.history.push(value);
    if (meter.history.length > width) meter.history.shift();
  }

  draw() {
    const {unit, full, history, value, low, high} = this.meters[this.mode];
    this.text.textContent = history.length ? `${value} ${unit} (${low}-${high})` : unit;
    const context = this.canvas.getContext('2d');
    context.clearRect(0, 0, width, height);
    context.fillStyle = getComputedStyle(this.canvas).color;
    history.forEach((sample, i) => {
      const size = Math.min(height, (height * sample) / full);
      context.fillRect(width - history.length + i, height - size, 1, size);
    });
  }
}
MmUtilStats.define('mm-util-stats');
