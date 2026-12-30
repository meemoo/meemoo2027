// Running boxes of a kind. Each <my-camera> has elements of its own, and follows
// the definition in the document: what changes there changes in all of them, and
// nothing else in them restarts.
import {effect, signal} from '@preact/signals';
import {MmBox} from '../../elements/mm-box.js';
import {isBefore} from '../../elements/lib/ports.js';
import type {Doc, NodeDoc} from '../model/doc.ts';
import {isPlugged, localId} from '../model/doc.ts';
import {insideOf, kindOf, portNames, type Definition} from '../model/kinds.ts';
import {listOf} from '../model/order.ts';
import {doc} from '../state/document.ts';
import {baseType, loadElement, type LiveNode, type Port} from './elements.ts';
import {isOwn, loadOwn, revisionOf} from './own.ts';

export interface LiveBox extends LiveNode {
  graph: HTMLElement & {node(id: string): LiveNode | null};
}

/** The definition of each tag as it is now: the same object until something in it changes. */
const definitions = new Map<string, Definition>();
let readFrom: Doc | null = null;
let fresh = new Set<string>();
function definitionOf(current: Doc, tag: string): Definition | null {
  if (readFrom !== current) {
    readFrom = current;
    fresh = new Set();
  }
  const known = definitions.get(tag);
  if (fresh.has(tag)) return known ?? null;
  fresh.add(tag);
  const kind = kindOf(current, tag);
  if (!kind) {
    definitions.delete(tag);
    return null;
  }
  const next = {kind, ...insideOf(current, kind)};
  const isSame = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((item, i) => item === b[i]);
  if (
    known?.kind === kind &&
    isSame(known.nodes, next.nodes) &&
    isSame(known.groups, next.groups) &&
    isSame(known.wires, next.wires)
  )
    return known;
  definitions.set(tag, next);
  return next;
}

/** Counts changes to what is in some box, for views of the elements in there. */
export const filled = signal(0);

const running = new Set<InstanceType<ReturnType<typeof makeClass>>>();

function put(parent: Element, child: Element, before: Element | null = null) {
  if (child.parentNode === parent && !before) return;
  if (parent.moveBefore && parent.isConnected && child.isConnected) parent.moveBefore(child, before);
  else parent.insertBefore(child, before);
}

function makeClass(tag: string) {
  return class extends MmBox {
    static info = {title: tag, description: ''};
    /** What was last taken over from the definition, by id. */
    nodes = new Map<string, {element: LiveNode; from: NodeDoc; runs: string}>();
    frames = new Map<string, HTMLElement>();
    wires = new Map<string, HTMLElement>();
    seen: object | null = null;
    names = '';
    /** Ports of nodes inside that got their value from this box, by name. */
    fed = new Map<string, string[]>();

    override get ends() {
      const definition = definitionOf(doc.peek(), tag);
      const ends = {
        ins: {} as Record<string, [string, string][]>,
        outs: {} as Record<string, [string, string][]>,
      };
      for (const {side, name, node, port} of portNames(definition?.kind.ports ?? []))
        (ends[side === 'in' ? 'ins' : 'outs'][name] ??= []).push([localId(node), port]);
      return ends;
    }

    override _fill() {
      this.follow();
    }
    override connected() {
      running.add(this);
    }
    override disconnected() {
      running.delete(this);
    }

    /** Takes over what changed in the definition. */
    follow() {
      const current = doc.peek();
      const definition = definitionOf(current, tag);
      if (!definition || !this.graph || this.seen === definition) return;
      this.seen = definition;
      const {kind, nodes, groups, wires} = definition;

      for (const {id} of groups) {
        if (this.frames.has(id)) continue;
        const frame = document.createElement('mm-group');
        frame.id = localId(id);
        this.frames.set(id, frame);
      }
      const holder = (group?: string) =>
        (group && group !== kind.id && this.frames.get(group)) || (this.graph as HTMLElement);
      const placed = new Set<string>();
      const place = ({id, group}: {id: string; group?: string}) => {
        if (placed.has(id)) return;
        placed.add(id);
        const outer = groups.find((item) => item.id === group);
        if (outer) place(outer);
        put(holder(group), this.frames.get(id)!);
      };
      groups.forEach(place);

      for (const node of nodes) this.take(node, holder(node.group));
      const left = new Set([...nodes, ...groups].map((item) => item.id));
      for (const [id, {element}] of this.nodes)
        if (!left.has(id)) {
          element.remove();
          this.nodes.delete(id);
        }
      for (const [id, frame] of this.frames)
        if (!left.has(id)) {
          frame.remove();
          this.frames.delete(id);
        }

      const wanted = new Map(
        wires.flatMap(({id, from, to}) =>
          isPlugged(from) && isPlugged(to)
            ? [[id, {from: localId(from.node), out: from.port, to: localId(to.node), in: to.port}] as const]
            : []
        )
      );
      for (const [id, wire] of this.wires)
        if (!wanted.has(id)) {
          wire.remove();
          this.wires.delete(id);
        }
      for (const [id, ends] of wanted) {
        const wire = this.wires.get(id) ?? document.createElement('mm-wire');
        for (const [name, value] of Object.entries(ends))
          if (wire.getAttribute(name) !== value) wire.setAttribute(name, value);
        if (!this.wires.has(id)) {
          this.wires.set(id, wire);
          this.graph.append(wire);
        }
      }
      // In the page they are in their order, for that is how they run
      let next: HTMLElement | null = null;
      for (const id of [...wanted.keys()].reverse()) {
        const wire = this.wires.get(id)!;
        if (next && !isBefore(wire, next)) put(this.graph, wire, next);
        next = wire;
      }

      // What is on the lid, and in which order
      for (const group of [kind.id, ...groups.map((item) => item.id)])
        listOf(current, group).forEach(({id, lid}, index) => {
          const element = this.nodes.get(id)?.element ?? this.frames.get(id);
          element?.toggleAttribute('lid', lid);
          element?.style.setProperty('--order', String(index));
        });

      const names = JSON.stringify(kind.ports);
      if (names !== this.names) {
        this.names = names;
        this._listen();
        this.feed();
        this.dispatchEvent(new CustomEvent('mm-ports', {bubbles: true}));
      }
      filled.value++;
    }

    /** A port inside that is newly wired to one of the box gets what that has; a port that is new has what is inside. */
    feed() {
      const before = this.fed;
      const inputs = this.inputs as Record<string, Port>;
      const values = this.values as Record<string, unknown>;
      this.fed = new Map();
      for (const [name, ends] of Object.entries(this.ends.ins)) {
        const known = before.get(name);
        this.fed.set(
          name,
          ends.map((end) => end.join(' '))
        );
        for (const end of ends) {
          if (known?.includes(end.join(' '))) continue;
          const port = inputs[name];
          const text = this.getAttribute(kebab(name));
          const inner = this.node(end[0])?.values?.[end[1]];
          // Not ready yet: it is given its value once it is
          if (!port || baseType(port.type) === 'bang') continue;
          if (known && text !== null) this._to([end], () => this._receiveAttribute(name, text));
          else if (known && values[name] !== undefined)
            this._to([end], () => this.receive(name, values[name]));
          else if (inner !== undefined) values[name] = inner;
        }
      }
    }

    /** Makes the element of a node, or gives it what is new. */
    take(node: NodeDoc, holder: Element) {
      const known = this.nodes.get(node.id);
      const runs = isOwn(node.tag) ? `${node.tag}\0${revisionOf(node.tag)}` : node.tag;
      if (known && known.runs === runs) {
        put(holder, known.element);
        if (known.from.attrs !== node.attrs) this.renew(known.element, known.from, node);
        known.from = node;
        return;
      }
      if (isOwn(node.tag)) {
        // The one before runs on until this one has loaded
        loadOwn(doc.peek().sources, node.tag).then(
          (loaded) => {
            const now = definitionOf(doc.peek(), tag)?.nodes.find((item) => item.id === node.id);
            if (now?.tag === node.tag) this.start(now, loaded.tag, runs, holder);
          },
          () => {}
        );
      } else {
        if (kindOf(doc.peek(), node.tag)) defineKind(node.tag);
        else loadElement(node.tag, node.attrs['data-module']);
        this.start(node, node.tag, runs, holder);
      }
    }

    start(node: NodeDoc, runtimeTag: string, runs: string, holder: Element) {
      const element = document.createElement(runtimeTag) as LiveNode;
      element.id = localId(node.id);
      element.toggleAttribute('lid', node.lid);
      for (const [name, value] of Object.entries(node.attrs)) element.setAttribute(name, value);
      const before = this.nodes.get(node.id)?.element;
      element.style.setProperty('--order', before?.style.getPropertyValue('--order') ?? '0');
      before?.remove();
      this.nodes.set(node.id, {element, from: node, runs});
      holder.append(element);
      filled.value++;
    }

    /** What changed in the definition; but a port that is set on this very box stays as it is set. */
    renew(element: LiveNode, before: NodeDoc, after: NodeDoc) {
      const isSetHere = (attribute: string) =>
        Object.entries(this.ends.ins).some(
          ([name, ends]) =>
            this.hasAttribute(kebab(name)) &&
            ends.some(([id, port]) => id === localId(after.id) && kebab(port) === attribute)
        );
      for (const name of new Set([...Object.keys(before.attrs), ...Object.keys(after.attrs)])) {
        const value = after.attrs[name];
        if (value === before.attrs[name] || isSetHere(name)) continue;
        if (value === undefined) element.removeAttribute(name);
        else if (element.getAttribute(name) !== value) element.setAttribute(name, value);
      }
    }

    // Ports come and go, so no list of attributes to observe is right for long
    override setAttribute(name: string, value: string) {
      const before = this.getAttribute(name);
      super.setAttribute(name, value);
      this.attributeChangedCallback(name, before, value);
    }
    override removeAttribute(name: string) {
      const before = this.getAttribute(name);
      super.removeAttribute(name);
      if (before !== null) this.attributeChangedCallback(name, before, null);
    }
  };
}
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());

/** The class looks its definition up, so it is made once for a tag. */
export function defineKind(tag: string) {
  if (!customElements.get(tag)) makeClass(tag).define(tag);
}

let timer = false;
effect(() => {
  for (const {kind} of doc.value.groups) if (kind) defineKind(kind);
  if (!running.size || timer) return;
  // Not while the document is still changing; before the next frame
  timer = true;
  queueMicrotask(() => {
    timer = false;
    for (const box of running) box.follow();
  });
});
