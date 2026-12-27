import {MmElement} from '../mm-element.js';
import {drawRoll, formatNotes, parseNotes} from '../lib/melody.js';

export class MmMelodyNotes extends MmElement {
  static info = {
    title: 'melody',
    author: 'meemoo',
    description: 'a melody, written as notes; drag a note up or down to change it',
  };
  static inputs = {
    notes: {
      type: 'string',
      lines: true,
      description: 'C4 D4 E4:2, with :beats; r is a rest, and each line is a phrase',
      default: 'C4 C G G A A G:2\nF F E E D D C:2',
    },
    bpm: {type: 'float', description: 'beats per minute', default: 90, min: 20, max: 300},
    transpose: {type: 'int', description: 'semitones up or down', default: 0, min: -24, max: 24},
  };
  static outputs = {melody: {type: 'data:melody', description: 'the melody', retain: true}};
  static css = `
    mm-melody-notes { display: flex; flex-direction: column; height: 100%; min-height: 11em; }
    mm-melody-notes canvas { flex: 1; width: 100%; min-height: 60px; touch-action: none; cursor: ns-resize; }
    mm-melody-notes textarea { box-sizing: border-box; width: 100%; height: 6.5em; resize: none; white-space: pre; }
  `;

  setup() {
    const {canvas, text, info} = this.render(`
      <canvas data-ref="canvas"></canvas>
      <textarea data-ref="text" aria-label="notes" spellcheck="false"></textarea>
      <div class="mm-info" data-ref="info"></div>`);
    Object.assign(this, {canvas, text, info});
    text.addEventListener('input', () => {
      this.persist('notes', text.value);
      this.requestUpdate();
    });
    canvas.addEventListener('pointerdown', (event) => this.grab(event));
    this.resized = new ResizeObserver(() => this.requestUpdate());
  }

  connected() {
    this.resized.observe(this.canvas);
  }

  disconnected() {
    this.resized.disconnect();
  }

  onNotes(notes) {
    if (this.text.value !== notes) this.text.value = notes;
    this.requestUpdate();
  }

  update() {
    const {notes, bpm, transpose} = this.values;
    const {phrases, unread} = parseNotes(notes);
    this.phrases = phrases;
    this.info.textContent = unread.length ? `not a note: ${unread.join(' ')}` : '';
    const {canvas} = this;
    canvas.width = canvas.clientWidth || 200;
    canvas.height = canvas.clientHeight || 80;
    this.boxes = drawRoll(canvas.getContext('2d'), [{phrases}], {
      width: canvas.width,
      height: canvas.height,
      color: getComputedStyle(this).color,
    });
    const tempo = Math.min(300, Math.max(20, bpm));
    const key = JSON.stringify([phrases, tempo, transpose]);
    if (key === this.sent || !phrases.length) return;
    this.sent = key;
    const moved = phrases.map((phrase) =>
      phrase.map(({midi, beats}) => ({midi: midi === null ? null : midi + transpose, beats}))
    );
    this.emit('melody', {bpm: tempo, phrases: moved});
  }

  // Drag a note: as many semitones as rows of the piano roll
  grab(event) {
    const {x, y} = this.pointerPosition(event, this.canvas);
    const near = (box) => Math.abs(y - box.y - box.h / 2);
    const under = this.boxes.filter((box) => x >= box.x && x < box.x + box.w && near(box) < 14);
    if (!under.length) return;
    const index = this.boxes.indexOf(under[0]);
    const phrases = structuredClone(this.phrases);
    const note = phrases.flat().filter(({midi}) => midi !== null)[index];
    const {midi} = note;
    const {row} = this.boxes;
    this.canvas.setPointerCapture(event.pointerId);
    const move = (next) => {
      const to = midi + Math.round((y - this.pointerPosition(next, this.canvas).y) / row);
      if (to === note.midi || to < 24 || to > 96) return;
      note.midi = to;
      this.persist('notes', formatNotes(phrases));
      this.onNotes(this.values.notes);
    };
    this.canvas.addEventListener('pointermove', move);
    const drop = () => this.canvas.removeEventListener('pointermove', move);
    this.canvas.addEventListener('lostpointercapture', drop, {once: true});
  }
}
MmMelodyNotes.define('mm-melody-notes');
