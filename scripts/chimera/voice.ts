// @ts-nocheck: its imports are in a checkout of CHIMERA; see build.ts
// The worker that sings: lyrics and a melody in, samples and the mouth's movements out.
//   in:  {wasm, dictionary} once, then jobs {id, lyrics, melody, …}. A new job replaces the last.
//   out: {id, progress} while it sings, then {id, samples, face, words} or {id, error}
import {fitLine} from 'chimera/src/song/fit.ts';
import {call, chimeraModule, initChimera} from 'chimera/src/wasm/chimera.ts';
import {CONTROL_KEYS, scheduleRecords} from 'chimera/src/wasm/wire.ts';
import {decodeTelemetry, TELE_HEADER, TELE_LABELS, telemetryLength} from 'chimera/src/worklet/telemetry.ts';

const SOURCE = `f0 glide pressure breathiness tension fry roughness vibratoDepth vibratoRate drift voiced
  brightness`.split(/\s+/);
const RATE = 48000;
const HOP = 800; // a picture of the face, 60 times a second
const SCOPE = 32;
const ARTICULATORS = CONTROL_KEYS.length - 5;

let ready;
let newest = 0;

self.onmessage = async ({data}) => {
  if (data.wasm) {
    ready = initChimera(data.wasm).then(() => call('g2pLoad', {text: data.dictionary}));
    ready.catch(() => {});
    return;
  }
  newest = data.id;
  try {
    await ready;
    await sing(data);
  } catch (error) {
    self.postMessage({id: data.id, error: String(error?.message ?? error)});
  }
};

/** Lets a newer job in: the message that brings it waits for this task to end. */
const breathe = () => new Promise((done) => setTimeout(done));

/** Syllables of the lyrics on the notes of the melody: [{midi, start, beats, syl}], in beats. */
function fit({lyrics, language, melody}) {
  const lines = lyrics
    .split(/\n+/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => call('lyricsToSyllables', {text, lang: language}))
    .filter((line) => line.length);
  const la = call('lyricsToSyllables', {text: 'la', lang: 'en'});
  const sung = [];
  let start = 0;
  melody.phrases.forEach((phrase, index) => {
    // The notes without their rests, and where each really starts
    const notes = [];
    const places = [];
    let beats = 0;
    for (const note of phrase) {
      if (note.midi !== null) {
        places.push({from: beats, start});
        notes.push([note.midi, note.beats]);
        beats += note.beats;
      }
      start += note.beats;
    }
    if (!notes.length) return;
    const place = (at) => {
      const found = places.findLast(({from}) => from <= at + 1e-6);
      return found.start + at - found.from;
    };
    const line = lines.length ? lines[index % lines.length] : notes.map(() => la[0]);
    let at = 0;
    for (const note of fitLine(line, notes).notes) {
      const from = place(at);
      at += note.beats;
      sung.push({midi: note.midi, start: from, beats: place(at - 1e-3) + 1e-3 - from, syl: note.syl});
    }
  });
  return sung;
}

/** Notes that follow each other without a rest are planned as one. */
function plan(sung, {body, bpm, vibrato, lead}) {
  const gestures = [];
  const runs = [];
  for (const note of sung) {
    const run = runs.at(-1);
    const last = run?.at(-1);
    if (last && note.start - last.start - last.beats < 0.01) run.push(note);
    else runs.push([note]);
  }
  for (const run of runs) {
    run.at(-1).syl = {...run.at(-1).syl, phraseEnd: true};
    const t0 = lead + (run[0].start * 60) / bpm;
    gestures.push(...call('planSong', {notes: run, options: {body, bpm, t0, vibrato}}).gestures);
  }
  return gestures;
}

async function sing(job) {
  const {id, body, source, lead, tail, melody} = job;
  const sung = fit(job);
  const gestures = plan(sung, {...job, bpm: melody.bpm});
  const beat = 60 / melody.bpm;
  const beats = melody.phrases.flat().reduce((sum, note) => sum + note.beats, 0);
  const frames = Math.ceil(((lead + beats * beat + tail) * RATE) / HOP);

  const x = new WebAssembly.Instance(chimeraModule(), {}).exports;
  const h = x.engine_new(RATE);
  x.engine_set_body(h, body.female, body.child);
  const values = new Float64Array(x.memory.buffer, x.engine_values(h), 32).fill(NaN);
  for (const [name, value] of Object.entries(source)) values[SOURCE.indexOf(name)] = value;
  if (sung.length) values[SOURCE.indexOf('f0')] = 440 * 2 ** ((sung[0].midi - 69) / 12);
  x.engine_set_source(h);
  if (gestures.length > x.engine_score_room(h)) throw new Error('too long to sing in one breath');
  scheduleRecords(x, h, gestures, 0, false);

  const samples = new Float32Array(frames * HOP);
  let face;
  let size;
  let shape;
  let breath = performance.now();
  for (let i = 0; i < frames; i++) {
    const out = x.engine_render(h, HOP);
    samples.set(new Float32Array(x.memory.buffer, out, HOP), i * HOP);
    const pointer = x.engine_telemetry(h);
    const length = telemetryLength(new Float64Array(x.memory.buffer, pointer, TELE_HEADER));
    const {t, nPh, nOr} = decodeTelemetry(
      new Float64Array(x.memory.buffer, pointer, length),
      new Uint8Array(x.memory.buffer, x.engine_tele_labels(h), TELE_LABELS)
    );
    if (!face) {
      // The file layout of CHIMERA's TeleTrack, which replays it
      size = 11 + ARTICULATORS + 3 * (nPh + nOr) + 2 * SCOPE;
      face = new ArrayBuffer(48 + 4 * frames * size);
      const header = new DataView(face);
      new Uint8Array(face).set([67, 72, 84, 76]); // CHTL
      const about = [1, RATE, HOP, frames, size, ARTICULATORS, nPh, nOr, SCOPE];
      about.forEach((n, at) => header.setUint32(4 + 4 * at, n, true));
      header.setFloat32(40, body.female, true);
      header.setFloat32(44, body.child, true);
      shape = new Float32Array(face, 48);
    }
    const thin = (all) => Array.from({length: SCOPE}, (_, n) => all[Math.floor((n * all.length) / SCOPE)]);
    const {phLen, orLen, velumPort, f0, voicing, pLung, outRms, noiseLevel, noiseNode, gate, clock} = t;
    let at = i * size;
    shape.set([phLen, orLen, velumPort, f0, voicing, pLung, outRms, noiseLevel, noiseNode, gate, clock], at);
    at += 11;
    for (const part of [
      t.artic,
      t.phAreas,
      t.orAreas,
      t.pressureRms,
      t.flow,
      thin(t.glottalArea),
      thin(t.glottalFlow),
    ]) {
      shape.set(part, at);
      at += part.length;
    }
    if (performance.now() - breath > 100) {
      self.postMessage({id, progress: i / frames});
      await breathe();
      if (id !== newest) return x.engine_free(h);
      breath = performance.now();
    }
  }
  x.engine_free(h);
  const words = sung
    .filter(({syl}) => !syl.melisma)
    .map(({start, syl}) => ({at: start * beat, text: syl.text, end: syl.wordEnd}));
  self.postMessage({id, samples, rate: RATE, face, words}, [samples.buffer, face]);
}
