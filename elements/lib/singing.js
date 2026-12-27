// The singing of <mm-audio-head>: CHIMERA's voice in a worker per head, since four at once are
// too much for the one thread that sound runs on. A song is sung ahead, about three times as fast
// as it sounds, and what the mouth did is kept with it for the 3D head to replay.
import {bones, loadHead} from '../vendor/chimera-head.js';
import {dictionary, engine, worker as source} from '../vendor/chimera-voice.js';
import {secondsOf} from './melody.js';

async function unpack(text) {
  const packed = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

let parts;
const unpacked = () =>
  (parts ||= Promise.all([
    unpack(engine),
    unpack(dictionary).then((bytes) => new TextDecoder().decode(bytes)),
    unpack(bones),
  ]));

// {female, child} is the body; `rate` keeps the voices' vibrato from moving as one
export const voices = {
  soprano: {body: {female: 1, child: 0}, tension: 0.5, rate: 5.7, gain: 0.6},
  alto: {body: {female: 0.8, child: 0}, tension: 0.5, rate: 5.4, gain: 0.8},
  tenor: {body: {female: 0.2, child: 0}, tension: 0.55, rate: 5.1, gain: 0.8},
  bass: {body: {female: 0, child: 0}, tension: 0.55, rate: 4.8, gain: 1.3},
  child: {body: {female: 0, child: 1}, tension: 0.45, rate: 6, gain: 0.7},
};

const LEAD = 0.3; // room for consonants before the first beat
const TAIL = 0.4;

// Songs sung before: for undo, and for two heads with the same part
const sung = new Map();
const KEPT = 12;

/** One head's voice. `onchange` is called with {busy} while it sings, then {clip} or {error}. */
export class Voice {
  constructor(onchange) {
    this.onchange = onchange;
    this.id = 0;
  }

  async sing({lyrics, melody, voice, language, vibrato, breath}) {
    const id = ++this.id;
    const {body, tension, rate} = voices[voice] ?? voices.alto;
    const air = {voiced: 1, pressure: 9, tension, vibratoRate: rate, breathiness: breath};
    const job = {lyrics, melody, language, vibrato, body, source: air, lead: LEAD, tail: TAIL};
    const key = JSON.stringify(job);
    if (sung.has(key)) return this.onchange({clip: sung.get(key)});
    this.onchange({busy: 0});
    if (!this.worker) await this.hire();
    if (id !== this.id || !this.worker) return;
    this.worker.onmessage = ({data}) => {
      if (data.id !== this.id) return;
      if (data.progress !== undefined) return this.onchange({busy: data.progress});
      if (data.error) return this.onchange({error: data.error});
      const {samples, face, words} = data;
      const clip = {samples: [samples], rate: data.rate, lead: LEAD, seconds: secondsOf(melody), face, words};
      sung.set(key, clip);
      if (sung.size > KEPT) sung.delete(sung.keys().next().value);
      this.onchange({clip});
    };
    this.worker.postMessage({id, ...job});
  }

  async hire() {
    const [wasm, words] = await unpacked();
    if (this.worker) return;
    const url = URL.createObjectURL(new Blob([source], {type: 'text/javascript'}));
    this.worker = new Worker(url);
    URL.revokeObjectURL(url);
    this.worker.postMessage({wasm, dictionary: words});
  }

  /** Forgets the song it is working on, and lets the worker go. */
  stop() {
    this.id++;
    this.worker?.terminate();
    this.worker = null;
  }
}

let heads;
/** A head to draw, for a voice. */
export async function makeSinger(voice) {
  heads ||= unpacked().then(async ([wasm]) => {
    const {instance} = await WebAssembly.instantiate(wasm, {});
    return loadHead(instance.exports);
  });
  const [{Singer}, [, , mesh]] = await Promise.all([heads, unpacked()]);
  return new Singer((voices[voice] ?? voices.alto).body, mesh);
}
