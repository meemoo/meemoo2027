import {asMelody, notesOf, secondsOf} from '../lib/melody.js';
import {MmSoundElement, patchChanged} from '../lib/sound.js';

const RATE = 44100;
const LEAD = 0.05;

export class MmAudioSynth extends MmSoundElement {
  static info = {title: 'synth', author: 'meemoo', description: 'plays a melody with a simple tone'};
  static inputs = {
    melody: {type: 'data:melody', lines: true, description: 'the melody, or its notes: C4 D4 E4:2'},
    wave: {
      type: 'string',
      description: 'shape of the wave',
      options: ['sine', 'triangle', 'sawtooth', 'square'],
      default: 'triangle',
    },
    attack: {type: 'float', description: 'seconds until a note is loud', default: 0.01, min: 0.001, max: 2},
    decay: {
      type: 'float',
      description: 'seconds until a held note has faded',
      default: 1.5,
      min: 0.02,
      max: 20,
    },
    release: {type: 'float', description: 'seconds a note rings on', default: 0.2, min: 0.005, max: 4},
    octave: {type: 'int', description: 'octaves up or down', default: 0, min: -4, max: 4},
    level: {type: 'float', description: 'how loud, 0 to 1', default: 0.3, min: 0, max: 1},
  };
  static css = `mm-audio-synth { display: block; padding: 4px; }`;

  setup() {
    this.info = this.render('<div class="mm-info" data-ref="info"></div>').info;
  }

  build(context) {
    const output = context.createGain();
    return {output, params: {level: output.gain}};
  }

  update() {
    super.update();
    const {melody: input, wave, attack, decay, release, octave} = this.values;
    const melody = asMelody(input);
    const key = JSON.stringify([melody, wave, attack, decay, release, octave]);
    if (key === this.made) return;
    this.made = key;
    this.info.textContent = melody ? `${notesOf(melody).length} notes` : 'needs a melody';
    this.play(melody, key);
  }

  // The whole melody at once, faster than it sounds
  async play(melody, key) {
    if (!melody) {
      this.clip = this.busy = null;
      return patchChanged();
    }
    const {wave, octave} = this.values;
    const [attack, decay, release] = ['attack', 'decay', 'release'].map((name) =>
      Math.max(0.002, this.values[name])
    );
    const seconds = secondsOf(melody);
    this.busy = 0;
    const context = new OfflineAudioContext(1, Math.ceil((LEAD + seconds + release * 2 + 0.1) * RATE), RATE);
    for (const {midi, start, beats} of notesOf(melody)) {
      if (midi === null) continue;
      const at = LEAD + (start * 60) / melody.bpm;
      const end = at + (beats * 60) / melody.bpm;
      const osc = context.createOscillator();
      if (this.inputs.wave.options.includes(wave)) osc.type = wave;
      osc.frequency.value = 440 * 2 ** ((midi - 69) / 12 + octave);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(1, Math.min(end, at + attack));
      if (at + attack < end) gain.gain.setTargetAtTime(0, at + attack, decay / 3);
      gain.gain.setTargetAtTime(0, end, release / 3);
      osc.connect(gain).connect(context.destination);
      osc.start(at);
      osc.stop(end + release * 2);
    }
    const buffer = await context.startRendering();
    if (key !== this.made) return; // changed meanwhile
    this.busy = null;
    this.clip = {samples: [buffer.getChannelData(0)], rate: RATE, lead: LEAD, seconds};
    patchChanged();
  }
}
MmAudioSynth.define('mm-audio-synth');
