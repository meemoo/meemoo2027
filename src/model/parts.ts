// Parts of documents: what copying takes, and adding one document to another.
import {
  allIds,
  freshId,
  isPlugged,
  localId,
  membersOf,
  scopeOf,
  wireId,
  type Doc,
  type End,
  type GroupDoc,
} from './doc.ts';
import {insideScope, tidyGroups} from './edits.ts';
import {lastOrder} from './order.ts';
import {renameIn} from './style.ts';
import {freeTag, homeOf, insideOf, kindOf, kindsFor} from './kinds.ts';
import {same} from './patch.ts';
import {neededSources, ownTag, retag} from './sources.ts';
import {inOrder, putWire} from './wires.ts';

/** The part of a document that copying takes: chosen nodes, groups, wires between them. */
export function pick(doc: Doc, ids: Iterable<string>): Doc {
  const chosen = new Set(ids);
  for (const id of [...chosen]) {
    const members = membersOf(doc, id);
    for (const member of [...members.nodes, ...members.groups]) chosen.add(member);
  }
  // The definitions of what is chosen come along
  const tags = doc.nodes.filter((node) => chosen.has(node.id)).map((node) => node.tag);
  for (const kind of kindsFor(doc, tags)) {
    chosen.add(kind.id);
    const members = membersOf(doc, kind.id);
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

/**
 * Definitions with the same tag: an equal one is not needed twice, and another
 * gets a tag of its own.
 */
function freeKinds(doc: Doc, part: Doc): Doc {
  for (const kind of part.groups.filter((group) => group.kind)) {
    const here = kindOf(doc, kind.kind!);
    if (!here && !Object.hasOwn(doc.sources, kind.kind!)) continue;
    if (here && same(shapeOf(doc, here), shapeOf(part, kind))) {
      const gone = membersOf(part, kind.id);
      const ids = new Set([kind.id, ...gone.nodes, ...gone.groups]);
      const {wires} = insideOf(part, kind);
      part = {
        ...part,
        nodes: part.nodes.filter((node) => !ids.has(node.id)),
        groups: part.groups.filter((group) => !ids.has(group.id)),
        wires: part.wires.filter((wire) => !wires.includes(wire)),
      };
      continue;
    }
    const tag = freeTag({...doc, groups: [...doc.groups, ...part.groups]}, kind.label || 'box');
    const before = `${kind.kind}/`;
    const name = (id: string) => (id.startsWith(before) ? `${tag}/${localId(id)}` : id);
    const end = (value: End) => (isPlugged(value) ? {...value, node: name(value.node)} : value);
    const inner = <T extends {id: string; group?: string}>(item: T): T => ({
      ...item,
      id: name(item.id),
      group: item.group && name(item.group),
    });
    part = {
      ...part,
      nodes: part.nodes.map((node) => inner(node.tag === kind.kind ? {...node, tag} : node)),
      groups: part.groups.map((group) => ({
        ...inner(group === kind ? {...group, kind: tag} : group),
        ports: group.ports.map((port) => ({...port, node: name(port.node)})),
      })),
      wires: part.wires.map((wire) => ({...wire, from: end(wire.from), to: end(wire.to)})),
    };
  }
  return part;
}
/** A definition without what differs from one document to the next. */
const shapeOf = (doc: Doc, kind: GroupDoc) => {
  const {nodes, groups, wires} = insideOf(doc, kind);
  const name = (id: string) => (id === kind.id ? '' : localId(id));
  const end = (value: End) => (isPlugged(value) ? {...value, node: name(value.node)} : value);
  const plain = <T extends {id: string; order: number; group?: string}>({order: _, ...item}: T) => ({
    ...item,
    id: name(item.id),
    group: item.group && name(item.group),
  });
  const portsOf = (group: GroupDoc) => group.ports.map((port) => ({...port, node: name(port.node)}));
  return {
    nodes: nodes.map(plain),
    groups: groups.map((group) => ({
      ...plain(group),
      ports: portsOf(group),
      style: group.style ?? '',
    })),
    wires: wires.map(({from, to}) => ({from: end(from), to: end(to)})),
    ports: portsOf(kind),
    style: kind.style ?? '',
  };
};

/** Adds another document's content, into a group or not, with new ids where they clash. */
export function merge(doc: Doc, part: Doc, dx = 0, dy = 0, into?: string): {doc: Doc; ids: string[]} {
  part = freeKinds(doc, freeTags(doc, part));
  const names = new Map<string, string>();
  const taken = new Set(allIds(doc));
  // What goes into a definition is named by that; definitions keep the names in them
  const scope = insideScope(doc, into);
  for (const {id} of [...part.nodes, ...part.groups]) {
    if (scopeOf(id)) {
      names.set(id, id);
      continue;
    }
    const isKind = part.groups.some((group) => group.id === id && group.kind);
    const name = freshId(taken, (isKind ? '' : scope) + id.replace(/-\d+$/, ''));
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
        // Inside a definition everything stays in its place
        ...(!homeOf(part, node)?.kind && {x: node.x + dx, y: node.y + dy}),
        order: node.order + shift,
      })),
    ],
    groups: [
      ...doc.groups,
      ...part.groups.map((item) => ({
        ...item,
        id: rename(item.id),
        group: item.kind ? undefined : group(item.group),
        order: item.order + shift,
        ports: item.ports.map((port) => ({...port, node: rename(port.node)})),
        ...(item.style &&
          !item.kind &&
          !scopeOf(item.id) && {style: renameIn(item.style, (id) => localId(rename(id)))}),
      })),
    ],
  };
  for (const wire of inOrder(part.wires)) {
    next = putWire(next, {
      ...wire,
      id: wireId(next),
      from: end(wire.from),
      to: end(wire.to),
    });
  }
  return {
    doc: next,
    ids: [...part.nodes, ...part.groups]
      .filter((item) => !item.group && !('kind' in item && item.kind))
      .map((item) => rename(item.id)),
  };
}
