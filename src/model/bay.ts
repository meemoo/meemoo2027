// The patch bay of a box: its own ports as seen from inside, the ins at the left
// and the outs at the right. A wire between one and a port inside is what makes
// that a port of the box. It is kept as a port of the group (`ports`), or, for a
// plain group, follows from a wire that crosses its border.
//
// To the canvas both halves are nodes, and these wires are wires: this file has
// them from the document, and puts what is done to them back into it.
import {
  isPlugged,
  membersOf,
  samePort,
  wireColors,
  wireId,
  type Doc,
  type End,
  type GroupDoc,
  type GroupPort,
  type NewWire,
  type PortRef,
  type Side,
  type WireDoc,
} from './doc.ts';
import {freePortName, namePort, portNamed, portNames, setPorts} from './kinds.ts';
import {putWire} from './wires.ts';

/** The ids of its halves. No node can have these. */
export const bayId = {in: ':in', out: ':out'} as const;
/** Which half this is, or null for a node. */
export const bayOf = (node: string): Side | null =>
  node === bayId.in ? 'in' : node === bayId.out ? 'out' : null;
/** The port at the end of each half that is not there yet. */
export const newPort = '';

export interface BayRow {
  side: Side;
  /** Of a kind the name of its port; of a plain group the port inside, for there names are only labels. */
  id: string;
  label: string;
  /** What it is wired to. In a plain group that is one port. */
  ends: PortRef[];
  color?: string;
}

/** Wires between a plain group and what is around it. */
function crossing(doc: Doc, group: string) {
  const members = new Set(membersOf(doc, group).nodes);
  return doc.wires.flatMap((wire) => {
    const {from, to} = wire;
    if (!isPlugged(from) || !isPlugged(to) || members.has(from.node) === members.has(to.node)) return [];
    const side: Side = members.has(to.node) ? 'in' : 'out';
    return [{wire, side, end: side === 'in' ? to : from}];
  });
}

export function bayRows(doc: Doc, group: GroupDoc): BayRow[] {
  const rows: BayRow[] = [];
  if (group.kind) {
    for (const {side, name, node, port} of portNames(group.ports)) {
      const known = rows.find((row) => row.side === side && row.id === name);
      if (known) known.ends.push({node, port});
      else rows.push({side, id: name, label: name, ends: [{node, port}]});
    }
    return rows;
  }
  const add = (side: Side, {node, port}: PortRef, label?: string, color?: string) => {
    const known = rows.find((row) => row.side === side && samePort(row.ends[0], {node, port}));
    if (known) return void (known.color ??= color);
    const clash = rows.some((row) => row.side === side && row.label === (label ?? port));
    rows.push({
      side,
      id: `${node}.${port}`,
      label: label ?? (clash ? `${node}.${port}` : port),
      ends: [{node, port}],
      color,
    });
  };
  const members = new Set(membersOf(doc, group.id).nodes);
  for (const port of group.ports) if (members.has(port.node)) add(port.side, port, port.label);
  for (const {wire, side, end} of crossing(doc, group.id)) add(side, end, undefined, wire.color);
  return rows;
}

const idOf = (side: Side, row: string, {node, port}: PortRef) => `${bayId[side]} ${row} ${node} ${port}`;

/** The wires between the bay and the ports inside. */
export const bayWires = (rows: BayRow[]): WireDoc[] =>
  rows.flatMap(({side, id, ends, color}, index) =>
    ends.map((end, order) => {
      const own = {node: bayId[side], port: id};
      return {
        id: idOf(side, id, end),
        color: color ?? wireColors[index % wireColors.length],
        from: side === 'in' ? own : end,
        to: side === 'in' ? end : own,
        // Before the wires inside: what comes from around the box is there first
        order: order - 1e6,
      };
    })
  );

interface Plug {
  side: Side;
  row: string;
  /** The end inside; loose, or in the bay too, is none. */
  end: PortRef | null;
}
/** A wire as one of the bay, if that is what it is. */
function plugOf({from, to}: NewWire): Plug | null {
  const inside = (end: End) => (isPlugged(end) && !bayOf(end.node) ? end : null);
  if (isPlugged(from) && from.node === bayId.in) return {side: 'in', row: from.port, end: inside(to)};
  if (isPlugged(to) && to.node === bayId.out) return {side: 'out', row: to.port, end: inside(from)};
  return null;
}
export const isOfBay = (wire: NewWire) => plugOf(wire) !== null;

const isIt = ({side, end}: Plug, port: GroupPort) =>
  port.side === side && end !== null && samePort(end, port);

/** Takes a wire off the bay. A port without one is no port of the box any more, and what came by it from outside is cut. */
export function unplugBay(doc: Doc, id: string, wire: WireDoc): Doc {
  const group = doc.groups.find((item) => item.id === id);
  const plug = plugOf(wire);
  if (!group || !plug) return doc;
  const names = portNames(group.ports);
  const ports = group.ports.filter(
    (port, i) => !isIt(plug, port) || (group.kind && names[i].name !== plug.row)
  );
  const next = ports.length === group.ports.length ? doc : setPorts(doc, id, ports);
  if (group.kind) return next;
  const cut = new Set(
    crossing(doc, id)
      .filter(({side, end}) => side === plug.side && plug.end && samePort(end, plug.end))
      .map((item) => item.wire)
  );
  return cut.size ? {...next, wires: next.wires.filter((item) => !cut.has(item))} : next;
}

/**
 * Puts a wire in, or `before` somewhere else, when one or both have an end in the bay of
 * this group. Dropped where nothing is, a wire from the bay is gone.
 */
export function plugBay(doc: Doc, id: string, wire: NewWire, before?: WireDoc): Doc {
  const group = doc.groups.find((item) => item.id === id);
  if (!group) return doc;
  const [was, plug] = [before && plugOf(before), plugOf(wire)];
  const without = !before
    ? doc
    : was
      ? unplugBay(doc, id, before)
      : {...doc, wires: doc.wires.filter((item) => item.id !== before.id)};
  if (!plug) return putWire(without, {...wire, id: was ? wireId(without) : wire.id});
  const {side, end} = plug;
  if (!end) return without;
  const port: GroupPort = {side, node: end.node, port: end.port};
  const row = bayRows(doc, group).find((item) => item.side === side && item.id === plug.row);

  if (!group.kind) {
    // Each port is one inside, so another end is another place for the same port
    if (!was?.end || !row) {
      const isThere = bayRows(without, group).some(
        (item) => item.side === side && samePort(end, item.ends[0])
      );
      return was ? doc : isThere ? without : setPorts(without, id, [...group.ports, port]);
    }
    if (samePort(end, was.end)) return doc;
    const old = was.end;
    const isNamed = {...port, label: row.label};
    const at = group.ports.findIndex((item) => isIt(was, item));
    const others = group.ports.filter((item) => !(item.side === side && samePort(end, item)));
    const ports = at < 0 ? [...others, isNamed] : others.map((item) => (isIt(was, item) ? isNamed : item));
    const crosses = new Set(crossing(doc, id).flatMap((item) => (item.side === side ? item.wire : [])));
    let next = setPorts(doc, id, ports);
    for (const item of crosses) {
      const key = side === 'in' ? 'to' : 'from';
      if (samePort(item[key], old)) next = putWire(next, {...item, [key]: end});
    }
    return next;
  }

  const isSame = (item: GroupPort) =>
    was?.row === plug.row && was.side === side && was.end && isIt(was, item);
  const names = portNames(group.ports);
  if (row) {
    const named = portNamed(row.id, port);
    if (names.some((item) => item.name === row.id && item.side === side && samePort(end, item)))
      return was?.end && samePort(end, was.end) && was.row === row.id ? doc : without;
    const at = names.findIndex((item) => item.name === row.id && isSame(item));
    // In its place, so that whoever uses the port keeps it
    if (at >= 0) return setPorts(doc, id, group.ports.with(at, named));
    const rest = without.groups.find((item) => item.id === id)!.ports;
    return setPorts(without, id, [...rest, named]);
  }
  // The only wire of its port: that is new already
  if (
    was &&
    names.filter((item) => item.side === was.side && item.name === was.row).length === 1 &&
    was.side === side
  )
    return doc;
  const rest = without.groups.find((item) => item.id === id)!;
  return setPorts(without, id, [...rest.ports, portNamed(freePortName(rest, port), port)]);
}

/** Moves a wire of a port of the box to the place of another one there. Only a kind has several. */
export function placeInBay(doc: Doc, id: string, wire: WireDoc, other: WireDoc): Doc {
  const group = doc.groups.find((item) => item.id === id);
  const [a, b] = [plugOf(wire), plugOf(other)];
  if (!group?.kind || !a || !b || a.side !== b.side || a.row !== b.row) return doc;
  const from = group.ports.findIndex((port) => isIt(a, port));
  const to = group.ports.findIndex((port) => isIt(b, port));
  return setPorts(doc, id, group.ports.toSpliced(from, 1).toSpliced(to, 0, group.ports[from]));
}

/** Gives a port of the box another name. */
export function nameRow(doc: Doc, id: string, {side, id: row, ends: [end]}: BayRow, label: string): Doc {
  const group = doc.groups.find((item) => item.id === id);
  if (!group) return doc;
  if (group.kind) return namePort(doc, id, side, row, label);
  const plain: GroupPort = {side, ...end};
  const named = label.trim() ? {...plain, label: label.trim()} : plain;
  const at = group.ports.findIndex((port) => port.side === side && samePort(end, port));
  return setPorts(doc, id, at < 0 ? [...group.ports, named] : group.ports.with(at, named));
}
