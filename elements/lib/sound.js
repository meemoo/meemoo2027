// Sound on wires. An `audio` wire carries no samples but a handle on the node it comes from. So
// the audio nodes of an app are a drawing of a Web Audio patch, and <mm-audio-out> makes it: it
// follows the wires back from itself, builds what it finds, and rebuilds only what changed.
//
//   class MmAudioThing extends MmSoundElement {
//     static inputs = {audio: {type: 'audio'}, gain: {type: 'float', default: 1}};
//     build(context) {
//       const node = context.createGain();
//       return {inputs: {audio: node}, params: {gain: node.gain}, output: node};
//     }
//   }
//
// build() returns a part:
//   output   the AudioNode others hear
//   inputs   for each audio input: an AudioNode, or an AudioParam to modulate
//   params   for each number input: the AudioParam that follows it, without clicks
//   player   optional: the AudioNode a clip (below) plays into, if that isn't the output
//   stop()   optional: when the part is taken out
// adjust(part) is for all other inputs, and runs after build() and after each change.
//
// A node that plays something with a beginning and an end has a `clip` instead:
// {samples: [Float32Array], rate, lead, seconds}. Beat 0 is `lead` seconds into the samples, and
// `seconds` is how long the music lasts; what follows rings on over the next round. While a node
// works on its clip, `busy` says how far it is, from 0 to 1.
import {MmElement} from '../mm-element.js';
import {baseType} from './types.js';

let shared;
/** The one AudioContext of the page: nodes of two can't be connected. Ask for it on a click. */
export function audioContext() {
  shared ||= new AudioContext();
  if (shared.state === 'suspended') shared.resume();
  return shared;
}

/** Fires `change` when any drawing changed: a wire, a clip, a node. */
export const patchbay = new EventTarget();
export const patchChanged = () => patchbay.dispatchEvent(new Event('change'));

const isSound = (value) => value instanceof AudioNode || Boolean(value?.build);

/** Adds sound to a base class. */
export const withSound = (Base) =>
  class extends Base {
    constructor() {
      super();
      this.sources = {}; // for each audio input, what every wire brings
      this.parts = new Set(); // built from this node, by whoever plays it
      this.clip = null;
      this.busy = null;
      this.sound = {element: this, label: this.constructor.info.title, build: (...all) => this.make(...all)};
    }

    connectedCallback() {
      super.connectedCallback();
      this.emit('audio', this.sound);
      patchChanged();
    }

    disconnectedCallback() {
      super.disconnectedCallback();
      patchChanged();
    }

    receive(name, value, wire) {
      if (baseType(this.inputs[name]?.type) !== 'audio') return super.receive(name, value, wire);
      if (!isSound(value)) return;
      this.values[name] = value;
      (this.sources[name] ||= new Map()).set(wire, value);
      this._notify(name, value);
      patchChanged();
    }

    wireRemoved(name, wire) {
      if (this.sources[name]?.delete(wire)) patchChanged();
    }

    update() {
      for (const part of this.parts) this.tune(part);
    }

    build(context) {
      return {output: context.createGain()};
    }

    adjust() {}

    make(context, transport) {
      const part = this.build(context, transport);
      this.tune(part, true);
      this.parts.add(part);
      const {stop} = part;
      part.stop = () => {
        this.parts.delete(part);
        stop?.();
      };
      return part;
    }

    tune(part, now = false) {
      for (const [name, param] of Object.entries(part.params ?? {})) {
        const value = this.values[name];
        if (!Number.isFinite(value)) continue;
        if (now) param.value = value;
        else param.setTargetAtTime(value, part.output.context.currentTime, 0.02);
      }
      this.adjust(part);
    }
  };

export class MmSoundElement extends withSound(MmElement) {
  static outputs = {audio: {type: 'audio', description: 'the sound', retain: true}};
}
