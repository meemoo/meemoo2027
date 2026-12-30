// The order of wires. An app has one, which is that of the <mm-wire> tags in its
// markup, and a port has the part of it that is about its own wires. From an output the
// first wire hears a value first; into an input the last has the last word at the start.
import {
  endOf,
  isPlugged,
  samePort,
  type Doc,
  type NewWire,
  type PortRef,
  type Side,
  type WireDoc,
} from './doc.ts';

/** Two with the same number, as from an agent or from two people at once, go by name: wire-2 before wire-10. */
const names = new Intl.Collator('en', {numeric: true});
export const inOrder = (wires: WireDoc[]): WireDoc[] =>
  wires.toSorted(
    (a, b) => a.order - b.order || names.compare(a.id, b.id) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );

/** An order after every wire there is. */
export const lastWire = (doc: Doc) => Math.max(-1, ...doc.wires.map((wire) => wire.order)) + 1;

/** The wires at one port, in order. */
export const wiresAt = (wires: WireDoc[], side: Side, ref: PortRef): WireDoc[] =>
  inOrder(wires.filter((wire) => samePort(endOf(wire, side), ref)));

/** Adds a wire, or moves an existing one. Equal wires are never doubled. */
export function putWire(doc: Doc, wire: NewWire): Doc {
  const before = doc.wires.find((item) => item.id === wire.id);
  const others = doc.wires.filter((item) => item !== before);
  const {from, to} = wire;
  if (
    isPlugged(from) &&
    isPlugged(to) &&
    others.some((item) => samePort(item.from, from) && samePort(item.to, to))
  )
    return before ? {...doc, wires: others} : doc;
  if (!before) return {...doc, wires: [...doc.wires, {...wire, order: lastWire(doc)}]};
  const next = {
    ...doc,
    wires: doc.wires.map((item) => (item === before ? {...wire, order: item.order} : item)),
  };
  // Plugged into another port, it goes behind those that are there
  const side = (['in', 'out'] as const).find((side) => {
    const [end, was] = [endOf(wire, side), endOf(before, side)];
    return isPlugged(end) && !samePort(was, end);
  });
  const end = side && endOf(wire, side);
  if (!end || !isPlugged(end)) return next;
  return placeWire(next, wire.id, side, wiresAt(next.wires, side, end).at(-1)!.id);
}

/**
 * Moves a wire to the place of another one at the same port. It goes no further than it
 * must: at its other end it may have a place too.
 */
export function placeWire(doc: Doc, id: string, side: Side, other: string): Doc {
  const wire = doc.wires.find((item) => item.id === id);
  const end = wire && endOf(wire, side);
  if (!end || !isPlugged(end)) return doc;
  const here = wiresAt(doc.wires, side, end);
  const from = here.indexOf(wire);
  const to = here.findIndex((item) => item.id === other);
  if (to < 0 || from === to) return doc;
  const all = inOrder(doc.wires).filter((item) => item !== wire);
  const at = all.indexOf(here[to]) + (to > from ? 1 : 0);
  const [before, after] = [all[at - 1]?.order, all[at]?.order];
  const order =
    before === undefined ? after - 1 : after === undefined ? before + 1 : before + (after - before) / 2;
  const orders =
    (before === undefined || before < order) && (after === undefined || order < after)
      ? new Map([[id, order]])
      : new Map(all.toSpliced(at, 0, wire).map((item, i) => [item.id, i]));
  return {
    ...doc,
    wires: doc.wires.map((item) => {
      const order = orders.get(item.id) ?? item.order;
      return order === item.order ? item : {...item, order};
    }),
  };
}
