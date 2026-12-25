import {MmElement} from '../mm-element.js';

// After https://github.com/BrianHicks/Markov-Generator
const wordAndSpace = /[.,?"();\-!':—^\p{L}\p{M}\p{N}_]+ /gu;

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Every successor is listed as often as it occurs, so picking is weighted
function markov(text, length) {
  const found = text.match(wordAndSpace) || [];
  const next = new Map();
  for (let i = 0; i < found.length - 1; i++) {
    if (!next.has(found[i])) next.set(found[i], []);
    next.get(found[i]).push(found[i + 1]);
  }
  const starts = [...next.keys()];
  const out = [];
  if (starts.length) {
    let word = pick(next.get(pick(starts)));
    while (out.length < length) {
      out.push(word);
      // The last word of the seed may lead nowhere: start again anywhere
      word = pick(next.get(word) || starts);
    }
  }
  return {out: out.join(''), seedLength: found.length};
}

export class MmStringMarkov extends MmElement {
  static info = {
    title: 'markov',
    author: 'BrianHicks',
    description: 'makes a markov chain based on seed text, useful for gibberish, a kind of cutup method.',
  };
  static inputs = {
    string: {type: 'string', description: 'the string that seeds the chain'},
    len: {type: 'int', description: 'how many words in the chain', default: 20, min: 1},
    punctuation: {
      type: 'boolean',
      description: 'maintain punctuation, which can make interesting sentences',
      default: true,
    },
    generate: {type: 'bang', description: 'make a chain'},
  };
  static outputs = {chain: {type: 'string', description: 'the generated markov chain', retain: true}};
  static css = `mm-string-markov { display: block; padding: 4px; }`;

  setup() {
    const {chain, generate, info} = this.render(`
      <div data-ref="chain"></div>
      <button type="button" data-ref="generate">generate</button>
      <span class="mm-info" data-ref="info"></span>`);
    this.chain = chain;
    this.info = info;
    generate.addEventListener('click', () => this.onGenerate());
  }

  onGenerate() {
    const {string, len, punctuation} = this.values;
    if (!string) return;
    let seed = string.toLowerCase().replace(/[`’]/g, "'").replace(/[“”]/g, '"');
    if (!punctuation) seed = seed.replace(/[./^*,#!$%&;:{}=_~()?"]/g, '');
    // Words are told apart by the space after them
    let {out, seedLength} = markov(`${seed.trim().replace(/\s+/g, ' ')} `, len);
    if (!out) return;
    if (punctuation) {
      out = out.replace(/[.?!]\s\p{Ll}/gu, (match) => match.toUpperCase());
      out = out[0].toUpperCase() + out.slice(1);
    }
    this.chain.textContent = out;
    this.info.textContent = `(input ${seedLength} words; output ${len} words, ${out.length} characters)`;
    this.emit('chain', out);
  }
}
MmStringMarkov.define('mm-string-markov');
