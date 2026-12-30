// Opens apps from 2012: {info, nodes: [{id, src, x, y, w, h, state}], edges}.
// A subgraph node holds a whole graph; its content becomes a collapsed group
// in the same document, and its input and output nodes become relays that are
// published on the group.
import {safeDecode} from '../util.ts';
import {allowedAttributes, isTag} from './allowed.ts';
import {baseName, emptyDoc, nextColor, uniqueId, wireId, type Doc, type End, type NodeDoc} from './doc.ts';
import {tidyGroups} from './edits.ts';
import {madeFiles, renew, withExports} from './old.ts';
import {merge} from './parts.ts';
import {putWire} from './wires.ts';

interface LegacyNode {
  id?: number | string;
  src: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  state?: Record<string, any> | null;
}
export interface LegacyGraph {
  info?: Partial<Record<string, any>>;
  nodes?: LegacyNode[];
  edges?: {
    source: [number | string, string | number];
    target: [number | string, string | number];
  }[];
}

const isImage = (src: string) => /\.(png|gif|jpe?g|webp)$/i.test(src);
const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

export function srcToTag(src: string): {tag: string; attrs: Record<string, string>} | null {
  if (src.startsWith('meemoo:')) return {tag: 'mm-' + src.slice(7).replace('/', '-'), attrs: {}};
  if (isImage(src)) return {tag: 'mm-image-in', attrs: {url: src}};
  if (/^(https?:|\/|\.)/.test(src)) return {tag: 'mm-iframe', attrs: {src}};
  return null;
}

function attribute(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (Array.isArray(value) && value.every((item) => typeof item === 'number')) return value.join(', ');
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

export function fromJson(graph: LegacyGraph): Doc {
  let doc = emptyDoc();
  const info = graph.info ?? {};
  doc.info = {
    title: info.title ?? '',
    description: info.description ?? '',
    author: info.author ?? '',
    url: info.url ? safeDecode(info.url) : '',
    parents: Array.isArray(info.parents) ? info.parents : [],
    style: '',
  };

  const ids = new Map<string, string>();
  const animations: string[] = [];
  /** Subgraph nodes: legacy id → the relay for each of its inner i/o nodes. */
  const subgraphs = new Map<string, Map<string, string>>();

  (graph.nodes ?? []).forEach((legacy, index) => {
    const legacyId = String(legacy.id ?? index);
    const {x = 100, y = 400, w = 200, h = 210} = legacy;
    const state = legacy.state ?? {};

    if (legacy.src === 'meemoo:subgraph/subgraph') {
      const inner = innerGraph(fromJson(state.graph ?? {}), state.graph ?? {});
      const left = Math.min(...inner.doc.nodes.map((node) => node.x), Infinity);
      const top = Math.min(...inner.doc.nodes.map((node) => node.y), Infinity);
      const group = uniqueId(
        [...inner.doc.nodes, ...inner.doc.groups].map((item) => item.id),
        'subgraph'
      );
      const before = doc.nodes.length;
      const named: Doc = {
        ...inner.doc,
        nodes: inner.doc.nodes.map((node) => ({
          ...node,
          group: node.group ?? group,
        })),
        groups: [
          {
            id: group,
            label: state.label ?? 'subgraph',
            collapsed: true,
            lid: false,
            order: 0,
            ports: inner.ports,
          },
          ...inner.doc.groups.map((item) => ({
            ...item,
            group: item.group ?? group,
          })),
        ],
      };
      const order = named.nodes.map((node) => node.id);
      doc = merge(doc, named, Number.isFinite(left) ? x - left : 0, Number.isFinite(top) ? y - top : 0).doc;
      const renamed = new Map(order.map((id, i) => [id, doc.nodes[before + i].id]));
      subgraphs.set(legacyId, new Map([...inner.relays].map(([from, id]) => [from, renamed.get(id)!])));
      return;
    }

    const isRelay = /^meemoo:subgraph\/(input|output)$/.test(legacy.src);
    const element = isRelay ? {tag: 'mm-util-relay', attrs: {}} : srcToTag(legacy.src ?? '');
    if (!element || !isTag(element.tag)) return;
    const attrs: NodeDoc['attrs'] = {...element.attrs};
    if (element.tag === 'mm-iframe') {
      if (Object.keys(state).length) attrs.state = JSON.stringify(state);
    } else {
      for (const [name, value] of Object.entries(state)) {
        const text = attribute(value);
        // "!" is a bang that old versions saved by mistake
        if (text !== null && text !== '!') attrs[kebab(name)] = text;
      }
    }
    const now = renew(element.tag, attrs);
    const id = uniqueId(
      [...doc.nodes, ...doc.groups].map((item) => item.id),
      baseName(now.tag)
    );
    ids.set(legacyId, id);
    if (madeFiles(element.tag)) animations.push(id);
    doc = {
      ...doc,
      nodes: [
        ...doc.nodes,
        {id, tag: now.tag, x, y, w, h, order: 0, attrs: allowedAttributes(now.attrs), lid: true},
      ],
    };
  });

  for (const {source, target} of graph.edges ?? []) {
    const end = ([node, port]: [number | string, string | number]): End | null => {
      const relay = subgraphs.get(String(node))?.get(String(port));
      if (relay) return {node: relay, port: 'data'};
      const id = ids.get(String(node));
      return id ? {node: id, port: String(port)} : null;
    };
    const [from, to] = [end(source), end(target)];
    if (from && to) doc = putWire(doc, {id: wireId(doc), from, to, color: nextColor(doc)});
  }
  doc = withExports(doc, animations);
  // It had no list: that follows the canvas until someone arranges it
  const unordered = <T extends {order: number}>(item: T): T => ({...item, order: 0});
  return tidyGroups({...doc, nodes: doc.nodes.map(unordered), groups: doc.groups.map(unordered)});
}

/** Finds the relays that stand for a subgraph's input and output nodes. */
function innerGraph(doc: Doc, graph: LegacyGraph) {
  const relays = new Map<string, string>();
  const ports: Doc['groups'][number]['ports'] = [];
  // Relays appear in the same order as the nodes they came from; nested
  // subgraphs bring relays of their own, which are already in a group.
  const own = doc.nodes.filter((node) => node.tag === 'mm-util-relay' && !node.group);
  let at = 0;
  (graph.nodes ?? []).forEach((node, index) => {
    const side = /^meemoo:subgraph\/(input|output)$/.exec(node.src)?.[1];
    if (!side) return;
    const relay = own[at++];
    relays.set(String(node.id ?? index), relay.id);
    ports.push({
      side: side === 'input' ? 'in' : 'out',
      node: relay.id,
      port: 'data',
      label: node.state?.label ?? (side === 'input' ? 'in' : 'out'),
    });
  });
  return {doc, relays, ports};
}
