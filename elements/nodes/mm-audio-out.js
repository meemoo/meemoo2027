import {MmElement} from '../mm-element.js';
import {Patch} from '../lib/patch.js';
import {audioContext, patchbay} from '../lib/sound.js';

export class MmAudioOut extends MmElement {
  static info = {
    title: 'audio out',
    author: 'meemoo',
    description: 'makes the patch of all sounds wired to it, and plays it',
  };
  static inputs = {
    audio: {type: 'audio', description: 'sounds to hear: wire as many as you like'},
    play: {type: 'bang', description: 'play from the start'},
    stop: {type: 'bang', description: 'stop'},
    volume: {type: 'float', description: 'how loud, 0 to 1', default: 0.8, min: 0, max: 1},
    loop: {type: 'boolean', description: 'start again at the end', default: true},
  };
  static outputs = {
    playing: {type: 'boolean', description: 'whether it plays', retain: true},
    position: {type: 'number', description: 'where the music is, from 0 to 1'},
    level: {type: 'number', description: 'how loud it is now, from 0 to 1'},
    ended: {type: 'bang', description: 'when it played to the end, without loop'},
  };
  static css = `
    mm-audio-out { display: flex; flex-direction: column; gap: 4px; height: 100%; padding: 4px; box-sizing: border-box; }
    mm-audio-out canvas { flex: 1; width: 100%; min-height: 40px; }
  `;

  setup() {
    const {button, canvas, info} = this.render(`
      <button type="button" data-ref="button">play</button>
      <canvas data-ref="canvas"></canvas>
      <div class="mm-info" data-ref="info"></div>`);
    Object.assign(this, {button, canvas, info});
    this.sources = new Map(); // what every wire brings
    button.addEventListener('click', () => (this.wanted ? this.onStop() : this.onPlay()));
    this.changed = () => this.requestUpdate();
  }

  connected() {
    patchbay.addEventListener('change', this.changed);
  }

  disconnected() {
    patchbay.removeEventListener('change', this.changed);
    this.onStop();
  }

  receive(name, value, wire) {
    if (name !== 'audio') return super.receive(name, value, wire);
    // A wire can bring its sound before this node is set up
    (this.sources ??= new Map()).set(wire, value);
    this.values.audio = value;
    this._notify(name, value);
    this.requestUpdate();
  }

  wireRemoved(name, wire) {
    if (this.sources.delete(wire)) this.requestUpdate();
  }

  // The browser lets sound start on a click only, so the context waits for one
  onPlay() {
    const context = audioContext();
    if (!this.patch) {
      this.master = context.createGain();
      this.master.gain.value = this.values.volume;
      const limiter = context.createDynamicsCompressor();
      Object.assign(limiter.threshold, {value: -6});
      Object.assign(limiter.ratio, {value: 12});
      Object.assign(limiter.attack, {value: 0.003});
      this.analyser = context.createAnalyser();
      this.analyser.fftSize = 1024;
      this.wave = new Float32Array(this.analyser.fftSize);
      this.master.connect(limiter).connect(this.analyser).connect(context.destination);
      this.patch = new Patch(context, this.master);
    }
    this.patch.stop();
    this.wanted = true;
    this.button.textContent = 'stop';
    this.requestUpdate();
  }

  onStop() {
    if (!this.wanted) return;
    this.wanted = false;
    this.button.textContent = 'play';
    this.patch.close();
    this.info.textContent = '';
    this.emit('playing', false);
    this.emit('level', 0);
  }

  onVolume(volume) {
    this.master?.gain.setTargetAtTime(Math.max(0, volume), this.master.context.currentTime, 0.02);
  }

  update() {
    if (!this.wanted) return;
    const {patch} = this;
    patch.setLoop(this.values.loop);
    patch.compile(this.sources.values());
    if (!patch.playing && patch.busy === null) {
      patch.start();
      this.emit('playing', true);
    }
  }

  tick() {
    if (!this.wanted) return;
    const {patch, analyser, wave} = this;
    if (patch.ended) {
      this.onStop();
      this.emit('ended', true);
      return;
    }
    this.info.textContent = this.status();
    const time = patch.time();
    if (time !== null && patch.length < Infinity) {
      this.emit('position', Math.min(1, Math.max(0, time / patch.length)));
    }
    analyser.getFloatTimeDomainData(wave);
    this.emit('level', Math.min(1, Math.max(...wave.map(Math.abs))));
    this.draw();
  }

  status() {
    const {patch} = this;
    if (!this.sources.size) return 'wire a sound to it';
    if (patch.context.state !== 'running') return 'click to let it sound';
    const {busy} = patch;
    const count = `${patch.parts.size} node${patch.parts.size === 1 ? '' : 's'}`;
    if (busy !== null) return `${patch.playing ? 'next' : 'getting ready'}: ${Math.round(busy * 100)}%`;
    return patch.length < Infinity ? `${count}, ${patch.length.toFixed(1)} s` : count;
  }

  draw() {
    const {canvas, wave} = this;
    canvas.width = canvas.clientWidth || 150;
    canvas.height = canvas.clientHeight || 40;
    const {width, height} = canvas;
    const context = canvas.getContext('2d');
    context.strokeStyle = getComputedStyle(this).color;
    context.beginPath();
    // From a rise through zero, so that a steady tone stands still
    let from = wave.findIndex((value, i) => value <= 0 && wave[i + 1] > 0);
    if (from < 0 || from > wave.length / 2) from = 0;
    for (let i = 0; i < wave.length / 2; i++) {
      context.lineTo((i / (wave.length / 2 - 1)) * width, (0.5 - wave[from + i] / 2) * height);
    }
    context.stroke();
  }
}
MmAudioOut.define('mm-audio-out');
