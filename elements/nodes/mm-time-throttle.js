import {MmElement} from '../mm-element.js';

export class MmTimeThrottle extends MmElement {
  static info = {
    title: 'throttle',
    author: 'meemoo',
    description: 'too many fps? use throttle to limit data rate passing through flow.',
  };
  static inputs = {
    data: {type: 'all', description: 'data to throttle'},
    fps: {type: 'float', description: 'maximum frames per second', default: 30},
  };
  static outputs = {data: {type: 'all'}};
  static css = `mm-time-throttle { display: block; padding: 4px; }`;

  setup() {
    this.last = -Infinity;
    this.info = this.render('<div class="mm-info" data-ref="info"></div>').info;
  }

  onData(data) {
    const now = performance.now();
    if (now - this.last < 1000 / this.values.fps) return;
    this.last = now;
    this.emit('data', data);
  }

  onFps(fps) {
    this.info.textContent = `${fps}fps, ${Math.round(100000 / fps) / 100}ms`;
  }
}
MmTimeThrottle.define('mm-time-throttle');
