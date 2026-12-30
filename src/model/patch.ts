// Changes as data: what differs between two documents, field by field. Undo,
// drags and sharing all use it, so that one person's step never carries the
// rest of the document along and overwrites what someone else did meanwhile.
import type {Doc, GroupDoc, NodeDoc, WireDoc} from './doc.ts';

/** Collections of items with an id. */
const collections = ['nodes', 'wires', 'groups'] as const;
type Collection = (typeof collections)[number];
type Item = NodeDoc | WireDoc | GroupDoc;

/**
 * One change. `field` is null for a whole item: added (value) or removed
 * (undefined). A node's attributes are fields of their own, "attrs.fill".
 */
interface Change {
  in: Collection | 'info' | 'sources';
  id: string;
  field: string | null;
  value: unknown;
}
export type Patch = Change[];

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  const [keysA, keysB] = [Object.keys(a), Object.keys(b)];
  const at = (value: object, key: string) => (value as Record<string, unknown>)[key];
  return (
    keysA.length === keysB.length &&
    keysA.every((key) => Object.hasOwn(b, key) && same(at(a, key), at(b, key)))
  );
}

/** An item as flat fields. */
function fieldsOf(item: object): Record<string, unknown> {
  const {id: _, attrs, ...fields} = item as Record<string, unknown>;
  for (const [name, value] of Object.entries((attrs as object) ?? {})) fields[`attrs.${name}`] = value;
  return fields;
}

function itemFrom(id: string, fields: Record<string, unknown>, collection: Collection): Item {
  const item: Record<string, unknown> = {id};
  if (collection === 'nodes') item.attrs = {};
  for (const [field, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (field.startsWith('attrs.')) (item.attrs as Record<string, unknown>)[field.slice(6)] = value;
    else item[field] = value;
  }
  return item as unknown as Item;
}

export function diff(before: Doc, after: Doc): Patch {
  if (before === after) return [];
  const patch: Patch = [];
  const fields = (
    where: Change['in'],
    id: string,
    a: Record<string, unknown>,
    b: Record<string, unknown>
  ) => {
    for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!same(a[field], b[field])) patch.push({in: where, id, field, value: b[field]});
    }
  };
  for (const name of collections) {
    if (before[name] === after[name]) continue;
    const old = new Map((before[name] as Item[]).map((item) => [item.id, item]));
    for (const item of after[name] as Item[]) {
      const was = old.get(item.id);
      old.delete(item.id);
      if (!was) patch.push({in: name, id: item.id, field: null, value: item});
      else if (was !== item) fields(name, item.id, fieldsOf(was), fieldsOf(item));
    }
    for (const id of old.keys()) patch.push({in: name, id, field: null, value: undefined});
  }
  if (before.info !== after.info) fields('info', '', {...before.info}, {...after.info});
  if (before.sources !== after.sources) {
    for (const tag of new Set([...Object.keys(before.sources), ...Object.keys(after.sources)])) {
      if (before.sources[tag] !== after.sources[tag]) {
        patch.push({in: 'sources', id: tag, field: null, value: after.sources[tag]});
      }
    }
  }
  return patch;
}

/** Applies a patch to any document. Changes to items that are gone do nothing. */
export function apply(doc: Doc, patch: Patch): Doc {
  if (!patch.length) return doc;
  const next = {...doc};
  for (const name of collections) {
    const changes = patch.filter((change) => change.in === name);
    if (!changes.length) continue;
    const items = new Map((doc[name] as Item[]).map((item) => [item.id, item]));
    const fields = new Map<string, Record<string, unknown>>();
    for (const {id, field, value} of changes) {
      if (field === null) {
        if (value === undefined) items.delete(id);
        else items.set(id, value as Item);
        fields.delete(id);
      } else if (items.has(id)) {
        if (!fields.has(id)) fields.set(id, fieldsOf(items.get(id)!));
        fields.get(id)![field] = value;
      }
    }
    for (const [id, values] of fields) items.set(id, itemFrom(id, values, name));
    (next[name] as Item[]) = [...items.values()];
  }
  const info = patch.filter((change) => change.in === 'info');
  if (info.length)
    next.info = {...doc.info, ...Object.fromEntries(info.map(({field, value}) => [field, value]))};
  const sources = patch.filter((change) => change.in === 'sources');
  if (sources.length) {
    next.sources = {...doc.sources};
    for (const {id, value} of sources) {
      if (value === undefined) delete next.sources[id];
      else next.sources[id] = value as string;
    }
  }
  return next;
}

/**
 * What someone changed from `base` to `mine`, put into `theirs`, that came from the same base: all
 * that both did, and `mine` where they did the same thing. All three are read from HTML, where a
 * wire has no name: here it goes by its ends.
 */
export function rebase(base: Doc, mine: Doc, theirs: Doc): Doc {
  const [a, b, c] = [base, mine, theirs].map(byEnds);
  const next = apply(c, diff(a, b));
  return {
    ...next,
    nodes: inOrder(next.nodes, a, b, c),
    groups: inOrder(next.groups, a, b, c),
    wires: inOrder(next.wires, a, b, c),
  };
}

function byEnds(doc: Doc): Doc {
  const seen = new Map<string, number>();
  const wires = doc.wires.map((wire) => {
    const ends = JSON.stringify([wire.from, wire.to]);
    const count = seen.get(ends) ?? 0;
    seen.set(ends, count + 1);
    return {...wire, id: `${ends} ${count}`};
  });
  return {...doc, wires};
}

/** An order that `mine` changed is the one; what only `theirs` has stays behind what it followed. */
function inOrder<T extends Item>(items: T[], base: Doc, mine: Doc, theirs: Doc): T[] {
  const listed = (doc: Doc) =>
    (items.some((item) => 'from' in item) ? doc.wires : [...doc.nodes, ...doc.groups])
      .toSorted((a, b) => a.order - b.order)
      .map(({id}) => id);
  const [before, ours, others] = [base, mine, theirs].map(listed);
  const isMine = ours.join('\n') !== before.join('\n');
  const [order, rest] = isMine ? [[...ours], others] : [[...others], ours];
  rest.forEach((id, i) => {
    if (!order.includes(id)) order.splice(order.indexOf(rest[i - 1]) + 1, 0, id);
  });
  return items.map((item) => ({...item, order: order.indexOf(item.id)}));
}
