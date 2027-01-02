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
// The order of wires is that of the markup, whenever each of them connected. From one
// output the first wire hears a value first, and all that this sets off is done before
// the second hears it. Into one input the last wire has the last word at the start.
//
// Elements flow like any markup. <mm-graph layout="lid"> is the lid of an app: it
// and the groups in it show, one below the other, only what has a `lid`
// attribute. The rest runs out of sight. A page's own CSS can arrange it all.
//
// In a page of its own this is the only script it takes: a tag with type="module" and
// src="elements/mm-graph.js", in a folder with all of elements/. What the page has
// loads by itself; see the end of this file.
import {addStyles} from './mm-element.js';
import {portsOf, outputValue, deliver, isBefore} from './lib/ports.js';
import {baseType} from './lib/types.js';

const css = `
mm-graph { display: block; position: relative; }
mm-wire { display: none; }
mm-group { display: contents; }
mm-graph:not([layout="lid"]) mm-group[collapsed] { display: none; }
mm-graph[layout="lid"], mm-graph[layout="lid"] mm-group { display: flex; flex-direction: column; gap: 12px; }
mm-graph[layout="lid"] { padding: 12px; }
mm-graph[layout="lid"] > :not([lid]), mm-graph[layout="lid"] mm-group > :not([lid]) { display: none !important; }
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
  }

  connectedMoveCallback() {}

  // The element with this id, ignoring graphs nested inside this one.
  node(id) {
    for (const element of this.querySelectorAll('#' + CSS.escape(id))) {
      if (element.closest('mm-graph') === this) return element;
    }
    return null;
  }
}

// Only holds elements together, and has a lid of its own.
export class MmGroup extends HTMLElement {
  get collapsed() {
    return this.hasAttribute('collapsed');
  }
  set collapsed(value) {
    this.toggleAttribute('collapsed', Boolean(value));
  }
}

// The connected wires at each output and input: element → "out value" → wires
const connected = new WeakMap();
function wiresAt(element, port, whenNew) {
  if (!connected.has(element)) connected.set(element, new Map());
  const ports = connected.get(element);
  if (!ports.has(port)) {
    ports.set(port, new Set());
    whenNew?.(ports.get(port));
  }
  return ports.get(port);
}
const inOrder = (wires) => [...wires].sort((a, b) => (isBefore(a, b) ? -1 : 1));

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
    this._output = null;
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

  // Its ends are found by id, wherever it is in the graph
  connectedMoveCallback() {}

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
    const {source, target, _output: output, _input: input} = this;
    this.source = this.target = this._output = this._input = null;
    if (!output || !input) return;
    wiresAt(source, `out ${output}`).delete(this);
    const others = wiresAt(target, `in ${input}`);
    others.delete(this);
    target.wireRemoved?.(input, this);
    // Tell the node only when nothing feeds this input any more
    if (!others.size) target.unplugged?.(input);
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
      this._hear = (event) => {
        // Clicks and inputs inside a node bubble up through it: not ours
        if (output.native || (event.target === source && 'detail' in event && event instanceof CustomEvent)) {
          send(outputValue(source, output, event));
        }
      };
      this._greet = () => {
        const greeting = output.kind === 'state' ? source[output.property] : source.retained?.(out);
        if (greeting !== undefined) send(greeting);
        return greeting !== undefined;
      };
      // One listener for all wires of an output, or they would hear it as they connected
      const listeners = wiresAt(source, `out ${out}`, (wires) =>
        source.addEventListener(out, (event) => {
          for (const wire of inOrder(wires)) if (wires.has(wire)) wire._hear(event);
        })
      );
      listeners.add(this);
      const others = wiresAt(target, `in ${into}`);
      others.add(this);
      this._output = out;
      this._input = into;
      this._setStatus('connected');
      // Connected late, as its node was still loading, it goes before those after it all the
      // same: they speak again. Not images, for some nodes count those.
      if (this._greet() && baseType(output.type) !== 'image')
        for (const wire of inOrder(others)) if (others.has(wire) && isBefore(this, wire)) wire._greet();
    } catch (error) {
      if (signal.aborted) return;
      this._abort.abort();
      this._setStatus('error', 'invalid-connection', error);
    }
  }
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
  // An editor, or a page with the code of its elements in it, has no such tag
  const tag = globalThis.document?.querySelector('script[type="module"][src$="/mm-graph.js"]');
  if (tag) loadPage(new URL('.', tag.src).href);
}

/** Loads the elements that are in the page now, from `folder`: nodes/, those written in the app, and boxes. */
async function loadPage(folder) {
  // Not a look, but what the elements are made for
  addStyles('mm-graph, mm-graph * { box-sizing: border-box; }');
  // As tags too. One that fails says so in the console, and the others go on
  const load = (src) =>
    new Promise((done) => {
      const script = document.createElement('script');
      Object.assign(script, {type: 'module', src, onload: done, onerror: done});
      document.head.append(script);
    });
  const asFile = (code) => URL.createObjectURL(new Blob([code], {type: 'text/javascript'}));

  const imports = /^(import\s*(?:\{[^}]*\}\s*from\s*)?)(['"])(\.{1,2}\/[^'"]+)\2/gm;

  // Code in the app is written as if it were in nodes/, and one may import another
  const own = new Map();
  for (const {dataset, textContent} of document.querySelectorAll('script[type="text/mm-source"]'))
    own.set(dataset.tag, textContent);
  const files = new Map();
  const ownFile = (name) => {
    if (!files.has(name)) {
      // Two that import each other can't work, but should not hang the page either
      files.set(name, '');
      const code = own.get(name).replace(imports, (line, start, quote, path) => {
        const other = path.match(/^\.\/([\w-]+)\.js$/)?.[1];
        return start + quote + (own.has(other) ? ownFile(other) : new URL(path, `${folder}nodes/`)) + quote;
      });
      files.set(name, asFile(code));
    }
    return files.get(name);
  };

  // An element of another repository, …/elements/nodes/x-thing.js, is written as if it were in this
  // folder: what it imports of ours is here, so that there is one of each, and the rest is beside it
  const isOther = (address) => /\/elements\/nodes\/[\w-]+\.js$/.test(address) && !address.startsWith(folder);
  const others = new Map();
  const otherFile = (address) => {
    if (!others.has(address)) others.set(address, readOther(address));
    return others.get(address);
  };
  const readOther = async (address) => {
    const answer = await fetch(address);
    if (!answer.ok) throw new Error(`${address}: ${answer.status}`);
    const code = await answer.text();
    const places = new Map();
    await Promise.all(
      [...code.matchAll(imports)].map(async ([, , , path]) => {
        const {href} = new URL(path, address);
        const inside = href.split('/elements/').pop();
        const isOurs = /^(lib\/|nodes\/mm-|mm-)/.test(inside);
        places.set(path, isOurs ? folder + inside : await otherFile(href));
      })
    );
    return asFile(
      code.replace(imports, (line, start, quote, path) => start + quote + places.get(path) + quote)
    );
  };

  const found = new Map();
  const look = (place) => {
    for (const element of place.querySelectorAll('*')) {
      const {localName: name, dataset} = element;
      if (name === 'template') look(element.content);
      if (!name.includes('-') || customElements.get(name)) continue;
      const file = own.has(name) ? ownFile(name) : name.startsWith('mm-') && `${folder}nodes/${name}.js`;
      if (file || dataset.module) found.set(name, file || dataset.module);
    }
  };
  look(document);
  await Promise.all(
    [...found].map(async ([name, file]) => {
      const address = new URL(file, document.baseURI).href;
      if (!isOther(address)) return;
      try {
        found.set(name, await otherFile(address));
      } catch (error) {
        console.error(`Could not load <${name}>`, error);
        found.delete(name);
      }
    })
  );
  // First: it keeps the app as it was written, before the others fill themselves
  const screw = found.get('mm-viewsource');
  if (screw) await load(screw);
  await Promise.all([...new Set(found.values())].filter((file) => file !== screw).map(load));
  // Last: a box is defined once the elements it is made of are there
  if (document.querySelector('template[data-box]'))
    await load(asFile(`import {defineBoxes} from '${folder}mm-box.js';\ndefineBoxes(document);`));
}
