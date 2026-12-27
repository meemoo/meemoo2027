import {MmSoundElement} from '../lib/sound.js';

export class MmAudioOsc extends MmSoundElement {
  static info = {title: 'oscillator', author: 'meemoo', description: 'a steady tone'};
  static ui = false;
  static inputs = {
    frequency: {type: 'float', description: 'pitch, in Hz', default: 220, min: 0, max: 20000},
    wave: {
      type: 'string',
      description: 'shape of the wave',
      options: ['sine', 'triangle', 'sawtooth', 'square'],
      default: 'sine',
    },
    level: {type: 'float', description: 'how loud, 0 to 1', default: 0.2, min: 0, max: 1},
    bend: {type: 'audio', description: 'a sound that moves the pitch up and down'},
    depth: {type: 'float', description: 'how far it moves the pitch, in Hz', default: 50, min: 0, max: 5000},
  };

  build(context) {
    const osc = context.createOscillator();
    const output = context.createGain();
    const bend = context.createGain();
    bend.connect(osc.frequency);
    osc.connect(output);
    osc.start();
    return {
      osc,
      output,
      inputs: {bend},
      params: {frequency: osc.frequency, level: output.gain, depth: bend.gain},
      stop: () => osc.stop(),
    };
  }

  adjust({osc}) {
    const {wave} = this.values;
    if (this.inputs.wave.options.includes(wave) && osc.type !== wave) osc.type = wave;
  }
}
MmAudioOsc.define('mm-audio-osc');
