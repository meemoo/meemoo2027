// The order of nodes and groups in the list. It is separate from their places
// on the canvas: rearranging one leaves the other alone.
import {isPlugged, membersOf, type Doc, type GroupDoc, type NodeDoc, type Spot} from './doc.ts';

export type Item = NodeDoc | GroupDoc;
export const isGroup = (item: Item): item is GroupDoc => 'collapsed' in item;

export const itemById = (doc: Doc, id: string): Item | undefined =>
  doc.nodes.find((node) => node.id === id) ?? doc.groups.find((group) => group.id === id);

function cornerOf(doc: Doc, item: Item): Spot {
  if (!isGroup(item)) return item;
  const inside = new Set(membersOf(doc, item.id).nodes);
  const nodes = doc.nodes.filter((node) => inside.has(node.id));
  return {x: Math.min(...nodes.map((node) => node.x)), y: Math.min(...nodes.map((node) => node.y))};
}

/**
 * What is directly in a group, or in none, in list order. Things nobody has put
 * in an order (an app of 2012) share a number: they follow their places on the canvas.
 */
export function listOf(doc: Doc, group: string | undefined): Item[] {
  const items = [...doc.nodes, ...doc.groups].filter(
    (item) => item.group === group && !(isGroup(item) && item.kind)
  );
  const corners = new Map(items.map((item) => [item, cornerOf(doc, item)]));
  return items.sort((a, b) => {
    const [p, q] = [corners.get(a)!, corners.get(b)!];
    return a.order - b.order || p.x - q.x || p.y - q.y || (a.id < b.id ? -1 : 1);
  });
}

/** An order after everything there is. */
export const lastOrder = (doc: Doc) =>
  Math.max(-1, ...[...doc.nodes, ...doc.groups].map((item) => item.order)) + 1;

function setOrders(doc: Doc, orders: Map<string, number>): Doc {
  const set = <T extends Item>(item: T): T => {
    const order = orders.get(item.id) ?? item.order;
    return order === item.order ? item : {...item, order};
  };
  return {...doc, nodes: doc.nodes.map(set), groups: doc.groups.map(set)};
}

/** Puts these, all from the same group, in this order. */
export const arrange = (doc: Doc, ids: string[]): Doc => setOrders(doc, new Map(ids.map((id, i) => [id, i])));

/** Moves one item to an index among its neighbors. Only that item changes, if there is a number to give it. */
export function placeAt(doc: Doc, id: string, index: number): Doc {
  const item = itemById(doc, id);
  if (!item) return doc;
  const list = listOf(doc, item.group);
  const others = list.filter((other) => other.id !== id);
  const at = Math.max(0, Math.min(others.length, index));
  if (list[at] === item) return doc;
  const [before, after] = [others[at - 1]?.order, others[at]?.order];
  const order =
    before === undefined ? after - 1 : after === undefined ? before + 1 : before + (after - before) / 2;
  if ((before === undefined || before < order) && (after === undefined || order < after))
    return setOrders(doc, new Map([[id, order]]));
  return arrange(doc, others.map((other) => other.id).toSpliced(at, 0, id));
}

/** The item of this group that is, or holds, a node; none if the node is elsewhere. */
export function ancestorIn(doc: Doc, id: string, group: string | undefined): Item | undefined {
  for (let item = itemById(doc, id); item; item = item.group ? itemById(doc, item.group) : undefined)
    if (item.group === group) return item;
}

/**
 * Orders the list along the wires: what sends comes before what receives, and
 * chains stay together. A loop starts at whatever came first.
 */
export function orderByFlow(doc: Doc): Doc {
  let next = doc;
  for (const group of [undefined, ...doc.groups.map((item) => item.id)]) {
    const list = listOf(doc, group);
    const before = new Map(list.map((item) => [item.id, new Set<string>()]));
    for (const {from, to} of doc.wires) {
      if (!isPlugged(from) || !isPlugged(to)) continue;
      const [a, b] = [ancestorIn(doc, from.node, group), ancestorIn(doc, to.node, group)];
      if (a && b && a !== b) before.get(b.id)!.add(a.id);
    }
    const placed: string[] = [];
    const left = list.map((item) => item.id);
    while (left.length) {
      const ready = left.filter((id) => [...before.get(id)!].every((other) => placed.includes(other)));
      // Whatever continues what was placed last
      const recent = (id: string) =>
        Math.max(-1, ...[...before.get(id)!].map((other) => placed.indexOf(other)));
      const id = ready.reduce((best, id) => (recent(id) > recent(best) ? id : best), ready[0] ?? left[0]);
      placed.push(id);
      left.splice(left.indexOf(id), 1);
    }
    if (placed.some((id, i) => id !== list[i].id)) next = arrange(next, placed);
  }
  return next;
}
