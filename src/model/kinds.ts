// Named boxes: a kind of element that is made of nodes and wires instead of code.
//
// Its definition is a group with a `kind`, the tag. It lies in the same flat lists
// as all else, in no other group, and shows nowhere by itself. A node with that
// tag is one use of it.
import {
  endOf,
  freshId,
  allIds,
  isPlugged,
  localId,
  membersOf,
  type Doc,
  type End,
  type GroupDoc,
  type GroupPort,
  type NodeDoc,
  type Side,
  type WireDoc,
} from './doc.ts';
import {ownTag} from './sources.ts';
import {inOrder, lastWire} from './wires.ts';

export const kindOf = (doc: Doc, tag: string): GroupDoc | undefined =>
  doc.groups.find((group) => group.kind === tag);

/** The definition that an item is part of, if it is. */
export function homeOf(doc: Doc, item: {group?: string}): GroupDoc | undefined {
  const seen = new Set<string>();
  for (let id = item.group; id && !seen.has(id);) {
    seen.add(id);
    const group = doc.groups.find((candidate) => candidate.id === id);
    if (!group || group.kind) return group;
    id = group.group;
  }
}

export interface Inside {
  nodes: NodeDoc[];
  groups: GroupDoc[];
  wires: WireDoc[];
}
/** What a definition consists of, its wires in order; without one, what is in no definition. */
export function insideOf(doc: Doc, kind?: GroupDoc): Inside {
  const homes = new Map<string, GroupDoc | undefined>();
  const home = (item: {id: string; group?: string}) => {
    if (!homes.has(item.id)) homes.set(item.id, homeOf(doc, item));
    return homes.get(item.id);
  };
  const nodes = doc.nodes.filter((node) => home(node) === kind);
  const ids = new Set(nodes.map((node) => node.id));
  const isHere = (end: End) => isPlugged(end) && ids.has(end.node);
  return {
    nodes,
    groups: doc.groups.filter((group) => !group.kind && home(group) === kind),
    wires: inOrder(
      doc.wires.filter(
        ({from, to}) => isHere(from) || isHere(to) || (!kind && !isPlugged(from) && !isPlugged(to))
      )
    ),
  };
}

/** Definitions these tags need, and those need; what another is made of comes first. */
export function kindsFor(doc: Doc, tags: Iterable<string>): GroupDoc[] {
  const found: GroupDoc[] = [];
  const visiting = new Set<string>();
  const visit = (tag: string) => {
    const kind = kindOf(doc, tag);
    if (!kind || found.includes(kind) || visiting.has(tag)) return;
    visiting.add(tag);
    for (const node of insideOf(doc, kind).nodes) visit(node.tag);
    found.push(kind);
  };
  for (const tag of tags) visit(tag);
  return found;
}
/** Whether a box may be put into a definition: not if it is made of that one. */
export const mayHold = (doc: Doc, kind: GroupDoc, tag: string) =>
  !kindsFor(doc, [tag]).some((other) => other.kind === kind.kind);

/** What a box has already, as an element. */
const reserved =
  'id class style title lid slot graph node ends values inputs outputs emit picture canvas saveImage popout'.split(
    ' '
  );

const camel = (label: string) => {
  const name = label
    .normalize('NFKD')
    .replace(/[^\w]+(\w)?/g, (_, letter?: string) => letter?.toUpperCase() ?? '')
    .replace(/^\d+/, '');
  return name && name[0].toLowerCase() + name.slice(1);
};
const nameOf = ({side, port, label}: GroupPort) => {
  const name = camel(label || port) || port;
  return side === 'in' && reserved.includes(name) ? `${name}2` : name;
};
const numbered = (taken: Set<string>, wanted: string) => {
  let name = wanted;
  for (let n = 2; taken.has(name); n++) name = `${wanted}${n}`;
  return name;
};
/**
 * The ports of a kind, by the names they have as attributes and events. Those with the
 * same name are one port outside, wired to several inside.
 */
export const portNames = (ports: GroupPort[]): (GroupPort & {name: string})[] =>
  ports.map((port) => ({...port, name: nameOf(port)}));
/** The ports of a group, each of which gets a name of its own. */
function uniqueNames(ports: GroupPort[]): (GroupPort & {name: string})[] {
  const taken = {in: new Set<string>(), out: new Set<string>()};
  return ports.map((port) => {
    const name = numbered(taken[port.side], nameOf(port));
    taken[port.side].add(name);
    return {...port, name};
  });
}
/** A name for a port that no other of this kind has. */
export const freePortName = (group: GroupDoc, port: GroupPort) =>
  numbered(
    new Set(portNames(group.ports).flatMap(({side, name}) => (side === port.side ? [name] : []))),
    nameOf(port)
  );
/** A port of a kind, called this. */
export function portNamed(name: string, {side, node, port}: GroupPort): GroupPort {
  const plain = {side, node, port};
  return nameOf(plain) === name ? plain : {...plain, label: name};
}

export const freeTag = (doc: Doc, name: string) =>
  ownTag(
    {
      ...doc.sources,
      ...Object.fromEntries(doc.groups.flatMap(({kind}) => (kind ? [[kind, '']] : []))),
    },
    `my-${
      name
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .replace(/^\d+-?/, '') || 'box'
    }`
  );

/** Makes a kind of a group, and puts one of it in its place. Wires to the outside go through named ports. */
export function makeKind(
  doc: Doc,
  id: string,
  size: {w: number; h: number}
): {doc: Doc; tag: string; node: string} | null {
  const group = doc.groups.find((item) => item.id === id);
  if (!group || group.kind) return null;
  const tag = freeTag(doc, group.label || 'box');
  const members = new Set(membersOf(doc, id).nodes);
  const isHere = (end: End) => isPlugged(end) && members.has(end.node);
  const crossing = doc.wires.filter(
    ({from, to}) => isPlugged(from) && isPlugged(to) && isHere(from) !== isHere(to)
  );
  const ports = [...group.ports];
  for (const wire of crossing) {
    const side = isHere(wire.to) ? 'in' : 'out';
    const end = endOf(wire, side);
    if (!isPlugged(end)) continue;
    if (!ports.some((port) => port.side === side && port.node === end.node && port.port === end.port))
      ports.push({side, ...end});
  }
  const named = uniqueNames(ports);
  // The box keeps the id of the group, which CSS may use; its definition goes by the tag
  const node = id;
  const home = freshId(allIds(doc), tag);
  const inside = new Set([...membersOf(doc, id).nodes, ...membersOf(doc, id).groups]);
  const name = (old: string) => (inside.has(old) ? `${tag}/${localId(old)}` : old);
  const moved = <T extends {id: string; group?: string}>(item: T): T =>
    inside.has(item.id)
      ? {
          ...item,
          id: name(item.id),
          group: item.group === id ? home : item.group && name(item.group),
          ...('ports' in item && {
            ports: (item.ports as GroupPort[]).map((port) => ({...port, node: name(port.node)})),
          }),
        }
      : item;
  const renamed = (end: End) => (isPlugged(end) ? {...end, node: name(end.node)} : end);
  const through = (end: End, side: 'in' | 'out'): End => {
    if (!isPlugged(end)) return end;
    const port = named.find((item) => item.side === side && item.node === end.node && item.port === end.port);
    return {node, port: port!.name};
  };
  const places = doc.nodes.filter((item) => members.has(item.id));
  const use: NodeDoc = {
    id: node,
    tag,
    x: Math.min(...places.map((item) => item.x)),
    y: Math.min(...places.map((item) => item.y)),
    w: group.w ?? size.w,
    h: group.h ?? size.h,
    order: group.order,
    attrs: {},
    group: group.group,
    lid: group.lid,
  };
  return {
    tag,
    node,
    doc: {
      ...doc,
      nodes: [...doc.nodes.map(moved), use],
      groups: doc.groups.map((item) =>
        item === group
          ? {
              ...group,
              id: home,
              kind: tag,
              collapsed: false,
              group: undefined,
              w: undefined,
              h: undefined,
              ports: named.map(({name: label, ...port}) => ({
                ...port,
                node: name(port.node),
                ...(label !== port.port && {label}),
              })),
            }
          : moved(item)
      ),
      wires: doc.wires.map((wire) =>
        crossing.includes(wire)
          ? isHere(wire.from)
            ? {...wire, from: through(wire.from, 'out')}
            : {...wire, to: through(wire.to, 'in')}
          : {...wire, from: renamed(wire.from), to: renamed(wire.to)}
      ),
    },
  };
}

const isUseOf = (doc: Doc, kind: string) => {
  const uses = new Set(doc.nodes.filter((node) => node.tag === kind).map((node) => node.id));
  return (id: string) => uses.has(id);
};

/** Gives a group these ports. What a kind has no more, those who use it lose: wires and values. */
export function setPorts(doc: Doc, id: string, ports: GroupPort[]): Doc {
  const group = doc.groups.find((item) => item.id === id);
  if (!group) return doc;
  const groups = doc.groups.map((item) => (item === group ? {...group, ports} : item));
  if (!group.kind) return {...doc, groups};
  const key = ({side, name}: {side: Side; name: string}) => `${side} ${name}`;
  const left = new Set(portNames(ports).map(key));
  const gone = new Set(
    portNames(group.ports)
      .map(key)
      .filter((name) => !left.has(name))
  );
  if (!gone.size) return {...doc, groups};
  const isUse = isUseOf(doc, group.kind);
  const isGone = (end: End, side: Side) =>
    isPlugged(end) && isUse(end.node) && gone.has(key({side, name: end.port}));
  const attributes = new Set(
    [...gone].flatMap((name) => (name.startsWith('in ') ? kebab(name.slice(3)) : []))
  );
  return {
    ...doc,
    groups,
    nodes: doc.nodes.map((node) =>
      isUse(node.id) && Object.keys(node.attrs).some((name) => attributes.has(name))
        ? {
            ...node,
            attrs: Object.fromEntries(Object.entries(node.attrs).filter(([name]) => !attributes.has(name))),
          }
        : node
    ),
    wires: doc.wires.filter((wire) => !isGone(wire.from, 'out') && !isGone(wire.to, 'in')),
  };
}

/** Gives a port of a kind another name. That is its interface: whoever uses it follows. */
export function namePort(doc: Doc, id: string, side: Side, before: string, label: string): Doc {
  const group = doc.groups.find((item) => item.id === id);
  if (!group?.kind) return doc;
  const isIt = (port: GroupPort) => port.side === side && nameOf(port) === before;
  const first = group.ports.find(isIt);
  if (!first) return doc;
  const {label: _, ...plain} = first;
  const others = {...group, ports: group.ports.filter((port) => !isIt(port))};
  const after = freePortName(others, label.trim() ? {...plain, label} : plain);
  if (after === before) return doc;
  const ports = group.ports.map((port) => (isIt(port) ? portNamed(after, port) : port));
  const isUse = isUseOf(doc, group.kind);
  const move = (end: End): End =>
    isPlugged(end) && isUse(end.node) && end.port === before ? {...end, port: after} : end;
  const attribute = (name: string) => (side === 'in' && name === kebab(before) ? kebab(after) : name);
  return {
    ...doc,
    groups: doc.groups.map((item) => (item === group ? {...group, ports} : item)),
    nodes: doc.nodes.map((node) =>
      isUse(node.id)
        ? {
            ...node,
            attrs: Object.fromEntries(
              Object.entries(node.attrs).map(([name, value]) => [attribute(name), value])
            ),
          }
        : node
    ),
    wires: doc.wires.map((wire) =>
      side === 'in' ? {...wire, to: move(wire.to)} : {...wire, from: move(wire.from)}
    ),
  };
}
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());

/** A definition that is not in a document, such as a box of the library, to look at. */
export type Definition = Inside & {kind: GroupDoc};

/** Gives an app its own version of a definition, and makes one node of that kind. */
export function adopt(
  doc: Doc,
  node: string,
  {kind, nodes, groups, wires}: Definition
): {doc: Doc; tag: string} {
  const tag = freeTag(doc, kind.label || 'box');
  const home = freshId(allIds(doc), tag);
  // Where its code was, if it came from elsewhere, says nothing now
  const own = ({attrs: {'data-module': _, ...attrs}, ...one}: NodeDoc): NodeDoc => ({...one, tag, attrs});
  const name = (id: string) => (id === kind.id ? home : `${tag}/${localId(id)}`);
  const end = (value: End) => (isPlugged(value) ? {...value, node: name(value.node)} : value);
  const taken = doc.wires.map((wire) => wire.id);
  const ids = wires.map(({id}) => {
    const fresh = freshId(taken, id.replace(/-\d+$/, ''));
    taken.push(fresh);
    return fresh;
  });
  const item = <T extends {id: string; group?: string}>(value: T): T => ({
    ...value,
    id: name(value.id),
    group: value.group && name(value.group),
  });
  const group = (value: GroupDoc) => ({
    ...item(value),
    ports: value.ports.map((port) => ({...port, node: name(port.node)})),
  });
  return {
    tag,
    doc: {
      ...doc,
      nodes: [...doc.nodes.map((one) => (one.id === node ? own(one) : one)), ...nodes.map(item)],
      groups: [...doc.groups, {...group(kind), kind: tag}, ...groups.map(group)],
      wires: [
        ...doc.wires,
        ...wires.map((wire, i) => ({
          ...wire,
          id: ids[i],
          from: end(wire.from),
          to: end(wire.to),
          order: lastWire(doc) + i,
        })),
      ],
    },
  };
}
