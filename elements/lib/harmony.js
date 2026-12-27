// Four-part harmony for a melody: which chord goes under each note, and who sings what of it.
// Every way to voice every chord is weighed against every way to come from the note before,
// and the cheapest path through the whole melody wins.
import {mapNotes, notesOf} from './melody.js';

const letters = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11};
const tonics = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const keys = [
  'auto',
  ...tonics,
  ...['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'].map((k) => k + 'm'),
];

// [name, root above the tonic, third, fifth, what it costs to use]
const chords = {
  major: [
    ['I', 0, 4, 7, 0],
    ['ii', 2, 3, 7, 1.5],
    ['iii', 4, 3, 7, 4],
    ['IV', 5, 4, 7, 0.5],
    ['V', 7, 4, 7, 0],
    ['vi', 9, 3, 7, 1.5],
  ],
  minor: [
    ['i', 0, 3, 7, 0],
    ['III', 3, 4, 7, 2],
    ['iv', 5, 3, 7, 0.5],
    ['V', 7, 4, 7, 0],
    ['VI', 8, 4, 7, 1],
    ['VII', 10, 4, 7, 2],
  ],
};
// Steps that sound like going somewhere, and some that sound like going back
const good =
  'I>IV I>V I>vi I>ii ii>V IV>V IV>I IV>ii V>I V>vi vi>ii vi>IV iii>vi iii>IV i>iv i>V i>VI i>VII iv>V iv>i iv>VII V>i V>VI VI>iv VI>III VI>VII VII>III VII>i III>VI III>iv'.split(
    ' '
  );
const bad = ['V>IV', 'V>ii', 'V>iv', 'V>VII', 'V>iii'];

// Where each voice is comfortable; it may go `spare` further at a price
const ranges = {alto: [55, 72], tenor: [48, 66], bass: [40, 59]};
const spare = 5;
const outside = (midi, [low, high]) => Math.max(0, low - midi, midi - high);

const profiles = {
  major: [6.4, 2.2, 3.5, 2.3, 4.4, 4.1, 2.5, 5.2, 2.4, 3.7, 2.3, 2.9],
  minor: [6.3, 2.7, 3.5, 5.4, 2.6, 3.5, 2.5, 4.8, 4, 2.7, 3.3, 3.2],
};
const mod = (n) => ((n % 12) + 12) % 12;

/** "Am" → {tonic: 9, mode: 'minor'}; anything else → the key the melody seems to be in. */
export function keyOf(text, notes) {
  const match = String(text)
    .trim()
    .match(/^([A-Ga-g])([#b]?)\s*(m(?!aj)\w*)?/);
  if (match && text !== 'auto') {
    const bend = {'#': 1, b: -1}[match[2]] ?? 0;
    return {tonic: mod(letters[match[1].toUpperCase()] + bend), mode: match[3] ? 'minor' : 'major'};
  }
  // How long each pitch sounds, against how much each key uses it. Melodies tend to end at home.
  let best;
  for (const mode of ['major', 'minor']) {
    const mean = profiles[mode].reduce((sum, weight) => sum + weight, 0) / 12;
    for (let tonic = 0; tonic < 12; tonic++) {
      let score = 0;
      for (const {midi, beats} of notes) score += beats * (profiles[mode][mod(midi - tonic)] - mean);
      if (mod(notes.at(-1).midi - tonic) === 0) score += notes.length * 0.15;
      if (!best || score > best.score) best = {tonic, mode, score};
    }
  }
  return best;
}
export const keyName = ({tonic, mode}) => tonics[tonic] + (mode === 'minor' ? 'm' : '');

const inRange = (pitch, [low, high]) => {
  const found = [];
  for (let midi = low - spare; midi <= high + spare; midi++) if (mod(midi) === pitch) found.push(midi);
  return found;
};

/** Every way to put chords under a note. */
function voicings(midi, {tonic, mode}) {
  const found = [];
  for (const [name, root, third, fifth, price] of chords[mode]) {
    const tones = [0, third, fifth].map((step) => mod(tonic + root + step));
    const fits = tones.includes(mod(midi));
    for (const bass of [...inRange(tones[0], ranges.bass), ...inRange(tones[1], ranges.bass)]) {
      for (const tenor of tones.flatMap((tone) => inRange(tone, ranges.tenor))) {
        if (tenor <= bass || tenor - bass > 19 || tenor >= midi) continue;
        for (const alto of tones.flatMap((tone) => inRange(tone, ranges.alto))) {
          if (alto <= tenor || alto - tenor > 12 || alto >= midi || midi - alto > 14) continue;
          const sung = [bass, tenor, alto, midi].map(mod);
          if (!sung.includes(tones[1])) continue;
          const thirds = sung.filter((pitch) => pitch === tones[1]).length;
          let cost = price + (fits ? 0 : 12);
          if (!sung.includes(tones[2])) cost += 1.5;
          if (mod(bass) !== tones[0]) cost += 2.5;
          if (thirds > 1) cost += 2;
          cost += 1.5 * outside(alto, ranges.alto) + 1.5 * outside(tenor, ranges.tenor);
          cost += 1.5 * outside(bass, ranges.bass);
          found.push({name, cost, midi: [midi, alto, tenor, bass]});
        }
      }
    }
  }
  // A melody too low to have three voices under it: they gather around it
  if (!found.length) {
    const [name, root, third, fifth] = chords[mode][0];
    const below = (step, top) => top - mod(top - (tonic + root + step));
    const bass = below(0, midi);
    found.push({name, cost: 20, midi: [midi, below(third, midi), below(fifth, midi), bass]});
  }
  return found.sort((a, b) => a.cost - b.cost).slice(0, 60);
}

/** What it costs to go from one voicing to the next. */
function step(from, to, strong) {
  let cost = 0;
  for (let voice = 1; voice < 4; voice++) {
    const leap = Math.abs(to.midi[voice] - from.midi[voice]);
    cost += voice === 3 ? leap * 0.12 + (leap > 9 ? 2 : 0) : leap * 0.35 + (leap > 5 ? 2 : 0);
  }
  if (from.name === to.name) cost += strong ? 1.5 : -1;
  else {
    if (!strong) cost += 1.5;
    const move = `${from.name}>${to.name}`;
    if (bad.includes(move)) cost += 4;
    else if (!good.includes(move)) cost += 2;
  }
  // Two voices in step a fifth or an octave apart melt into one
  for (let high = 0; high < 4; high++) {
    for (let low = high + 1; low < 4; low++) {
      if (from.midi[high] === to.midi[high]) continue;
      const before = mod(from.midi[high] - from.midi[low]);
      const after = mod(to.midi[high] - to.midi[low]);
      const together = to.midi[high] - from.midi[high] === to.midi[low] - from.midi[low];
      if (before === after && (after === 0 || after === 7) && together) cost += 6;
    }
  }
  return cost;
}

/** @returns {soprano, alto, tenor, bass, key, chords} with a melody each, and names of chords */
export function harmonize(melody, key = 'auto') {
  const notes = notesOf(melody).filter(({midi}) => midi !== null);
  const home = keyOf(key, notes);
  let paths = [];
  notes.forEach((note, i) => {
    const first = !i || notes[i - 1].line !== note.line;
    const last = i === notes.length - 1 || notes[i + 1].line !== note.line;
    const strong = Number.isInteger(note.start / 2) || note.beats >= 2;
    const cached = voicings(note.midi, home);
    paths = cached.map((voicing) => {
      let {cost} = voicing;
      const tonic = voicing.name.toUpperCase() === 'I';
      if (!i && !tonic) cost += 3;
      if (last && !tonic) cost += voicing.name === 'V' ? 2 : 5;
      if (i === notes.length - 1 && !tonic) cost += 10;
      if (!i) return {cost, voicing, from: null};
      let best = null;
      for (const path of paths) {
        const total = path.cost + step(path.voicing, voicing, strong || first);
        if (!best || total < best.cost) best = {cost: total, voicing, from: path};
      }
      best.cost += cost;
      return best;
    });
  });
  const chosen = [];
  let path = paths.reduce((best, next) => (next.cost < best.cost ? next : best));
  for (; path; path = path.from) chosen.unshift(path.voicing);
  const part = (voice) => mapNotes(melody, (_, index) => chosen[index].midi[voice]);
  return {
    soprano: part(0),
    alto: part(1),
    tenor: part(2),
    bass: part(3),
    key: keyName(home),
    chords: chosen.map(({name}) => name),
  };
}
