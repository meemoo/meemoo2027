// Nodes written in an app: `doc.sources` holds their modules, by tag. The file
// of "my-circle" is elements/nodes/my-circle.js, beside the built-in ones, so
// its imports look the same: './mm-image-circle.js', '../lib/image.js'.
import {readUnit} from './unit.ts';

export type Sources = Record<string, string>;

export const fileOf = (tag: string) => `elements/nodes/${tag}.js`;
export const tagOf = (path: string) => path.match(/^elements\/nodes\/([\w-]+)\.js$/)?.[1];

/** These tags' own modules, and those they import, as tags. Dependencies come first. */
export function neededSources(sources: Sources, tags: Iterable<string>): string[] {
  const found = new Set<string>();
  const visiting = new Set<string>();
  const visit = (tag: string | undefined) => {
    if (!tag || !Object.hasOwn(sources, tag) || found.has(tag) || visiting.has(tag)) return;
    visiting.add(tag);
    for (const {from} of readUnit(fileOf(tag), sources[tag]).imports) visit(tagOf(from));
    found.add(tag);
  };
  for (const tag of tags) visit(tag);
  return [...found];
}

const word = (tag: string) => new RegExp(`(?<![\\w-])${tag}(?![\\w-])`, 'g');

/** Gives a module another tag: in define(), in its CSS, anywhere but in its imports. */
export const retag = (source: string, from: string, to: string) =>
  source
    .split('\n')
    .map((line) => (/^import\b/.test(line) ? line : line.replace(word(from), to)))
    .join('\n');

/** A free tag for someone's own version: "mm-image-circle" becomes "my-circle". */
export function ownTag(sources: Sources, tag: string): string {
  const base = `my-${tag.replace(/^mm-(?:[a-z]+-(?=.))?|^my-/, '').replace(/-\d+$/, '')}`;
  let name = base;
  for (let n = 2; Object.hasOwn(sources, name); n++) name = `${base}-${n}`;
  return name;
}

export const template = (tag: string) => {
  const name = tag.replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase());
  return `import {MmImageElement} from '../lib/image.js';

// Your own node. Declare its ports, and draw in update(): it runs whenever an
// input changed. Press Ctrl+Enter (⌘ Enter) to try a change.
export class ${name} extends MmImageElement {
  static info = {title: '${tag.replace(/^my-/, '')}', description: 'a node of my own'};
  static inputs = {
    size: {type: 'int', min: 1, max: 400, default: 200},
    petals: {type: 'int', min: 1, max: 24, default: 7},
    color: {type: 'color', default: '#E797D7'},
  };

  update() {
    const {size, petals, color} = this.values;
    const {context, canvas} = this;
    this.resizeCanvas(size, size);
    context.clearRect(0, 0, size, size);
    context.fillStyle = color;
    context.beginPath();
    for (let angle = 0; angle < Math.PI * 2; angle += 0.01) {
      const r = (size / 2) * Math.abs(Math.cos((angle * petals) / 2));
      context.lineTo(size / 2 + r * Math.cos(angle), size / 2 + r * Math.sin(angle));
    }
    context.fill();
    this.emit('image', canvas);
  }
}
${name}.define('${tag}');
`;
};
