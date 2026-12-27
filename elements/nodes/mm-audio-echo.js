import {MmSoundElement} from '../lib/sound.js';

export class MmAudioEcho extends MmSoundElement {
  static info = {title: 'echo', author: 'meemoo', description: 'repeats a sound, fainter each time'};
  static ui = false;
  static inputs = {
    audio: {type: 'audio', description: 'the sound to repeat'},
    time: {type: 'float', description: 'seconds between repeats', default: 0.35, min: 0, max: 5},
    feedback: {type: 'float', description: 'how much of it comes back', default: 0.4, min: 0, max: 0.95},
    mix: {type: 'float', description: 'how loud the repeats are', default: 0.5, min: 0, max: 1},
  };

  build(context) {
    const audio = context.createGain();
    const delay = context.createDelay(5);
    const feedback = context.createGain();
    const mix = context.createGain();
    const output = context.createGain();
    audio.connect(output);
    audio.connect(delay).connect(mix).connect(output);
    delay.connect(feedback).connect(delay);
    return {
      output,
      inputs: {audio},
      params: {time: delay.delayTime, feedback: feedback.gain, mix: mix.gain},
      stop: () => feedback.disconnect(),
    };
  }
}
MmAudioEcho.define('mm-audio-echo');
