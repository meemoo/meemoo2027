// Parts of documents: what copying takes, and adding one document to another.
import {allIds, freshId, isPlugged, membersOf, wireId, type Doc, type End} from './doc.ts';
import {putWire, tidyGroups} from './edits.ts';
import {lastOrder} from './order.ts';
import {renameIn} from './style.ts';
import {neededSources, ownTag, retag} from './sources.ts';

/** The part of a document that copying takes: chosen nodes, groups, wires between them. */
export function pick(doc: Doc, ids: Iterable<string>): Doc {
  const chosen = new Set(ids);
  for (const id of [...chosen]) {
    const members = membersOf(doc, id);
    for (const member of [...members.nodes, ...members.groups]) chosen.add(member);
  }
  const inside = (end: End) => (isPlugged(end) ? chosen.has(end.node) : false);
  const keep = <T extends {id: string; group?: string}>(items: T[]) =>
    items
      .filter((item) => chosen.has(item.id))
      .map((item) => (item.group && !chosen.has(item.group) ? {...item, group: undefined} : item));
  const nodes = keep(doc.nodes);
  const code = neededSources(
    doc.sources,
    nodes.map((node) => node.tag)
  );
  return tidyGroups({
    ...doc,
    sources: Object.fromEntries(code.map((tag) => [tag, doc.sources[tag]])),
    nodes,
    groups: keep(doc.groups),
    wires: doc.wires.filter(
      (wire) =>
        (inside(wire.from) || !isPlugged(wire.from)) &&
        (inside(wire.to) || !isPlugged(wire.to)) &&
        (inside(wire.from) || inside(wire.to))
    ),
  });
}

/** Renames own nodes that this document has another version of. */
function freeTags(doc: Doc, part: Doc): Doc {
  let {nodes} = part;
  let sources = {...part.sources};
  for (const tag of Object.keys(part.sources)) {
    if (!Object.hasOwn(doc.sources, tag) || doc.sources[tag] === part.sources[tag]) continue;
    const free = ownTag({...doc.sources, ...sources}, tag);
    sources = Object.fromEntries(
      Object.entries(sources).map(([name, source]) => [
        name === tag ? free : name,
        retag(source, tag, free).replaceAll(`./${tag}.js`, `./${free}.js`),
      ])
    );
    nodes = nodes.map((node) => (node.tag === tag ? {...node, tag: free} : node));
  }
  return {...part, nodes, sources};
}

/** Adds another document's content, into a group or not, with new ids where they clash. */
export function merge(doc: Doc, part: Doc, dx = 0, dy = 0, into?: string): {doc: Doc; ids: string[]} {
  part = freeTags(doc, part);
  const names = new Map<string, string>();
  const taken = new Set(allIds(doc));
  for (const {id} of [...part.nodes, ...part.groups]) {
    const name = freshId(taken, id.replace(/-\d+$/, ''));
    taken.add(name);
    names.set(id, name);
  }
  // In the list, after everything that is there
  const shift = lastOrder(doc) - Math.min(0, ...[...part.nodes, ...part.groups].map((item) => item.order));
  const rename = (id: string) => names.get(id) ?? id;
  const group = (id?: string) => (id ? rename(id) : into);
  const end = (value: End): End =>
    isPlugged(value) ? {...value, node: rename(value.node)} : {x: value.x + dx, y: value.y + dy};
  let next: Doc = {
    ...doc,
    sources: {...doc.sources, ...part.sources},
    nodes: [
      ...doc.nodes,
      ...part.nodes.map((node) => ({
        ...node,
        id: rename(node.id),
        group: group(node.group),
        x: node.x + dx,
        y: node.y + dy,
        order: node.order + shift,
      })),
    ],
    groups: [
      ...doc.groups,
      ...part.groups.map((item) => ({
        ...item,
        id: rename(item.id),
        group: group(item.group),
        order: item.order + shift,
        ports: item.ports.map((port) => ({...port, node: rename(port.node)})),
        ...(item.style && {style: renameIn(item.style, rename)}),
      })),
    ],
  };
  for (const wire of part.wires) {
    next = putWire(next, {
      ...wire,
      id: wireId(next),
      from: end(wire.from),
      to: end(wire.to),
    });
  }
  return {
    doc: next,
    ids: [...part.nodes, ...part.groups].filter((item) => !item.group).map((item) => rename(item.id)),
  };
}
