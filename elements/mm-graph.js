// <mm-graph>, <mm-group> and <mm-wire>: the wiring runtime. The editor and
// every exported page run this same file.
//
//   <mm-graph>
//     <mm-ui-hslider id="size" value="40"></mm-ui-hslider>
//     <mm-image-circle id="dot"></mm-image-circle>
//     <mm-wire from="size" out="value" to="dot" in="r"></mm-wire>
//   </mm-graph>
//
// A wire finds its ends by id inside its own graph. With an end missing it
// waits ("pending"); it connects by itself once that element is ready.
//
// Elements flow like any markup. With <mm-graph layout="canvas"> they go to
// their data-at="x,y", in their data-size="w,h", if the window has room for
// that; on a phone they stay a list, in the order of the markup.
import {addStyles} from './mm-element.js';
import {portsOf, outputValue, deliver} from './lib/ports.js';

const css = `
mm-graph { display: block; position: relative; }
mm-wire { display: none; }
mm-group { display: contents; }
mm-group[collapsed] { display: none; }
mm-graph[layout="canvas"] { display: flex; flex-direction: column; gap: 12px; padding: 12px; }
mm-graph[layout="canvas"] [data-size] {
  box-sizing: border-box; overflow: auto; flex: none; width: 100%; height: var(--mm-h);
}
mm-graph[layout="canvas"].mm-roomy {
  padding: 0; min-width: var(--mm-w); min-height: var(--mm-h);
}
mm-graph.mm-roomy [data-at] {
  position: absolute; left: var(--mm-x); top: var(--mm-y); width: var(--mm-w);
}
`;

export class MmGraph extends HTMLElement {
  constructor() {
    super();
    const wake = (event) => {
      for (const wire of this.querySelectorAll('mm-wire')) {
        if (wire.graph === this) wire.wake(event.target);
      }
    };
    this.addEventListener('mm-ready', wake);
    this.addEventListener('mm-ports', wake);
  }

  connectedCallback() {
    addStyles(css);
    if (this.getAttribute('layout') === 'canvas') this.place();
  }

  disconnectedCallback() {
    this._room?.abort();
  }

  // Hands the places in the markup to the CSS above.
  place() {
    const read = (element, name) => (element.getAttribute(name) ?? '').split(',').map((n) => Number(n) || 0);
    const set = (element, values) => {
      for (const [name, value] of Object.entries(values))
        element.style.setProperty(`--mm-${name}`, value + 'px');
    };
    let [right, bottom] = [0, 0];
    for (const element of this.querySelectorAll('[data-at]')) {
      const [x, y = 0] = read(element, 'data-at');
      const [w, h = 0] = read(element, 'data-size');
      set(element, {x, y, w, h});
      if (element.closest('mm-group[collapsed]')) continue;
      right = Math.max(right, x + w);
      bottom = Math.max(bottom, y + h);
    }
    set(this, {w: right + 20, h: bottom + 20});
    const room = matchMedia(`(min-width: ${Math.min(601, right)}px)`);
    const show = () => this.classList.toggle('mm-roomy', room.matches);
    this._room?.abort();
    this._room = new AbortController();
    room.addEventListener('change', show, {signal: this._room.signal});
    show();
  }

  // The element with this id, ignoring graphs nested inside this one.
  node(id) {
    for (const element of this.querySelectorAll('#' + CSS.escape(id))) {
      if (element.closest('mm-graph') === this) return element;
    }
    return null;
  }
}

// Only holds elements together. Collapsed, its nodes are hidden but keep
// running, so a page can show its controls and hide its machinery.
export class MmGroup extends HTMLElement {
  get collapsed() {
    return this.hasAttribute('collapsed');
  }
  set collapsed(value) {
    this.toggleAttribute('collapsed', Boolean(value));
  }
}

const ends = ['from', 'out', 'to', 'in'];

export class MmWire extends HTMLElement {
  static observedAttributes = [...ends, 'disabled'];

  constructor() {
    super();
    this.status = 'disconnected'; // pending, connected, disconnected, error
    this.reason = '';
    this.error = null;
    this.source = null;
    this.target = null;
    this._input = null;
    this._abort = null;
    this._delivering = false;
  }

  get graph() {
    return this.closest('mm-graph');
  }

  connectedCallback() {
    this.connect();
  }

  disconnectedCallback() {
    this._disconnect();
    this._setStatus('disconnected', 'detached');
  }

  attributeChangedCallback(name, before, after) {
    if (this.isConnected && before !== after) this._schedule();
  }

  // Several attributes often change together: connect once.
  _schedule() {
    if (this._scheduled) return;
    this._scheduled = true;
    queueMicrotask(() => {
      this._scheduled = false;
      if (this.isConnected) this.connect();
    });
  }

  // Called by the graph when an element appears or its ports change.
  wake(element) {
    const {id} = element;
    if (id !== this.getAttribute('from') && id !== this.getAttribute('to')) return;
    const stale =
      (id === this.getAttribute('from') && this.source !== element) ||
      (id === this.getAttribute('to') && this.target !== element);
    if (this.status !== 'connected' || stale) this.connect();
  }

  _setStatus(status, reason = '', error = null) {
    if (status === this.status && reason === this.reason && error === this.error) return;
    Object.assign(this, {status, reason, error});
    this.dispatchEvent(new CustomEvent('wire-status', {detail: {status, reason, error}}));
  }

  _disconnect() {
    this._abort?.abort();
    this._abort = null;
    const {target, _input: input} = this;
    this.source = this.target = this._input = null;
    if (!target || !input) return;
    inputCount(target, input, -1);
    target.wireRemoved?.(input, this);
    // Tell the node only when nothing feeds this input any more
    if (!inputCount(target, input, 0)) target.unplugged?.(input);
  }

  async connect() {
    this._disconnect();
    const {signal} = (this._abort = new AbortController());
    if (this.hasAttribute('disabled')) return this._setStatus('disconnected', 'disabled');
    const [from, out, to, into] = ends.map((name) => this.getAttribute(name));
    if (!from || !out || !to || !into) return this._setStatus('pending', 'incomplete');

    const find = (id) =>
      this.graph ? this.graph.node(id) : this.getRootNode().querySelector('#' + CSS.escape(id));
    const source = (this.source = find(from));
    const target = (this.target = find(to));
    if (!source || !target) return this._setStatus('pending', 'awaiting-endpoint');

    try {
      for (const element of [source, target]) {
        const tag = element.localName;
        if (tag.includes('-') && !customElements.get(tag)) {
          this._setStatus('pending', 'awaiting-definition');
          await customElements.whenDefined(tag);
          if (signal.aborted) return;
        }
      }
      let sourcePorts = portsOf(source);
      let targetPorts = portsOf(target);
      if (sourcePorts.then || targetPorts.then) {
        [sourcePorts, targetPorts] = await Promise.all([sourcePorts, targetPorts]);
        if (signal.aborted) return;
      }
      const output = sourcePorts.outputs[out];
      const input = targetPorts.inputs[into];
      if (!output || !input) {
        const missing = output ? `input "${into}" on #${to}` : `output "${out}" on #${from}`;
        // Some nodes learn their ports later, and then fire mm-ports
        const waits = (output ? target : source).hasAttribute('late-ports');
        if (waits) return this._setStatus('pending', 'awaiting-port');
        throw new Error(`There is no ${missing}`);
      }

      const send = (value) => {
        if (signal.aborted) return;
        // Coming back to a wire that is still delivering: a feedback loop.
        // Continue in a later task, so the page stays responsive.
        if (this._delivering) {
          setTimeout(() => send(value));
          return;
        }
        this._delivering = true;
        try {
          const result = deliver(target, input, value, this);
          if (result?.catch) result.catch(fail);
          this.dispatchEvent(new CustomEvent('wire-value', {detail: value}));
        } catch (error) {
          fail(error);
        } finally {
          this._delivering = false;
        }
      };
      const fail = (error) => {
        if (signal.aborted) return;
        this._disconnect();
        this._setStatus('error', 'delivery-failed', error);
      };
      source.addEventListener(
        out,
        (event) => {
          // Clicks and inputs inside a node bubble up through it: not ours
          if (
            output.native ||
            (event.target === source && 'detail' in event && event instanceof CustomEvent)
          ) {
            send(outputValue(source, output, event));
          }
        },
        {signal}
      );
      this._input = into;
      inputCount(target, into, 1);
      this._setStatus('connected');
      const greeting = output.kind === 'state' ? source[output.property] : source.retained?.(out);
      if (greeting !== undefined) send(greeting);
    } catch (error) {
      if (signal.aborted) return;
      this._abort.abort();
      this._setStatus('error', 'invalid-connection', error);
    }
  }
}

const counts = new WeakMap();
function inputCount(element, input, change) {
  if (!counts.has(element)) counts.set(element, {});
  const inputs = counts.get(element);
  inputs[input] = (inputs[input] || 0) + change;
  return inputs[input];
}

for (const name of ends) {
  Object.defineProperty(MmWire.prototype, name, {
    get() {
      return this.getAttribute(name);
    },
    set(value) {
      if (value === null || value === undefined) this.removeAttribute(name);
      else this.setAttribute(name, value);
    },
  });
}

if (!customElements.get('mm-graph')) {
  customElements.define('mm-graph', MmGraph);
  customElements.define('mm-group', MmGroup);
  customElements.define('mm-wire', MmWire);
}
