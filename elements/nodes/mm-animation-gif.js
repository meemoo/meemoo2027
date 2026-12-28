import {MmElement} from '../mm-element.js';
import {workerFrom} from '../lib/worker.js';
import {gifParts} from '../vendor/gif.js';

// Runs in the worker, which is given the parts of the GIF encoder
function gifWorker(GifWriter, lzwStream, NeuQuant, encodeGif) {
  self.onmessage = ({data}) => {
    const bytes = encodeGif(data, (done) => self.postMessage({done}));
    let binary = '';
    for (let i = 0; i < bytes.length; i += 32768) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    }
    self.postMessage({url: 'data:image/gif;base64,' + btoa(binary)});
  };
}

export class MmAnimationGif extends MmElement {
  static info = {title: 'gif', author: 'meemoo', description: 'makes a GIF of an animation'};
  static inputs = {
    animation: {type: 'animation', description: 'what to make it of; pingpong adds the way back'},
    send: {type: 'bang', description: 'encodes and sends gif as data url'},
  };
  static outputs = {gif: {type: 'data:image/gif', description: 'completed gif as dataurl'}};
  static css = `
    mm-animation-gif { display: block; }
    mm-animation-gif progress { width: 100%; }
  `;

  // For CSS: the attribute "busy" while it encodes, "empty" while there is nothing to make it of
  setup() {
    this.toggleAttribute('empty', true);
    this.ui = this.render(`
      <progress data-ref="progress" max="1" hidden></progress>
      <div class="mm-info" data-ref="status" role="status"></div>`);
  }

  disconnected() {
    this.stopEncoder();
  }

  onAnimation({length}) {
    this.toggleAttribute('empty', !length);
  }

  onSend() {
    const {animation} = this.values;
    if (!animation?.length || this.encoder) return;
    const {width, height, frames, fps, pingpong} = animation;
    const images = frames.map((frame) => frame.getContext('2d').getImageData(0, 0, width, height));
    if (pingpong) images.push(...images.slice(1, -1).reverse());

    this.showEncoding(true, 'Setting up GIF...');
    const {progress, status} = this.ui;
    progress.value = 0;
    const started = performance.now();
    this.encoder = workerFrom(gifWorker, ...gifParts);
    this.encoder.onmessage = ({data}) => {
      if (data.url) {
        const seconds = Math.round((performance.now() - started) / 100) / 10;
        this.stopEncoder(`${images.length} frames encoded in ${seconds}s`);
        this.emit('gif', data.url);
      } else {
        progress.value = data.done;
        status.textContent = `GIF ${Math.round(data.done * 100)}% encoded...`;
      }
    };
    this.encoder.onerror = () => this.stopEncoder('GIF encoding error :-(');
    this.encoder.postMessage({frames: images, delay: fps > 0 ? 1000 / fps : 0});
  }

  stopEncoder(text = '') {
    this.encoder?.terminate();
    this.encoder = null;
    this.showEncoding(false, text);
  }

  showEncoding(busy, text) {
    this.toggleAttribute('busy', busy);
    this.ui.progress.hidden = !busy;
    this.ui.status.textContent = text;
  }
}
MmAnimationGif.define('mm-animation-gif');
