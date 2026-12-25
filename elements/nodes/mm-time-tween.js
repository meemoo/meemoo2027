import {MmElement} from '../mm-element.js';
import {easing} from '../lib/easing.js';

const width = 180;
const height = 100;
// Where 0..1 lands on the canvas, leaving room for Back and Elastic to overshoot
const toX = (percent) => (0.02 + percent * 0.96) * width;
const toY = (value) => (0.8 - value * 0.6) * height;

export class MmTimeTween extends MmElement {
  static info = {title: 'tween', author: 'sole', description: 'interpolate between two values over time'};
  static inputs = {
    from: {type: 'float', description: 'start value', default: 0},
    to: {type: 'float', description: 'end value', default: 1},
    duration: {type: 'float', description: 'number of seconds', default: 5, min: 0},
    type: {
      type: 'string',
      description: 'the shape of the curve; https://easings.net shows most of them',
      options: Object.keys(easing),
      default: 'Sinusoidal',
    },
    ease: {
      type: 'string',
      description: 'where the curve bends: In (start), Out (end) or InOut; Linear is always None',
      options: ['None', 'In', 'Out', 'InOut'],
      default: 'InOut',
    },
    loop: {type: 'boolean', description: 'restart the tween on completion'},
    pingpong: {type: 'boolean', description: 'reverse the tween on completion'},
    percent: {type: 'float', description: 'skip to a position, 0 to 1', min: 0, max: 1},
    time: {type: 'float', description: 'skip to a time, in seconds'},
    start: {type: 'bang', description: 'start tween'},
    stop: {type: 'bang', description: 'stop tween'},
  };
  static outputs = {
    complete: {type: 'bang'},
    value: {type: 'float', retain: true},
  };
  static css = `
    mm-time-tween { display: block; padding: 4px; }
    mm-time-tween canvas { display: block; width: 100%; touch-action: none; cursor: e-resize; }
    mm-time-tween .mm-range { display: flex; justify-content: space-between; gap: 4px; }
  `;

  setup() {
    this.ui = this.render(`
      <div class="mm-range"><span></span><span data-ref="to" title="tween to"></span></div>
      <canvas data-ref="canvas" width="${width}" height="${height}" title="drag to move playhead"></canvas>
      <div class="mm-range"><span data-ref="from" title="tween from"></span><span data-ref="duration" title="duration"></span></div>
      <button type="button" data-ref="start">start</button>
      <button type="button" data-ref="stop">stop</button>
      <div class="mm-info" data-ref="name"></div>
      <div class="mm-info" data-ref="value"></div>`);
    this.position = 0;
    this.playing = false;
    this.reversing = false;
    this.ui.start.addEventListener('click', () => this.onStart());
    this.ui.stop.addEventListener('click', () => this.onStop());
    this.dragPlayhead(this.ui.canvas);
  }

  onPingpong(pingpong) {
    if (!pingpong) this.reversing = false;
    this.requestUpdate();
  }

  onPercent(percent) {
    this.goto(percent > 1 ? percent % 1 : percent);
  }

  onTime(seconds) {
    const duration = this.values.duration;
    let time = seconds;
    if (time !== duration) time = ((time % duration) + duration) % duration;
    this.goto(duration > 0 ? time / duration : 1);
  }

  onStart() {
    this.play(0);
  }

  onStop() {
    this.playing = false;
    this.reversing = false;
  }

  update() {
    if (this.playing) {
      const passed = (performance.now() - this.startTime) / (this.values.duration * 1000);
      const percent = this.values.duration > 0 ? Math.min(1, passed) : 1;
      this.goto(this.reversing ? 1 - percent : percent);
      if (percent >= 1) this.finish();
      else this.requestUpdate();
    } else {
      this.draw();
    }
  }

  // Play from this far into the duration
  play(elapsed) {
    this.startTime = performance.now() - elapsed * this.values.duration * 1000;
    this.playing = true;
    this.requestUpdate();
  }

  // Put the playhead at a position from 0 to 1 and send the value there
  goto(position) {
    const {from, to} = this.values;
    this.position = position;
    this.current = from + (to - from) * this.curve().run(position);
    this.emit('value', this.current);
    this.draw();
  }

  finish() {
    if (this.values.pingpong) {
      this.reversing = !this.reversing;
      this.play(0);
    } else if (this.values.loop) {
      this.play(0);
    } else {
      this.onStop();
      this.emit('complete', true);
    }
  }

  // The chosen curve, with the combinations that don't exist corrected
  curve() {
    const type = easing[this.values.type] ? this.values.type : 'Sinusoidal';
    let ease = type === 'Linear' ? 'None' : this.values.ease;
    if (!easing[type][ease]) ease = 'InOut';
    return {name: `${type}.${ease}`, run: easing[type][ease]};
  }

  draw() {
    const {from, to, duration, loop, pingpong} = this.values;
    const {name, run} = this.curve();
    const ui = this.ui;
    ui.from.textContent = from;
    ui.to.textContent = to;
    ui.duration.textContent = duration + 's';
    ui.name.textContent = name + (pingpong ? ' (pingpong)' : loop ? ' (loop)' : '');
    ui.value.textContent = Math.round((this.current ?? from) * 1e8) / 1e8;

    const context = ui.canvas.getContext('2d');
    context.clearRect(0, 0, width, height);
    context.strokeStyle = context.fillStyle = getComputedStyle(this).color;
    context.globalAlpha = 0.2;
    context.fillRect(0, toY(0), width, 1);
    context.fillRect(0, toY(1), width, 1);
    context.globalAlpha = 1;
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i <= 90; i++) context.lineTo(toX(i / 90), toY(run(i / 90)));
    context.stroke();
    // playhead
    context.fillRect(Math.round(toX(this.position)), toY(1), 1, toY(0) - toY(1));
  }

  dragPlayhead(canvas) {
    let drag;
    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture(event.pointerId);
      drag = {x: this.pointerPosition(event, canvas).x, position: this.position, playing: this.playing};
      this.playing = false;
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!drag) return;
      const moved = (this.pointerPosition(event, canvas).x - drag.x) / width;
      this.goto(Math.max(0, Math.min(1, drag.position + moved)));
    });
    const release = () => {
      // Play on from where the playhead was left
      if (drag?.playing) this.play(this.reversing ? 1 - this.position : this.position);
      drag = null;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
  }
}
MmTimeTween.define('mm-time-tween');
