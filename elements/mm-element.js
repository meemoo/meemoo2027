// The base class of every <mm-*> node. No dependencies, no build step.
//
// A node declares its ports as data; this class turns them into attributes
// (kebab-case strings), properties (camelCase, typed) and CustomEvents:
//
//   class MmThing extends MmElement {
//     static info = {title: 'thing', description: '…'};
//     static inputs = {
//       size: {type: 'int', default: 10, min: 0, max: 100},
//       send: {type: 'bang'},
//     };
//     static outputs = {image: {type: 'image', retain: true}};
//     setup() {}          // once, before the first value arrives
//     onSize(value, wire) {} // optional: handle an input as it arrives
//     onSend() {}         // bangs always need a handler
//     update(time) {}     // next frame after an input without a handler changed
//     tick(time) {}       // optional: every frame while connected
//     connected() {}      // every time it enters the page
//     disconnected() {}   // every time it leaves: stop timers, cameras, sound
//     unplugged(name) {}  // the last wire into an input was removed
//     wireRemoved(name, wire) {} // any wire into an input was removed
//   }
//   MmThing.define('mm-thing');
//
// `static ui = false`: it has nothing to show, so in the editor it is only its ports.
// `lines: true` on a string input: it usually has several lines, so enter adds one.
//
// Rules a node can rely on, and must keep:
// - Images arrive as live canvases, videos or images. They are borrowed: copy
//   before you change or keep one.
// - emit() delivers synchronously; <mm-wire> breaks feedback loops.
// - Rendering goes into light DOM (this.append…), so pages can style it.
import {parseExpression} from './lib/expression.js';
import {baseType, coerce, isNumeric, kebab, serialize} from './lib/types.js';

// One animation loop for the whole page, running only while it has work.
const ticker = {
  pending: new Set(),
  ticking: new Set(),
  frame: 0,
  request() {
    this.frame ||= requestAnimationFrame((time) => this.run(time));
  },
  run(time) {
    this.frame = 0;
    const pending = [...this.pending];
    this.pending.clear();
    for (const element of pending) {
      if (element.isConnected) guard(element, () => element.update(time));
    }
    for (const element of [...this.ticking]) {
      guard(element, () => element.tick(time));
    }
    if (this.pending.size || this.ticking.size) this.request();
  },
};

// One broken node must not stop the others.
function guard(element, run) {
  try {
    run();
  } catch (error) {
    console.error(`<${element.localName} id="${element.id}">`, error);
    element.dispatchEvent(new CustomEvent('mm-error', {detail: error}));
  }
}

const styled = new Set();
/** Adds CSS once, in a layer: whatever else a page or theme says wins over it. */
export function addStyles(css) {
  if (!css || styled.has(css)) return;
  styled.add(css);
  const style = document.createElement('style');
  style.textContent = `@layer mm {${css}}`;
  document.head.prepend(style);
}

const handlerOf = (name) => 'on' + name[0].toUpperCase() + name.slice(1);

export class MmElement extends HTMLElement {
  static info = {title: 'node', description: ''};
  static inputs = {};
  static outputs = {};
  // Saved like inputs, but without a port: {layers: {type: 'json'}}
  static state = {};
  static css = '';

  static define(tag) {
    for (const [name, port] of Object.entries(this.inputs)) {
      if (Object.hasOwn(this.prototype, name)) continue;
      Object.defineProperty(
        this.prototype,
        name,
        baseType(port.type) === 'bang'
          ? {
              configurable: true,
              value() {
                this.receive(name);
              },
            }
          : {
              configurable: true,
              get() {
                return this.values[name];
              },
              set(value) {
                this.receive(name, value);
              },
            }
      );
    }
    for (const name of Object.keys(this.state)) {
      Object.defineProperty(this.prototype, name, {
        configurable: true,
        get() {
          return this.values[name];
        },
        set(value) {
          this.receive(name, value);
        },
      });
    }
    if (!customElements.get(tag)) customElements.define(tag, this);
  }

  static get observedAttributes() {
    this._byAttribute = {};
    for (const [name, port] of Object.entries({...this.inputs, ...this.state})) {
      if (baseType(port.type) !== 'bang') this._byAttribute[kebab(name)] = name;
    }
    return Object.keys(this._byAttribute);
  }

  // Custom Elements Manifest shape, shared with meemoo-elements.
  static mmManifest() {
    const members = Object.entries(this.inputs).map(([name, port]) =>
      baseType(port.type) === 'bang'
        ? {kind: 'method', name, description: port.description}
        : {
            kind: 'field',
            name,
            description: port.description,
            default: port.default === undefined ? undefined : String(port.default),
            type: {text: port.type},
            mm: port,
          }
    );
    const events = Object.entries(this.outputs).map(([name, port]) => ({
      name,
      description: port.description,
      type: {text: `CustomEvent<${port.type}>`},
      mm: {...port, kind: baseType(port.type) === 'bang' ? 'signal' : 'message'},
    }));
    return {kind: 'class', customElement: true, name: this.name, members, events};
  }

  constructor() {
    super();
    this.values = {};
    this._equations = {};
    this._retained = {};
    this._isSetUp = false;
  }

  // Nodes with ports that are only known at run time replace these.
  get inputs() {
    return this._inputs || this.constructor.inputs;
  }
  get outputs() {
    return this._outputs || this.constructor.outputs;
  }

  setPorts({inputs, outputs}) {
    this._inputs = {...this.inputs, ...inputs};
    this._outputs = {...this.outputs, ...outputs};
    this.dispatchEvent(new CustomEvent('mm-ports', {bubbles: true}));
  }

  // --- life cycle

  setup() {}
  connected() {}
  disconnected() {}
  update() {}

  // Every wire that leaves an input, for nodes that treat wires separately.
  wireRemoved() {}

  // The last wire left. An image goes away with it; other values stay.
  unplugged(name) {
    if (baseType(this.inputs[name]?.type) !== 'image') return;
    delete this.values[name];
    this.requestUpdate();
  }

  connectedCallback() {
    if (!this._isSetUp) {
      this._isSetUp = true;
      for (let c = this.constructor; c && c !== MmElement; c = Object.getPrototypeOf(c)) {
        if (Object.hasOwn(c, 'css')) addStyles(c.css);
      }
      guard(this, () => this.setup());
      this._applyInitialValues();
    }
    guard(this, () => this.connected());
    if (this.tick) {
      ticker.ticking.add(this);
      ticker.request();
    }
    this.requestUpdate();
    this.dispatchEvent(new CustomEvent('mm-ready', {bubbles: true}));
  }

  disconnectedCallback() {
    ticker.ticking.delete(this);
    ticker.pending.delete(this);
    guard(this, () => this.disconnected());
  }

  // Moved with moveBefore(): it never left the page, so nothing stops or starts.
  connectedMoveCallback() {}

  requestUpdate() {
    ticker.pending.add(this);
    ticker.request();
  }

  _applyInitialValues() {
    const {inputs, state} = this.constructor;
    const early = this._early || [];
    this._early = null;
    for (const [name, port] of Object.entries({...state, ...inputs})) {
      if (baseType(port.type) === 'bang') continue;
      const attribute = this.getAttribute(kebab(name));
      if (attribute !== null) this._receiveAttribute(name, attribute);
      else if (port.default !== undefined && !early.some((item) => item.name === name)) {
        this.receive(name, port.default);
      }
    }
    // Values that arrived before the element was ready are the newest
    for (const {name, value, wire} of early) this.receive(name, value, wire);
  }

  // --- values in

  attributeChangedCallback(attribute, before, after) {
    if (!this._isSetUp || this._reflecting) return;
    const name = this.constructor._byAttribute[attribute];
    if (after !== null) this._receiveAttribute(name, after);
    else {
      delete this._equations[name];
      const port = this.inputs[name] || this.constructor.state[name];
      if (port.default !== undefined) this.receive(name, port.default);
      else {
        delete this.values[name];
        this.requestUpdate();
      }
    }
  }

  // "=x*100" changes every value that arrives; "=2*21" is just a value
  _receiveAttribute(name, text) {
    const port = this.inputs[name] || this.constructor.state[name];
    delete this._equations[name];
    if (isNumeric(port.type) && text.trim().startsWith('=')) {
      try {
        const equation = parseExpression(text.trim().slice(1));
        if (equation.variables.includes('x')) this._equations[name] = equation;
        else this.receive(name, equation.evaluate({}));
      } catch (error) {
        console.warn(`<${this.localName} id="${this.id}"> ${name}: ${error.message}`);
      }
      return;
    }
    this.receive(name, text);
  }

  // Every value comes through here: wires, attributes, properties, methods.
  // `wire` is the <mm-wire> that brought it, if one did.
  receive(name, value, wire) {
    const port = this.inputs[name] || this.constructor.state[name];
    if (!port) return;
    const handler = handlerOf(name);
    if (baseType(port.type) === 'bang') {
      if (!this._isSetUp) return;
      this._notify(name, true);
      guard(this, () => this[handler]?.(undefined, wire));
      return;
    }
    if (!this._isSetUp) {
      // Keep the last value of each source
      this._early = (this._early || []).filter((item) => item.name !== name || item.wire !== wire);
      this._early.push({name, value, wire});
      return;
    }
    let next = coerce(port.type, value);
    if (next === undefined) return;
    if (this._equations[name]) next = this._equations[name].evaluate({x: next});
    this.values[name] = next;
    this._notify(name, next);
    if (this[handler]) guard(this, () => this[handler](next, wire));
    else this.requestUpdate();
  }

  // Lets an inspector or editor show the values that arrive.
  _notify(name, value) {
    this.dispatchEvent(new CustomEvent('mm-receive', {detail: {name, value}}));
  }

  // --- values out

  emit(name, value) {
    if (this.outputs[name]?.retain) this._retained[name] = value;
    this.dispatchEvent(new CustomEvent(name, {detail: value}));
  }

  // An output declared with `retain: true` greets a new wire with its value.
  retained(name) {
    return this._retained[name];
  }

  // Keep a value the person set inside the node (a moved slider, a ticked
  // box), so that it is saved with the app.
  persist(name, value) {
    const port = this.inputs[name] || this.constructor.state[name];
    this.values[name] = value;
    const text = serialize(port?.type, value);
    this._reflecting = true;
    if (text === null) this.removeAttribute(kebab(name));
    else this.setAttribute(kebab(name), text);
    this._reflecting = false;
    this.dispatchEvent(new CustomEvent('mm-persist', {detail: {name, attribute: kebab(name), text}}));
  }

  // --- helpers

  // Fill the node with markup and return the parts marked with data-ref.
  render(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const refs = {};
    for (const element of template.content.querySelectorAll('[data-ref]')) {
      refs[element.dataset.ref] = element;
    }
    this.append(template.content);
    return refs;
  }

  // Pointer position in the element's own pixels, however it is scaled.
  pointerPosition(event, element = this) {
    const box = element.getBoundingClientRect();
    const width = element.width || element.offsetWidth;
    const height = element.height || element.offsetHeight;
    return {
      x: ((event.clientX - box.left) / box.width) * width,
      y: ((event.clientY - box.top) / box.height) * height,
    };
  }
}
