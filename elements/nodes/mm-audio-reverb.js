import {MmSoundElement} from '../lib/sound.js';

// Noise that dies away, a little darker as it goes: the sound of a clap in a hall
function hall(context, seconds) {
  const length = Math.max(1, Math.round(seconds * context.sampleRate));
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let side = 0; side < 2; side++) {
    const samples = buffer.getChannelData(side);
    let dull = 0;
    for (let i = 0; i < length; i++) {
      const age = i / length;
      dull += (Math.random() * 2 - 1 - dull) * (1 - 0.85 * age);
      samples[i] = dull * 10 ** (-3 * age);
    }
  }
  return buffer;
}

export class MmAudioReverb extends MmSoundElement {
  static info = {title: 'reverb', author: 'meemoo', description: 'puts a sound in a room, or a great hall'};
  static ui = false;
  static inputs = {
    audio: {type: 'audio', description: 'the sound'},
    seconds: {type: 'float', description: 'how long it rings', default: 2.5, min: 0.1, max: 10},
    mix: {type: 'float', description: 'how much of the room to hear', default: 0.35, min: 0, max: 1},
  };

  build(context) {
    const audio = context.createGain();
    const room = context.createConvolver();
    const mix = context.createGain();
    const output = context.createGain();
    audio.connect(output);
    audio.connect(room).connect(mix).connect(output);
    return {output, room, inputs: {audio}, params: {mix: mix.gain}};
  }

  adjust(part) {
    const seconds = Math.min(10, Math.max(0.1, this.values.seconds));
    if (part.seconds === seconds) return;
    part.seconds = seconds;
    part.room.buffer = hall(part.output.context, seconds);
  }
}
MmAudioReverb.define('mm-audio-reverb');
