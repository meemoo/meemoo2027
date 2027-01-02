// What was an element of its own once and is a box of the library now. Apps that
// have the old one get the new one when they open.
import {singer} from './chimera.ts';
import {allIds, isPlugged, nextColor, scopeOf, uniqueId, wireId, type Doc, type End} from './doc.ts';
import {lastWire} from './wires.ts';

type Attributes = Record<string, string>;
interface Element {
  tag: string;
  attrs: Attributes;
}
const renewed: Record<string, (attrs: Attributes) => Element> = {
  // Its size is a choice in the menu now. A wire to its width or height still sets that, from
  // the first value that comes after the menu's own
  'mm-image-cam': ({width = '500', height = '500', ...attrs}) => ({
    tag: 'mm-camera',
    attrs: {resolution: `${width}x${height}`, ...attrs},
  }),
  'mm-variable-animation': (attrs) => ({tag: 'mm-animation', attrs}),
  'mm-audio-head': (attrs) => ({tag: 'chimera-singer', attrs: {'data-module': singer, ...attrs}}),
};
/** Made files by itself, which another box does now. */
export const madeFiles = (tag: string) => tag === 'mm-variable-animation';
export const renew = (tag: string, attrs: Attributes): Element => renewed[tag]?.(attrs) ?? {tag, attrs};

const moved: Record<string, string> = {sendGif: 'encodeGif', gif: 'gif'};

/** Gives each of these animations a box beside it that makes the files, wired as it was. */
export function withExports(doc: Doc, animations: string[]): Doc {
  for (const animation of animations) {
    const node = doc.nodes.find(({id}) => id === animation);
    if (!node) continue;
    const id = uniqueId(allIds(doc), scopeOf(node.id) + 'export');
    const isMoved = (end: {node: string; port: string}) => end.node === node.id && end.port in moved;
    const move = <T extends {node: string; port: string}>(end: T): T =>
      isMoved(end) ? {...end, node: id, port: moved[end.port]} : end;
    const plug = (end: End): End => (isPlugged(end) ? move(end) : end);
    const [x, w, h] = [node.x + node.w + 80, 240, 160];
    const wires = doc.wires.map((wire) => ({...wire, from: plug(wire.from), to: plug(wire.to)}));
    doc = {
      ...doc,
      // Right after it in the list, if that has an order
      nodes: [
        ...doc.nodes,
        {...node, id, tag: 'mm-animation-export', attrs: {}, x, w, h, order: node.order && node.order + 0.5},
      ],
      groups: doc.groups.map((group) => ({...group, ports: group.ports.map(move)})),
      wires: [
        ...wires,
        {
          id: wireId(doc),
          from: {node: node.id, port: 'animation'},
          to: {node: id, port: 'animation'},
          color: nextColor(doc),
          order: lastWire(doc),
        },
      ],
    };
  }
  return doc;
}
