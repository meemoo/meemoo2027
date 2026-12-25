import {MmElement} from '../mm-element.js';
import {baseType, coerce} from '../lib/types.js';
import {copyImage, createCanvas, isImage} from '../lib/image.js';

let frames = 0;

// The modules of 2012, some of which are cameras. No other site gets one.
const cameraSite = 'https://forresto.github.io';

// Hosts an iframe module: a web page that declares its ports and talks with
// postMessage.
export class MmIframe extends MmElement {
  static info = {title: 'iframe', author: 'meemoo', description: 'runs a module that is its own web page'};
  static state = {src: {type: 'string'}, state: {type: 'json'}};
  static css = `
    mm-iframe { display: block; min-height: 150px; }
    mm-iframe iframe { display: block; width: 100%; height: 100%; border: 0; }
  `;

  setup() {
    this.setAttribute('late-ports', '');
    this.frame = this.render(`
      <iframe data-ref="frame"></iframe>`).frame;
    this.frame.addEventListener('load', () => {
      // Not every module says stateReady
      clearTimeout(this.timer);
      if (this.frame.getAttribute('src')) this.timer = setTimeout(() => this.start(), 500);
    });
    this.listener = (event) => {
      if (event.source !== this.frame.contentWindow || !event.data) return;
      for (const [key, data] of Object.entries(event.data)) this.hear(key, data);
    };
    // What wires delivered, to post when the module is (or again becomes) ready
    this.latest = {};
    this.defaults = {};
    this.canvases = {};
  }

  connected() {
    window.addEventListener('message', this.listener);
  }

  disconnected() {
    window.removeEventListener('message', this.listener);
    clearTimeout(this.timer);
    this.ready = false;
  }

  onSrc(src) {
    // A javascript: address would run as this page, and apps come from anyone
    const {protocol, origin} = new URL(src, document.baseURI);
    if (!/^(https?|file):$/.test(protocol)) return;
    if (src === this.frame.getAttribute('src')) return;
    this.ready = false;
    // A page of this very site would not be kept apart by a sandbox with its origin
    const rights = origin === location.origin ? '' : ' allow-same-origin';
    this.frame.setAttribute('sandbox', `allow-scripts allow-forms allow-popups allow-downloads${rights}`);
    if (origin === cameraSite) this.frame.allow = 'camera; microphone';
    else this.frame.removeAttribute('allow');
    this.frame.title = src;
    // Modules read their node id from window.name, in this format
    this.frame.name ||= `frame_${this.id}_${frames++}${Math.random().toString(36).slice(2, 7)}_through`;
    this.frame.src = src;
  }

  onState() {}

  // The module's ports are not declared here, so their values are handled here
  receive(name, value, wire) {
    if (Object.hasOwn(MmIframe.state, name)) return super.receive(name, value);
    const port = this.inputs[name];
    if (!port) return;
    if (baseType(port.type) === 'bang') {
      this._notify(name, true);
      if (this.ready) this.post(name, value ?? '!');
      return;
    }
    const next = coerce(port.type, value);
    if (next === undefined) return;
    this.values[name] = this.latest[name] = next;
    this._notify(name, next);
    // Without a wire, the value was set by hand: save it
    if (typeof next !== 'object' && !wire) this.save({[name]: next});
    if (this.ready) this.post(name, next);
  }

  // An editor keeping a value for one of the module's ports
  persist(name, value) {
    if (Object.hasOwn(MmIframe.state, name)) return super.persist(name, value);
    this.values[name] = this.latest[name] = value;
    this.save({[name]: value});
    if (this.ready) this.post(name, value);
  }

  reload() {
    const src = this.frame.getAttribute('src');
    if (!src) return;
    this.ready = false;
    this.frame.src = src;
  }

  // The module's own values, saved with the app
  get saved() {
    return this.values.state || {};
  }

  save(changes) {
    this.persist('state', {...this.saved, ...changes});
  }

  // A message from the module
  hear(key, data) {
    switch (key) {
      case 'info':
        this.instanceInfo = data;
        this.dispatchEvent(new CustomEvent('mm-info', {detail: data}));
        break;
      case 'addInput': {
        const {name, type = 'all'} = data;
        if (data.default !== undefined && data.default !== '') this.defaults[name] = data.default;
        this.setPorts({inputs: {[name]: {...data, type}}});
        break;
      }
      case 'addOutput': {
        const {name, type = 'all'} = data;
        this.setPorts({outputs: {[name]: {...data, type, retain: baseType(type) !== 'bang'}}});
        break;
      }
      case 'stateReady':
        this.ready = false;
        this.start();
        break;
      case 'set':
        this.save(data);
        break;
      case 'message':
        this.emit(data.output, this.asValue(data.output, data.value));
    }
  }

  // Pixels from the module become a canvas, one per output
  asValue(output, value) {
    if (!(value instanceof ImageData)) return value;
    const canvas = (this.canvases[output] ||= createCanvas());
    canvas.width = value.width;
    canvas.height = value.height;
    canvas.getContext('2d').putImageData(value, 0, 0);
    return canvas;
  }

  // Tell the module what it missed
  start() {
    clearTimeout(this.timer);
    if (this.ready) return;
    this.ready = true;
    const state = {...this.defaults, ...this.saved};
    if (Object.keys(state).length) this.post('setState', state);
    for (const [name, value] of Object.entries(this.latest)) this.post(name, value);
  }

  post(name, value) {
    try {
      if (isImage(value)) {
        const canvas = copyImage(value);
        value = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      }
      this.frame.contentWindow.postMessage({[name]: value}, '*');
    } catch {
      // An empty or tainted image, or a value that can't be copied
    }
  }
}
MmIframe.define('mm-iframe');
