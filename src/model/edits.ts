// Changes to a document: each function takes one and returns the next. What
// doesn't change stays the same object, which makes comparing cheap.
import {
  groupId,
  isPlugged,
  membersOf,
  nodeId,
  startsOnLid,
  samePort,
  type Doc,
  type End,
  type GroupDoc,
  type NodeDoc,
  type WireDoc,
} from './doc.ts';
import {arrange, isGroup, itemById, lastOrder, listOf} from './order.ts';
import {ownTag, retag} from './sources.ts';
import {renameIn} from './style.ts';

export const updateNode = (doc: Doc, id: string, change: Partial<NodeDoc>): Doc => ({
  ...doc,
  nodes: doc.nodes.map((node) => (node.id === id ? {...node, ...change} : node)),
});

export function setAttr(doc: Doc, id: string, name: string, value: string | null): Doc {
  const node = doc.nodes.find((item) => item.id === id);
  if (!node || (node.attrs[name] ?? null) === value) return doc;
  const attrs = {...node.attrs};
  if (value === null) delete attrs[name];
  else attrs[name] = value;
  return updateNode(doc, id, {attrs});
}

export function addNode(doc: Doc, tag: string, change: Partial<NodeDoc> = {}): {doc: Doc; id: string} {
  const id = nodeId(doc, tag);
  const node: NodeDoc = {
    id,
    tag,
    x: 100,
    y: 100,
    w: 200,
    h: 210,
    order: lastOrder(doc),
    attrs: {},
    lid: startsOnLid(tag),
    ...change,
  };
  return {doc: {...doc, nodes: [...doc.nodes, node]}, id};
}

/** Adds a wire, or moves an existing one. Equal wires are never doubled. */
export function putWire(doc: Doc, wire: WireDoc): Doc {
  const others = doc.wires.filter((item) => item.id !== wire.id);
  const {from, to} = wire;
  if (
    isPlugged(from) &&
    isPlugged(to) &&
    others.some((item) => samePort(item.from, from) && samePort(item.to, to))
  ) {
    return doc.wires.length === others.length ? doc : {...doc, wires: others};
  }
  const at = doc.wires.findIndex((item) => item.id === wire.id);
  return {
    ...doc,
    wires: at < 0 ? [...doc.wires, wire] : doc.wires.with(at, wire),
  };
}

/** Removes nodes, groups with all they hold, and wires; loses no wire ends. */
export function remove(doc: Doc, ids: Iterable<string>): Doc {
  const gone = new Set(ids);
  for (const id of [...gone]) {
    if (!doc.groups.some((group) => group.id === id)) continue;
    const members = membersOf(doc, id);
    for (const member of [...members.nodes, ...members.groups]) gone.add(member);
  }
  const touches = (end: End) => isPlugged(end) && gone.has(end.node);
  return tidyGroups({
    ...doc,
    nodes: doc.nodes.filter((node) => !gone.has(node.id)),
    groups: doc.groups
      .filter((group) => !gone.has(group.id))
      .map((group) =>
        group.ports.some((port) => gone.has(port.node))
          ? {
              ...group,
              ports: group.ports.filter((port) => !gone.has(port.node)),
            }
          : group
      ),
    wires: doc.wires.filter((wire) => !gone.has(wire.id) && !touches(wire.from) && !touches(wire.to)),
  });
}

/** A group without nodes has no place on the canvas: drop it. The definition of a kind has none anyway. */
export function tidyGroups(doc: Doc): Doc {
  const groups = doc.groups.filter((group) => group.kind || membersOf(doc, group.id).nodes.length);
  return groups.length === doc.groups.length ? doc : {...doc, groups};
}

export function makeGroup(doc: Doc, ids: string[], label = 'group'): {doc: Doc; id: string} {
  const chosen = new Set(ids);
  // Members of a chosen group come along inside it
  for (const id of ids) {
    const members = membersOf(doc, id);
    for (const member of [...members.nodes, ...members.groups]) chosen.delete(member);
  }
  const items = [...doc.nodes, ...doc.groups].filter((item) => chosen.has(item.id));
  const parents = new Set(items.map((item) => item.group));
  const group = parents.size === 1 ? [...parents][0] : undefined;
  const id = groupId(doc);
  const order = Math.min(...items.map((item) => item.order));
  const move = <T extends {id: string; group?: string}>(item: T): T =>
    chosen.has(item.id) ? {...item, group: id} : item;
  return {
    id,
    doc: tidyGroups({
      ...doc,
      nodes: doc.nodes.map(move),
      groups: [...doc.groups.map(move), {id, label, collapsed: false, group, order, ports: [], lid: true}],
    }),
  };
}

export function ungroup(doc: Doc, id: string): Doc {
  const box = itemById(doc, id);
  if (!box || !isGroup(box)) return doc;
  const parent = box.group;
  // In the list, what was inside takes the place of the group
  const list = listOf(doc, parent).flatMap((item) => (item === box ? listOf(doc, id) : [item]));
  const lift = <T extends {group?: string}>(item: T): T =>
    item.group === id ? {...item, group: parent} : item;
  return arrange(
    {
      ...doc,
      nodes: doc.nodes.map(lift),
      groups: doc.groups.filter((group) => group.id !== id).map(lift),
    },
    list.map((item) => item.id)
  );
}

/** Turns one node into its own kind, with this source. */
export function fork(doc: Doc, id: string, source: string): {doc: Doc; tag: string} {
  const node = doc.nodes.find((item) => item.id === id)!;
  const tag = ownTag(doc.sources, node.tag);
  return {
    tag,
    doc: {
      ...doc,
      sources: {...doc.sources, [tag]: retag(source, node.tag, tag)},
      nodes: doc.nodes.map((item) => (item.id === id ? {...item, tag} : item)),
    },
  };
}

/** Gives a node another id, everywhere it is mentioned. */
export function renameNode(doc: Doc, from: string, to: string): Doc {
  if (from === to || !doc.nodes.some((node) => node.id === from)) return doc;
  const rename = <T extends object>(ref: T): T =>
    'node' in ref && ref.node === from ? {...ref, node: to} : ref;
  return {
    ...doc,
    nodes: doc.nodes.map((node) => (node.id === from ? {...node, id: to} : node)),
    wires: doc.wires.map((wire) => ({
      ...wire,
      from: rename(wire.from),
      to: rename(wire.to),
    })),
    groups: doc.groups.map((group) => ({
      ...group,
      ports: group.ports.map(rename),
      ...(group.style && {style: renameIn(group.style, (id) => (id === from ? to : id))}),
    })),
    info: {...doc.info, style: renameIn(doc.info.style, (id) => (id === from ? to : id))},
  };
}

export const updateGroup = (doc: Doc, id: string, change: Partial<GroupDoc>): Doc => ({
  ...doc,
  groups: doc.groups.map((group) => (group.id === id ? {...group, ...change} : group)),
});

export function moveBy(doc: Doc, ids: Set<string>, dx: number, dy: number): Doc {
  if (!dx && !dy) return doc;
  return {
    ...doc,
    nodes: doc.nodes.map((node) => (ids.has(node.id) ? {...node, x: node.x + dx, y: node.y + dy} : node)),
  };
}
