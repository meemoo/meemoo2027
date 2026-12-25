import {MmElement} from '../mm-element.js';
import {createCanvas, drawCover, sizeOf} from '../lib/image.js';

// Dark to light; a line height that suits the shape of each set
const characterSets = [
  {name: 'ascii', characters: '#MBX$PxOo=*!~-^,._ ', lineHeight: '70%'},
  {name: 'ansi', characters: '█ ', lineHeight: '90%'},
  {name: 'katakana', characters: 'テチタヌオネモキツシウミリンソトレニノ\u3000', lineHeight: '100%'},
];

const span = (character, color) => {
  const element = document.createElement('span');
  element.textContent = character;
  element.style.color = color;
  return element;
};

export class MmImageAscii extends MmElement {
  static info = {title: 'ascii', author: 'forresto', description: 'ascii text or emoji art'};
  static inputs = {
    image: {type: 'image', description: 'image to turn into characters'},
    characters: {
      type: 'string',
      description: 'the characters that will be used in the conversion, dark to light',
      default: characterSets[0].characters,
    },
    color: {type: 'boolean', description: 'each character will keep its color', default: false},
    width: {type: 'int', description: 'text width', default: 20, min: 1, max: 500},
    height: {type: 'int', description: 'text height', default: 20, min: 1, max: 500},
    send: {type: 'bang', description: 'send the text'},
  };
  static outputs = {text: {type: 'string', retain: true}};
  static css = `
    mm-image-ascii { display: block; }
    mm-image-ascii pre { margin: 0; overflow: auto; font: 12px/70% monospace; }
  `;

  setup() {
    const {output, buttons} = this.render('<pre data-ref="output"></pre><div data-ref="buttons"></div>');
    this.output = output;
    for (const set of characterSets) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = set.name;
      button.title = set.characters;
      button.addEventListener('click', () => {
        this.persist('characters', set.characters);
        this.requestUpdate();
      });
      buttons.append(button);
    }
    this.scratch = createCanvas();
  }

  onSend() {
    if (this.text !== undefined) this.emit('text', this.text);
  }

  update() {
    const {image, characters, color} = this.values;
    const set = characterSets.find((each) => each.characters === characters);
    this.output.style.lineHeight = set?.lineHeight ?? '';
    const size = sizeOf(image);
    if (!size.width || !size.height) return;

    const width = Math.min(500, Math.max(1, this.values.width));
    const height = Math.min(500, Math.max(1, this.values.height));
    this.scratch.width = width;
    this.scratch.height = height;
    const context = this.scratch.getContext('2d', {willReadFrequently: true});
    drawCover(context, image, width, height);
    const {data} = context.getImageData(0, 0, width, height);

    this.write(data, width, color);
    this.emit('text', this.text);
  }

  // One character per pixel, as plain text or, with colors, as HTML
  write(data, width, color) {
    const {characters} = this.values;
    // Whole characters, also the ones outside the BMP
    const glyphs = characters ? Array.from(characters) : [' '];
    const content = [];
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const lum = Math.floor(r * 0.299 + g * 0.587 + b * 0.114);
      const glyph = glyphs[Math.floor((lum / 256) * glyphs.length)];
      content.push(color ? span(glyph, `rgb(${r},${g},${b})`) : glyph);
      if ((i / 4 + 1) % width === 0) content.push('\n');
    }

    if (color) {
      this.output.replaceChildren(...content);
      // innerHTML escapes the characters
      this.text = `<pre>${this.output.innerHTML}</pre>`;
    } else {
      this.text = content.join('');
      this.output.textContent = this.text;
    }
  }
}
MmImageAscii.define('mm-image-ascii');
