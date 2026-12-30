// The document as a flat shared object: one key per node, wire and group, so
// that people changing different things never collide. Agents read and write
// the same keys; docs/embedding.md documents them.
//
//   "node:circle": {tag, x, y, w, h, lid?, order?, group?, attrs: {r: "60"}}
//   "wire:wire-1": {from: {node, port} or {x, y}, to: …, color, order?}
//   "group:group": {label, collapsed, lid?, style?, w?, h?, kind?, order?, group?, ports: []}
//   "code:my-circle": "import …"
//   "info:title": "…"
import {allowedAttributes, isOwnTag, isTag} from '../model/allowed.ts';
import {
  emptyDoc,
  isPlugged,
  nextColor,
  type Doc,
  type End,
  type GroupDoc,
  type NodeDoc,
  type WireDoc,
  type Info,
} from '../model/doc.ts';
import {renew} from '../model/old.ts';
import {tidyGroups} from '../model/edits.ts';
import {apply, diff, type Patch} from '../model/patch.ts';

export type Shared = Record<string, any>;

const prefix = {nodes: 'node:', wires: 'wire:', groups: 'group:', sources: 'code:', info: 'info:'} as const;

/** Writes a patch into a draft of the shared object, touching only what changed. */
export function write(draft: Shared, patch: Patch) {
  for (const {in: where, id, field, value} of patch) {
    if (where === 'info') {
      draft[prefix.info + field] = value;
      continue;
    }
    const key = prefix[where] + id;
    if (field === null) {
      if (value === undefined) delete draft[key];
      else draft[key] = where === 'sources' ? value : plain(value as object);
      continue;
    }
    const item = draft[key];
    // Someone removed it meanwhile: their removal stands
    if (!item) continue;
    const attribute = field.startsWith('attrs.') ? field.slice(6) : null;
    const target = attribute === null ? item : (item.attrs ??= {});
    if (value === undefined) delete target[attribute ?? field];
    else target[attribute ?? field] = value;
  }
}

/** Without the id, which is the key, and without undefined, which JSON lacks. */
const plain = ({id: _, ...item}: any) => JSON.parse(JSON.stringify(item));

const number = (value: unknown, otherwise: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : otherwise;
const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/** Without an order, as from an agent, a thing goes to the end of the list, and a wire behind the others. */
const unordered = 1e6;

function readEnd(value: any): End {
  return text(value?.node) && text(value?.port)
    ? {node: value.node, port: value.port}
    : {x: number(value?.x, 0), y: number(value?.y, 0)};
}

/**
 * The document in the shared object. What is missing gets a default, and what
 * makes no sense is left out. Items keep their identity and their order where
 * nothing changed: an element that moves in the page restarts.
 */
export function read(shared: Shared, before: Doc = emptyDoc()): Doc {
  const next = emptyDoc();
  for (const key of Object.keys(shared).sort()) {
    const value = shared[key];
    const at = key.indexOf(':');
    const id = key.slice(at + 1);
    if (at < 0 || !id || value === undefined || value === null) continue;
    switch (key.slice(0, at + 1)) {
      case prefix.nodes: {
        if (!isTag(value.tag)) break;
        const attrs = Object.fromEntries(
          Object.entries(value.attrs ?? {}).map(([name, v]) => [name, String(v)])
        );
        const now = renew(value.tag, attrs);
        const node: NodeDoc = {
          id,
          tag: now.tag,
          x: number(value.x, 100),
          y: number(value.y, 100),
          w: number(value.w, 200),
          h: number(value.h, 180),
          order: number(value.order, unordered),
          attrs: allowedAttributes(now.attrs),
          group: text(value.group),
          lid: value.lid !== false,
        };
        next.nodes.push(node);
        break;
      }
      case prefix.wires: {
        const wire: WireDoc = {
          id,
          from: readEnd(value.from),
          to: readEnd(value.to),
          color: text(value.color) ?? nextColor(next),
          order: number(value.order, unordered),
        };
        next.wires.push(wire);
        break;
      }
      case prefix.groups: {
        const group: GroupDoc = {
          id,
          label: text(value.label) ?? '',
          collapsed: value.collapsed === true,
          group: text(value.group),
          ...(text(value.kind) && isOwnTag(value.kind) && {kind: value.kind}),
          order: number(value.order, unordered),
          ports: Array.isArray(value.ports)
            ? value.ports.filter((port: any) => port?.node && port.port && port.side)
            : [],
          lid: typeof value.lid === 'boolean' ? value.lid : value.collapsed !== true,
          ...(text(value.style) && {style: value.style}),
          ...(number(value.w, 0) > 0 && number(value.h, 0) > 0 && {w: value.w, h: value.h}),
        };
        next.groups.push(group);
        break;
      }
      case prefix.sources:
        if (typeof value === 'string' && isOwnTag(id)) next.sources[id] = value;
        break;
      case prefix.info:
        if (id in next.info && typeof value === typeof next.info[id as keyof Info])
          next.info = {...next.info, [id]: value};
        break;
    }
  }
  return apply(before, diff(before, next));
}

/** Without what others' simultaneous changes can leave behind: wires to nodes that are gone, groups that are empty, or inside themselves. */
export function mended(doc: Doc): Doc {
  const nodes = new Set(doc.nodes.map((node) => node.id));
  const parents = new Map(doc.groups.map((group) => [group.id, group.group]));
  const isPlaced = (end: End) => !isPlugged(end) || nodes.has(end.node);
  /** Follows the groups outwards until there is no further one. */
  const isGrouped = ({id, group}: {id: string; group?: string}) => {
    const seen = new Set([id]);
    for (let at = group; at !== undefined; at = parents.get(at)) {
      if (!parents.has(at) || seen.has(at)) return false;
      seen.add(at);
    }
    return true;
  };
  const free = <T extends {id: string; group?: string}>(item: T): T =>
    isGrouped(item) ? item : {...item, group: undefined};
  const next = {
    ...doc,
    wires: doc.wires.filter((wire) => isPlaced(wire.from) && isPlaced(wire.to)),
    nodes: doc.nodes.map(free),
    groups: doc.groups.map(free),
  };
  // The same object if nothing was wrong
  return apply(doc, diff(doc, tidyGroups(next)));
}
