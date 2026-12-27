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
  // Name → [id of a node inside, its port]
  static ends = {ins: {}, outs: {}};
  static css = `
    .mm-box { display: flex; flex-direction: column; gap: 12px; }
    mm-graph.mm-inside.mm-inside { display: contents; }
  `;
  get ends() {
    return this.constructor.ends;
  }

  // Fills this.graph; an editor does so by itself
  fill() {
    this.graph.append(this.constructor.inside.content.cloneNode(true));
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
    this.listen();
    this.append(this.graph);
    this.fill();
  }

  // Outputs: again when their names change
  listen() {
    this._heardOn?.abort();
    this._heardOn = new AbortController();
    const options = {capture: true, signal: this._heardOn.signal};
    for (const [name, [id, port]] of Object.entries(this.ends.outs)) {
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
  }

  node(id) {
    return this.graph?.node(id) ?? null;
  }

  _ports(side, of) {
    const ports = {};
    for (const [name, [id, port]] of Object.entries(this.ends[side])) {
      const found = portsIn(this.node(id))?.[of][port];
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
    const [id, port] = this.ends.outs[name] ?? [];
    return this.node(id)?.retained?.(port);
  }

  // Names of our inputs that are this port of a node inside
  _names(node, port) {
    return Object.entries(this.ends.ins)
      .filter(([, [id, name]]) => (!port || name === port) && this.node(id) === node)
      .map(([name]) => name);
  }

  // --- what happens inside

  _ready(node) {
    const names = this._names(node);
    for (const name of names) {
      const [, port] = this.ends.ins[name];
      if (node.values?.[port] !== undefined) this.values[name] = node.values[port];
      const text = this.getAttribute(kebab(name));
      if (this._waiting.has(name)) {
        const [value, wire] = this._waiting.get(name);
        this._waiting.delete(name);
        this.receive(name, value, wire);
      } else if (text !== null && this.inputs[name]) this._receiveAttribute(name, text);
    }
    const isOut = Object.values(this.ends.outs).some(([id]) => this.node(id) === node);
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

  receive(name, value, wire) {
    if (!this._isSetUp) return super.receive(name, value, wire);
    const end = this.ends.ins[name];
    if (!end) return;
    const node = this.node(end[0]);
    const port = portsIn(node)?.inputs[end[1]];
    if (!port) return void this._waiting.set(name, [value, wire]);
    if (!isBang(port) && port.kind === 'field') {
      value = coerce(port.type, value);
      if (value === undefined) return;
      if (this._equations[name]) value = this._equations[name].evaluate({x: value});
    }
    deliver(node, port, value, wire);
    if (!node.receive) this._heard(node, {name: end[1], value});
  }

  unplugged(name) {
    const [id, port] = this.ends.ins[name] ?? [];
    this.node(id)?.unplugged?.(port);
  }
  wireRemoved(name, wire) {
    const [id, port] = this.ends.ins[name] ?? [];
    this.node(id)?.wireRemoved?.(port, wire);
  }

  attributeChangedCallback(attribute, before, after) {
    if (!this._isSetUp || this._reflecting) return;
    const name = Object.keys(this.ends.ins).find((item) => kebab(item) === attribute);
    if (!name || !this.inputs[name]) return;
    if (after !== null) return this._receiveAttribute(name, after);
    // Back to what the box itself says
    delete this._equations[name];
    const [id, port] = this.ends.ins[name];
    const node = this.node(id);
    const text = node.getAttribute(kebab(port));
    if (text !== null) this.receive(name, text);
    else if (node.inputs?.[port]?.default !== undefined) this.receive(name, node.inputs[port].default);
  }
}

const endsOf = (ports = {}) =>
  Object.fromEntries(
    Object.entries(ports).map(([name, path]) => {
      const at = path.lastIndexOf('.');
      return [name, [path.slice(0, at), path.slice(at + 1)]];
    })
  );

export function defineBox(tag, {title = tag, description = '', ins, outs, css = '', html}) {
  const inside = document.createElement('template');
  if (typeof html === 'string') inside.innerHTML = html;
  else inside.content.append(html.cloneNode(true));
  const ends = {ins: endsOf(ins), outs: endsOf(outs)};
  const portOf = (side, of, name) => {
    const [id, port] = ends[side][name];
    const node = inside.content.querySelector('#' + CSS.escape(id));
    const kind = node && customElements.get(node.localName);
    return kind?.[of]?.[port] ?? {type: 'all'};
  };
  const typed = (side, of) =>
    Object.fromEntries(
      Object.keys(ends[side]).map((name) => [name, {...portOf(side, of, name), default: undefined}])
    );

  class Box extends MmBox {
    static info = {title, description};
    static ends = ends;
    static inside = inside;
    static inputs = typed('ins', 'inputs');
    static outputs = typed('outs', 'outputs');
  }
  Box.define(tag);
  if (css.trim()) {
    const style = document.createElement('style');
    style.textContent = `@scope (${tag}) {\n${css}\n}`;
    document.head.append(style);
  }
  return Box;
}

/** Those of a saved page; a box that another uses comes before it. */
export function defineBoxes(page) {
  for (const template of page.querySelectorAll('template[data-box]')) {
    const {box, title, description, ports = ''} = template.dataset;
    const sides = {in: {}, out: {}};
    for (const text of ports.split(' ').filter(Boolean)) {
      const [side, node, port, label] = text.split(':');
      sides[side][label ? decodeURIComponent(label) : port] = `${node}.${port}`;
    }
    const html = template.content.cloneNode(true);
    const style = html.querySelector('style');
    style?.remove();
    const css = style?.textContent.replace(/^\s*@scope\s*\{([\s\S]*)\}\s*$/, '$1') ?? '';
    if (!customElements.get(box))
      defineBox(box, {title, description, ins: sides.in, outs: sides.out, css, html});
  }
}
