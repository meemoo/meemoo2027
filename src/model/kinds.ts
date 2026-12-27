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
  isSameGroupPort,
  membersOf,
  type Doc,
  type End,
  type GroupDoc,
  type GroupPort,
  type NodeDoc,
  type WireDoc,
} from './doc.ts';
import {ownTag} from './sources.ts';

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
/** What a definition consists of; without one, what is in no definition. */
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
    wires: doc.wires.filter(
      ({from, to}) => isHere(from) || isHere(to) || (!kind && !isPlugged(from) && !isPlugged(to))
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
const reserved = 'id class style title lid slot graph node ends fill listen values inputs outputs emit'.split(
  ' '
);

const camel = (label: string) => {
  const name = label
    .normalize('NFKD')
    .replace(/[^\w]+(\w)?/g, (_, letter?: string) => letter?.toUpperCase() ?? '')
    .replace(/^\d+/, '');
  return name && name[0].toLowerCase() + name.slice(1);
};
/** The names of ports to the outside, each only once: they become attributes and events. */
export function portNames(ports: GroupPort[]): (GroupPort & {name: string})[] {
  const taken = {in: new Set(reserved), out: new Set<string>()};
  return ports.map((port) => {
    const wanted = camel(port.label || port.port) || port.port;
    let name = wanted;
    for (let n = 2; taken[port.side].has(name); n++) name = `${wanted}${n}`;
    taken[port.side].add(name);
    return {...port, name};
  });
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
  const named = portNames(ports);
  // The box keeps the id of the group, which CSS may use; its definition goes by the tag
  const node = id;
  const home = freshId(allIds(doc), tag);
  const moved = <T extends {group?: string}>(item: T): T =>
    item.group === id ? {...item, group: home} : item;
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
              ports: named.map(({name, ...port}) => ({...port, ...(name !== port.port && {label: name})})),
            }
          : moved(item)
      ),
      wires: doc.wires.map((wire) =>
        crossing.includes(wire)
          ? isHere(wire.from)
            ? {...wire, from: through(wire.from, 'out')}
            : {...wire, to: through(wire.to, 'in')}
          : wire
      ),
    },
  };
}

/** Gives a port on a group another name. For a kind that is its interface: whoever uses it follows. */
export function namePort(doc: Doc, id: string, port: GroupPort, label: string): Doc {
  const group = doc.groups.find((item) => item.id === id);
  const at = group?.ports.findIndex((item) => isSameGroupPort(item, port)) ?? -1;
  if (!group || at < 0) return doc;
  const {label: _, ...plain} = group.ports[at];
  const name = label.trim();
  const ports = group.ports.with(at, name && name !== port.port ? {...plain, label: name} : plain);
  const groups = doc.groups.map((item) => (item === group ? {...group, ports} : item));
  if (!group.kind) return {...doc, groups};
  const [before, after] = [portNames(group.ports), portNames(ports)];
  const renamed = (side: 'in' | 'out', old: string) => {
    const index = before.findIndex((item) => item.side === side && item.name === old);
    return index < 0 ? old : after[index].name;
  };
  const uses = new Set(doc.nodes.filter((node) => node.tag === group.kind).map((node) => node.id));
  const move = (end: End, side: 'in' | 'out'): End =>
    isPlugged(end) && uses.has(end.node) ? {...end, port: renamed(side, end.port)} : end;
  const attributes = new Map(before.map((item, i) => [kebab(item.name), kebab(after[i].name)]));
  return {
    ...doc,
    groups,
    nodes: doc.nodes.map((node) =>
      uses.has(node.id)
        ? {
            ...node,
            attrs: Object.fromEntries(
              Object.entries(node.attrs).map(([key, value]) => [attributes.get(key) ?? key, value])
            ),
          }
        : node
    ),
    wires: doc.wires.map((wire) => ({...wire, from: move(wire.from, 'out'), to: move(wire.to, 'in')})),
  };
}
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
