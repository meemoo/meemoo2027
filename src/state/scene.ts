// What there is to see: the document, and what is inside the box of the library
// that someone is looking into. The document never holds that: an app uses such
// a box by its tag, as any other node.
import {computed, signal} from '@preact/signals';
import type {Doc} from '../model/doc.ts';
import {fromHtml} from '../model/html.ts';
import {homeOf, kindOf, type Definition} from '../model/kinds.ts';
import {besideBox} from '../runtime/elsewhere.ts';
import {doc} from './document.ts';

/**
 * Where someone is: in a group, or null for the app. Inside a box of a kind, `via` is which
 * one: the node, and those it is in, from the app inwards.
 */
export interface Place {
  group: string | null;
  via: string[];
}
export const entered = signal<Place>({group: null, via: []});

interface BoxSource {
  title: string;
  ins: Record<string, string>;
  outs: Record<string, string>;
  css: string;
  html: string;
}
const read = new Map<string, Definition>();
/** The definition of a box that is a module, such as mm-camera, once that has loaded. */
export function builtInBox(tag: string): Definition | undefined {
  const known = read.get(tag);
  if (known) return known;
  const source = (customElements.get(tag) as {source?: BoxSource} | undefined)?.source;
  if (!source) return;
  const {title, ins, outs, css, html} = source;
  const inside = fromHtml(`<mm-graph layout="lid">${html}</mm-graph>`);
  const name = (id: string) => `${tag}/${id}`;
  const end = <T extends object>(value: T): T =>
    'node' in value ? {...value, node: name(value.node as string)} : value;
  const place = <T extends {id: string; group?: string}>(item: T): T => ({
    ...item,
    id: name(item.id),
    group: item.group ? name(item.group) : tag,
  });
  const ports = (['in', 'out'] as const).flatMap((side) =>
    Object.entries(side === 'in' ? ins : outs).flatMap(([label, paths]) =>
      paths.split(' ').map((path) => {
        const at = path.lastIndexOf('.');
        const port = path.slice(at + 1);
        return {side, node: name(path.slice(0, at)), port, ...(label !== port && {label})};
      })
    )
  );
  const definition: Definition = {
    kind: {id: tag, kind: tag, label: title, collapsed: false, lid: false, order: 0, ports, style: css},
    nodes: inside.nodes.map(place).map((node) => {
      const module = besideBox(tag, node.tag);
      return module ? {...node, attrs: {'data-module': module, ...node.attrs}} : node;
    }),
    groups: inside.groups.map((group) => ({...place(group), ports: group.ports.map(end)})),
    wires: inside.wires.map((wire) => ({
      ...wire,
      id: name(wire.id),
      from: end(wire.from),
      to: end(wire.to),
    })),
  };
  read.set(tag, definition);
  return definition;
}

export const scene = computed((): Doc => {
  let all = doc.value;
  for (const id of entered.value.via) {
    const tag = all.nodes.find((node) => node.id === id)?.tag;
    const box = tag && !kindOf(all, tag) && builtInBox(tag);
    if (box)
      all = {
        ...all,
        nodes: [...all.nodes, ...box.nodes],
        groups: [...all.groups, box.kind, ...box.groups],
        wires: [...all.wires, ...box.wires],
      };
  }
  return all;
});
export const nodeById = computed(() => new Map(scene.value.nodes.map((node) => [node.id, node])));
export const groupById = computed(() => new Map(scene.value.groups.map((group) => [group.id, group])));

/** The definition of a tag: one of the app, or of the library. */
export const kindHere = (tag: string) => kindOf(scene.value, tag) ?? builtInBox(tag)?.kind;

/** The box of the library someone is in: to look at, not to change. */
export const lookingInto = computed(() => {
  const group = groupById.value.get(entered.value.group ?? '');
  const home = group && (group.kind ? group : homeOf(scene.value, group));
  return home && !doc.value.groups.includes(home) ? home : null;
});
