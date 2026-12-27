import {MmSoundElement} from '../lib/sound.js';

export class MmAudioFilter extends MmSoundElement {
  static info = {title: 'filter', author: 'meemoo', description: 'lets some of a sound through'};
  static ui = false;
  static inputs = {
    audio: {type: 'audio', description: 'the sound to filter'},
    type: {
      type: 'string',
      description: 'which part to keep: the low, the high, or a band of it',
      options: ['lowpass', 'highpass', 'bandpass', 'notch'],
      default: 'lowpass',
    },
    frequency: {type: 'float', description: 'where it cuts, in Hz', default: 1000, min: 10, max: 20000},
    q: {type: 'float', description: 'how sharply it cuts', default: 1, min: 0.01, max: 30},
    sweep: {type: 'audio', description: 'a sound that moves the frequency'},
    depth: {type: 'float', description: 'how far it moves, in Hz', default: 500, min: 0, max: 10000},
  };

  build(context) {
    const filter = context.createBiquadFilter();
    const sweep = context.createGain();
    sweep.connect(filter.frequency);
    return {
      output: filter,
      inputs: {audio: filter, sweep},
      params: {frequency: filter.frequency, q: filter.Q, depth: sweep.gain},
    };
  }

  adjust({output}) {
    const {type} = this.values;
    if (this.inputs.type.options.includes(type) && output.type !== type) output.type = type;
  }
}
MmAudioFilter.define('mm-audio-filter');
