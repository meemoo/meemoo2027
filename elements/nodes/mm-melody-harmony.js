import {MmElement} from '../mm-element.js';
import {harmonize, keys} from '../lib/harmony.js';
import {asMelody, drawRoll} from '../lib/melody.js';

const voices = ['soprano', 'alto', 'tenor', 'bass'];

export class MmMelodyHarmony extends MmElement {
  static info = {
    title: 'harmony',
    author: 'meemoo',
    description: 'writes three voices under a melody, for four to sing together',
  };
  static inputs = {
    melody: {type: 'data:melody', description: 'the melody: the highest voice'},
    key: {type: 'string', description: 'the key, or auto to find it', options: keys, default: 'auto'},
  };
  static outputs = {
    soprano: {type: 'data:melody', description: 'the highest voice: the melody', retain: true},
    alto: {type: 'data:melody', description: 'the second voice', retain: true},
    tenor: {type: 'data:melody', description: 'the third voice', retain: true},
    bass: {type: 'data:melody', description: 'the lowest voice', retain: true},
    chords: {type: 'string', description: 'the chords', retain: true},
  };
  static css = `
    mm-melody-harmony { display: flex; flex-direction: column; height: 100%; min-height: 6em; }
    mm-melody-harmony canvas { flex: 1; width: 100%; min-height: 60px; }
  `;

  setup() {
    const {canvas, info} = this.render(`
      <canvas data-ref="canvas"></canvas>
      <div class="mm-info" data-ref="info"></div>`);
    Object.assign(this, {canvas, info});
    this.resized = new ResizeObserver(() => this.draw());
  }

  connected() {
    this.resized.observe(this.canvas);
  }

  disconnected() {
    this.resized.disconnect();
  }

  update() {
    const melody = asMelody(this.values.melody);
    if (!melody) {
      this.info.textContent = 'needs a melody';
      return;
    }
    const asked = JSON.stringify([melody, this.values.key]);
    if (asked === this.asked) return;
    this.asked = asked;
    this.parts = harmonize(melody, this.values.key);
    const {key, chords} = this.parts;
    // A chord is held until the next
    const names = chords.filter((name, i) => name !== chords[i - 1]).join(' ');
    this.info.textContent = `${key}: ${names}`;
    this.draw();
    for (const voice of voices) this.emit(voice, this.parts[voice]);
    this.emit('chords', names);
  }

  draw() {
    const {canvas, parts} = this;
    if (!parts) return;
    canvas.width = canvas.clientWidth || 200;
    canvas.height = canvas.clientHeight || 80;
    drawRoll(
      canvas.getContext('2d'),
      voices.map((voice) => parts[voice]),
      {width: canvas.width, height: canvas.height, color: getComputedStyle(this).color}
    );
  }
}
MmMelodyHarmony.define('mm-melody-harmony');
