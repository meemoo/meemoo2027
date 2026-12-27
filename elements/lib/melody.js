// Melodies on wires: {bpm, phrases: [[{midi, beats}]]}. A rest has midi null.
// As text, a line is a phrase (a breath, a line of lyrics) and a word is a note:
//   C4 D4 E4:2      E for two beats
//   F# Bb:1/2 r     no octave: that of the note before. r is a rest, | is ignored
const steps = {c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11};
const names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const token = /^(?:([a-g])([#♯b♭]*)(-?\d)?|r|_)(?::(\d*\.?\d+)(?:\/(\d+))?)?$/i;

export const noteName = (midi) => names[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);

/** Text → {phrases, unread}: `unread` has the words that are no notes. */
export function parseNotes(text) {
  const unread = [];
  let octave = 4;
  const phrases = String(text)
    .split('\n')
    .map((line) =>
      line
        .split(/[\s|,]+/)
        .filter(Boolean)
        .flatMap((word) => {
          const match = word.match(token);
          const beats = match ? Number(match[4] ?? 1) / Number(match[5] ?? 1) : 0;
          if (!match || !(beats > 0 && beats <= 64)) {
            unread.push(word);
            return [];
          }
          const [, letter, signs = '', height] = match;
          if (!letter) return [{midi: null, beats}];
          if (height) octave = Number(height);
          const bend = [...signs].reduce((sum, sign) => sum + ('#♯'.includes(sign) ? 1 : -1), 0);
          return [{midi: 12 * (octave + 1) + steps[letter.toLowerCase()] + bend, beats}];
        })
    )
    .filter((phrase) => phrase.length);
  return {phrases, unread};
}

export function formatNotes(phrases) {
  const length = (beats) => (beats === 1 ? '' : `:${Number(beats.toFixed(4))}`);
  return phrases
    .map((phrase) =>
      phrase.map(({midi, beats}) => (midi === null ? 'r' : noteName(midi)) + length(beats)).join(' ')
    )
    .join('\n');
}

/** What came in on a wire, or was typed: a melody or its text. Null if there are no notes in it. */
export function asMelody(value) {
  let melody = value;
  if (typeof value === 'string') {
    try {
      melody = JSON.parse(value);
    } catch {
      melody = {bpm: 100, phrases: parseNotes(value).phrases};
    }
  }
  const phrases = melody?.phrases;
  return Array.isArray(phrases) && phrases.flat().some(({midi}) => midi !== null) ? melody : null;
}

/** Its notes with the beat each starts on, and the phrase it is in. */
export function notesOf(melody) {
  let start = 0;
  return melody.phrases.flatMap((phrase, line) =>
    phrase.map((note) => {
      const placed = {...note, start, line};
      start += note.beats;
      return placed;
    })
  );
}

export const secondsOf = ({bpm, phrases}) =>
  (phrases.flat().reduce((sum, {beats}) => sum + beats, 0) * 60) / bpm;

export const mapNotes = (melody, change) => {
  let index = 0;
  return {
    ...melody,
    phrases: melody.phrases.map((phrase) =>
      phrase.map((note) => (note.midi === null ? note : {...note, midi: change(note.midi, index++)}))
    ),
  };
};

/** A piano roll. `now` is the beat being played, or null. Returns where each note was drawn. */
export function drawRoll(context, voices, {width, height, color, now = null}) {
  context.clearRect(0, 0, width, height);
  const all = voices.map(notesOf);
  const pitches = all.flat().flatMap(({midi}) => (midi === null ? [] : [midi]));
  if (!pitches.length) return [];
  const low = Math.min(...pitches) - 2;
  const row = Math.min(14, height / (Math.max(...pitches) - low + 3));
  const last = all[0].at(-1);
  const beat = width / (last.start + last.beats);
  const middle = (height - row * (Math.max(...pitches) - low + 3)) / 2;
  const y = (midi) => height - middle - (midi - low + 1) * row;
  context.fillStyle = color;
  context.globalAlpha = 0.15;
  for (const {start, line} of all[0].filter(({line}, i, notes) => i && line !== notes[i - 1].line)) {
    if (line) context.fillRect(start * beat, 0, 1, height);
  }
  const boxes = [];
  all.forEach((notes, voice) => {
    for (const {midi, start, beats} of notes) {
      if (midi === null) continue;
      const box = {x: start * beat, y: y(midi), w: Math.max(2, beats * beat - 1), h: Math.max(2, row - 1)};
      const playing = now !== null && now >= start && now < start + beats;
      context.globalAlpha = playing ? 1 : voices.length > 1 ? 0.75 - voice * 0.12 : 0.6;
      context.fillRect(box.x, box.y, box.w, box.h);
      boxes.push({...box, midi, voice});
    }
  });
  context.globalAlpha = 1;
  return Object.assign(boxes, {row});
}
