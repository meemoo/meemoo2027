import {MmSoundElement} from '../lib/sound.js';

export class MmAudioGain extends MmSoundElement {
  static info = {
    title: 'mixer',
    author: 'meemoo',
    description: 'adds up all sounds wired to it, and sets how loud and from which side they come',
  };
  static ui = false;
  static inputs = {
    audio: {type: 'audio', description: 'sounds to mix: wire as many as you like'},
    level: {type: 'float', description: 'how loud: 0 is silent, 1 as it came', default: 1, min: 0, max: 4},
    pan: {type: 'float', description: '-1 is left, 1 is right', default: 0, min: -1, max: 1},
    shake: {type: 'audio', description: 'a sound that moves the loudness (a slow one: tremolo)'},
  };

  build(context) {
    const audio = context.createGain();
    const output = context.createStereoPanner();
    audio.connect(output);
    return {output, inputs: {audio, shake: audio.gain}, params: {level: audio.gain, pan: output.pan}};
  }
}
MmAudioGain.define('mm-audio-gain');
