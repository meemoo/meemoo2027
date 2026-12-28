// A box of nodes and wires that is an element of its own: <my-camera>.
//
//   defineBox('my-camera', {
//     title: 'camera',
//     ins: {start: 'source.start', width: 'fit.width'},
//     outs: {image: 'snapshot.data'},
//     css: ':scope { padding: 1em; }',
//     html: '<mm-ui-button id="start" lid></mm-ui-button>…<mm-wire …></mm-wire>',
//   });
//
// Its ports are ports of nodes inside, under names of their own. From outside
// it is like any node: inputs are attributes, properties and methods, outputs
// are events. Each <my-camera> has a graph of its own, so ids inside are its own.
//
// One port may be several inside: {start: 'left.start right.start'}.
//
// Only what has a port differs from one to the next, and is kept with the app.
// Load the elements it is made of first. In a saved page the boxes are
// <template data-box="my-camera">, and this file defines them.
import {MmElement} from './mm-element.js';
import './mm-graph.js';
import {deliver, portsOf} from './lib/ports.js';
import {baseType, coerce, kebab} from './lib/types.js';

const isBang = (port) => baseType(port.type) === 'bang';
const isReady = (node) =>
  typeof node.receive === 'function' ? node._isSetUp : !node.localName.includes('-');

/** The ports of a node inside, once it has them. */
const portsIn = (node) => {
  const ports = node && isReady(node) ? portsOf(node) : null;
  return ports && !ports.then ? ports : null;
};

export class MmBox extends MmElement {
  // Name → [id of a node inside, its port], of each that it is
  static ends = {ins: {}, outs: {}};
  static css = `
    .mm-box { display: flex; flex-direction: column; gap: 12px; }
    /* For good: the rules an app has for mm-graph are for its own lid */
    mm-graph.mm-inside { display: contents !important; }
  `;
  get ends() {
    return this.constructor.ends;
  }

  // Fills this.graph; an editor may do so by itself
  _fill() {
    const kind = this.constructor;
    if (!kind.inside) {
      kind.inside = document.createElement('template');
      kind.inside.innerHTML = kind.source.html;
      const {css} = kind.source;
      if (css.trim()) {
        const style = document.createElement('style');
        // For its lid: an editor takes the layout away to show what is under it
        style.textContent = `@scope (${this.localName}:has(> mm-graph[layout="lid"])) {\n${css}\n}`;
        document.head.append(style);
      }
    }
    this.graph.append(kind.inside.content.cloneNode(true));
  }

  setup() {
    this.classList.add('mm-box');
    // Ports come with the nodes inside, and those may still be loading
    this.setAttribute('late-ports', '');
    this._waiting = new Map();
    this.graph = document.createElement('mm-graph');
    this.graph.className = 'mm-inside';
    this.graph.setAttribute('layout', 'lid');
    // What nodes say does not bubble, but can be caught on its way in
    this.graph.addEventListener('mm-ready', ({target}) => this._ready(target), true);
    this.graph.addEventListener('mm-ports', ({target}) => this._ready(target), true);
    this.graph.addEventListener('mm-receive', ({target, detail}) => this._heard(target, detail), true);
    this.graph.addEventListener('mm-persist', ({target, detail}) => this._kept(target, detail), true);
    this._listen();
    this.append(this.graph);
    this._fill();
  }

  // Outputs: again when their names change
  _listen() {
    this._heardOn?.abort();
    this._heardOn = new AbortController();
    const options = {capture: true, signal: this._heardOn.signal};
    for (const [name, ends] of Object.entries(this.ends.outs))
      for (const [id, port] of ends)
        this.graph.addEventListener(
          port,
          (event) => {
            if (event.target !== this.node(id)) return;
            const native = !(event instanceof CustomEvent);
            this.emit(name, native ? (port === 'click' ? true : event.target.value) : event.detail);
          },
          options
        );
  }

  node(id) {
    return this.graph?.node(id) ?? null;
  }

  _ports(side, of) {
    const ports = {};
    for (const [name, ends] of Object.entries(this.ends[side])) {
      // It is of the kind that the first of them is
      const [found] = ends.flatMap(([id, port]) => portsIn(this.node(id))?.[of][port] ?? []);
      // The default is what the box itself says
      if (found) ports[name] = {...found, default: undefined};
    }
    return ports;
  }
  get inputs() {
    return this._ports('ins', 'inputs');
  }
  get outputs() {
    return this._ports('outs', 'outputs');
  }
  retained(name) {
    for (const [id, port] of this.ends.outs[name] ?? []) {
      const value = this.node(id)?.retained?.(port);
      if (value !== undefined) return value;
    }
  }

  // The first picture on its lid is that of the box: to save it, or show it in a window
  get picture() {
    const nodes = this.graph?.querySelectorAll('[lid]') ?? [];
    return [...nodes].find((node) => node.canvas && node.closest('mm-graph') === this.graph);
  }
  get canvas() {
    return this.picture?.canvas;
  }
  get saveImage() {
    return this.picture && (() => this.picture.saveImage());
  }
  get popout() {
    return this.picture && (() => this.picture.popout());
  }

  // Names of our inputs that are this port of a node inside
  _names(node, port) {
    return Object.entries(this.ends.ins)
      .filter(([, ends]) => ends.some(([id, name]) => (!port || name === port) && this.node(id) === node))
      .map(([name]) => name);
  }

  // --- what happens inside

  _ready(node) {
    const names = this._names(node);
    for (const name of names) {
      const ends = this.ends.ins[name].filter(([id]) => this.node(id) === node);
      for (const end of ends) {
        const key = end.join(' ');
        const text = this.getAttribute(kebab(name));
        if (node.values?.[end[1]] !== undefined) this.values[name] = node.values[end[1]];
        if (this._waiting.has(key)) {
          const [value, wire] = this._waiting.get(key);
          this._waiting.delete(key);
          this._to([end], () => this.receive(name, value, wire));
        } else if (text !== null && this.inputs[name])
          this._to([end], () => this._receiveAttribute(name, text));
      }
    }
    const isOut = Object.values(this.ends.outs).some((ends) => ends.some(([id]) => this.node(id) === node));
    if (names.length || isOut) this.dispatchEvent(new CustomEvent('mm-ports', {bubbles: true}));
  }

  _heard(node, {name: port, value}) {
    for (const name of this._names(node, port)) {
      this.values[name] = value;
      this._notify(name, value);
    }
  }

  // What someone sets on the lid is kept on the box, if there is a port for it
  _kept(node, {name: port}) {
    for (const name of this._names(node, port)) this.persist(name, node.values[port]);
  }

  // --- values in

  _applyInitialValues() {
    const early = this._early ?? [];
    this._early = null;
    for (const {name, value, wire} of early) this.receive(name, value, wire);
  }

  // What is received during `run` goes to these ends only
  _to(ends, run) {
    this._only = ends;
    run();
    this._only = null;
  }

  receive(name, value, wire) {
    if (!this._isSetUp) return super.receive(name, value, wire);
    const ends = this._only ?? this.ends.ins[name] ?? [];
    // What this sets off may come back here, and is for all again
    this._only = null;
    for (const end of ends) this._pass(name, end, value, wire);
  }
  _pass(name, end, value, wire) {
    const node = this.node(end[0]);
    const port = portsIn(node)?.inputs[end[1]];
    if (!port) return void this._waiting.set(end.join(' '), [value, wire]);
    if (!isBang(port) && port.kind === 'field') {
      value = coerce(port.type, value);
      if (value === undefined) return;
      if (this._equations[name]) value = this._equations[name].evaluate({x: value});
    }
    deliver(node, port, value, wire);
    if (!node.receive) this._heard(node, {name: end[1], value});
  }

  unplugged(name) {
    for (const [id, port] of this.ends.ins[name] ?? []) this.node(id)?.unplugged?.(port);
  }
  wireRemoved(name, wire) {
    for (const [id, port] of this.ends.ins[name] ?? []) this.node(id)?.wireRemoved?.(port, wire);
  }

  attributeChangedCallback(attribute, before, after) {
    if (!this._isSetUp || this._reflecting) return;
    const name = Object.keys(this.ends.ins).find((item) => kebab(item) === attribute);
    if (!name || !this.inputs[name]) return;
    if (after !== null) return this._receiveAttribute(name, after);
    // Back to what the box itself says
    delete this._equations[name];
    for (const end of this.ends.ins[name]) {
      const node = this.node(end[0]);
      const value = node?.getAttribute(kebab(end[1])) ?? node?.inputs?.[end[1]]?.default;
      if (value !== undefined) this._to([end], () => this.receive(name, value));
    }
  }
}

const endsOf = (ports = {}) =>
  Object.fromEntries(
    Object.entries(ports).map(([name, paths]) => [
      name,
      paths.split(' ').map((path) => {
        const at = path.lastIndexOf('.');
        return [path.slice(0, at), path.slice(at + 1)];
      }),
    ])
  );

/** The class of the element with this id, in markup. */
const classIn = (html, id) => {
  // A name in a box has letters, digits, - and _ only
  const [, tag] = html.match(new RegExp(`<([a-z][\\w-]*)(?=\\s)[^>]*?\\sid="${id}"`)) ?? [];
  return tag && customElements.get(tag);
};

export function defineBox(tag, {title = tag, description = '', ins = {}, outs = {}, css = '', html}) {
  const ends = {ins: endsOf(ins), outs: endsOf(outs)};
  const typed = (side, of) =>
    Object.fromEntries(
      Object.entries(ends[side]).map(([name, [[id, port]]]) => [
        name,
        {...(classIn(html, id)?.[of]?.[port] ?? {type: 'all'}), default: undefined},
      ])
    );
  class Box extends MmBox {
    static info = {title, description};
    static ends = ends;
    static inputs = typed('ins', 'inputs');
    static outputs = typed('outs', 'outputs');
    /** What it was made of, for whoever wants to look inside. */
    static source = {title, ins, outs, css, html};
  }
  Box.define(tag);
  return Box;
}

/** Those of a saved page; a box that another uses comes before it. */
export function defineBoxes(page) {
  for (const template of page.querySelectorAll('template[data-box]')) {
    const {box, title, description, ports = ''} = template.dataset;
    const sides = {in: {}, out: {}};
    for (const text of ports.split(' ').filter(Boolean)) {
      const [side, node, port, label] = text.split(':');
      const name = label ? decodeURIComponent(label) : port;
      sides[side][name] = [sides[side][name], `${node}.${port}`].filter(Boolean).join(' ');
    }
    const inside = template.cloneNode(true);
    const style = inside.content.querySelector('style');
    style?.remove();
    const css = style?.textContent.replace(/^\s*@scope\s*\{([\s\S]*)\}\s*$/, '$1') ?? '';
    const html = inside.innerHTML;
    if (!customElements.get(box))
      defineBox(box, {title, description, ins: sides.in, outs: sides.out, css, html});
  }
}
