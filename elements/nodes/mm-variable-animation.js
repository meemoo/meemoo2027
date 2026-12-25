import {MmImageElement, copyImage, createCanvas} from '../lib/image.js';
import {workerFrom} from '../lib/worker.js';
import {gifParts} from '../vendor/gif.js';

const fileSize = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)}kb` : `${Math.round((bytes / 1024 / 1024) * 10) / 10}mb`;

// Runs in the worker, which is given the parts of the GIF encoder
function gifWorker(GifWriter, lzwStream, NeuQuant, encodeGif) {
  self.onmessage = ({data}) => {
    const bytes = encodeGif(data, (done) => self.postMessage({done}));
    let binary = '';
    for (let i = 0; i < bytes.length; i += 32768) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    }
    self.postMessage({url: 'data:image/gif;base64,' + btoa(binary), size: bytes.length});
  };
}

export class MmVariableAnimation extends MmImageElement {
  static info = {
    title: 'animation',
    author: 'meemoo',
    description: 'holds a stack of canvases to use as an animation',
  };
  static inputs = {
    push: {type: 'image', description: 'adds image to end of array'},
    length: {type: 'int', description: 'max length of array', min: 0},
    fps: {type: 'float', description: 'frames per second to animate', default: 12},
    pingpong: {type: 'boolean', description: 'loop animation back and forth', default: false},
    play: {type: 'bang', description: 'start the preview animation'},
    pause: {type: 'bang', description: 'stop the preview animation'},
    prev: {type: 'bang', description: 'when paused, show the prev frame'},
    next: {type: 'bang', description: 'when paused, show the next frame'},
    clear: {type: 'bang', description: 'delete all frames in the animation'},
    sendOne: {type: 'int', description: 'sends canvas with this index'},
    sendGif: {type: 'bang', description: 'encodes and sends gif as data url'},
    send: {type: 'bang', description: 'sends animation object'},
  };
  static outputs = {
    image: {type: 'image', description: 'the preview canvas', retain: true},
    animation: {
      type: 'animation',
      description:
        'animation object has width, height, fps, frames (array of canvases), and length (frames.length)',
      retain: true,
    },
    gif: {type: 'data:image/gif', description: 'completed gif as dataurl'},
  };
  static css = `
    mm-variable-animation { display: block; padding: 4px; }
    mm-variable-animation progress { width: 100%; }
    mm-variable-animation figure { margin: 8px 0; }
    mm-variable-animation .mm-export { display: block; max-width: 100%; }
  `;

  setup() {
    this.animation = {width: 0, height: 0, fps: 12, frames: [], length: 0};
    this.index = 0;
    this.playing = false;
    this.reverse = false;
    this.ui = this.render(`
      <div class="mm-info">frame <span data-ref="current">0</span>/<span data-ref="total">0</span></div>
      <div>
        <button type="button" data-ref="play">play</button>
        <button type="button" data-ref="pause">pause</button>
        <button type="button" data-ref="prev">prev</button>
        <button type="button" data-ref="next">next</button>
        <button type="button" data-ref="remove">delete frame</button>
      </div>
      <label><input type="checkbox" data-ref="box"> pingpong (loop back and forth)</label>
      <div>
        <button type="button" data-ref="gif">make gif</button>
        <button type="button" data-ref="sheet">make spritesheet</button>
      </div>
      <progress data-ref="progress" max="1" hidden></progress>
      <div class="mm-info" data-ref="status" role="status"></div>
      <div data-ref="exports"></div>`);
    const {play, pause, prev, next, remove, box, gif, sheet} = this.ui;
    play.addEventListener('click', () => this.onPlay());
    pause.addEventListener('click', () => this.onPause());
    prev.addEventListener('click', () => this.onPrev());
    next.addEventListener('click', () => this.onNext());
    remove.addEventListener('click', () => this.deleteFrame());
    box.addEventListener('change', () => {
      this.persist('pingpong', box.checked);
      this.onPingpong(box.checked);
    });
    gif.addEventListener('click', () => this.makeGif(true));
    sheet.addEventListener('click', () => this.makeSpritesheet());
    this.scrollThroughFrames();
  }

  disconnected() {
    this.stopEncoder();
  }

  onPush(image) {
    const frame = copyImage(image);
    const {animation} = this;
    const {frames} = animation;
    frames.push(frame);
    const max = this.values.length;
    if (max > 0 && frames.length > max) frames.splice(0, frames.length - max);
    animation.width = frame.width;
    animation.height = frame.height;
    this.counted();
    this.resizeCanvas(frame.width, frame.height);
    if (!this.playing) this.show(frames.length - 1);
    this.onSend();
  }

  onLength(max) {
    const {frames} = this.animation;
    if (!(max > 0) || frames.length <= max) return;
    frames.length = max;
    this.counted();
    if (this.index >= max) this.show(max - 1);
  }

  onFps(fps) {
    this.animation.fps = fps;
    this.onSend();
  }

  onPingpong(pingpong) {
    this.ui.box.checked = pingpong;
    if (!pingpong) this.reverse = false;
  }

  onPlay() {
    this.playing = true;
    this.requestUpdate();
  }

  onPause() {
    this.playing = false;
  }

  onPrev() {
    this.onPause();
    const {length} = this.animation;
    this.show(this.index > 0 ? this.index - 1 : length - 1);
  }

  onNext() {
    this.onPause();
    this.show(this.index < this.animation.length - 1 ? this.index + 1 : 0);
  }

  onClear() {
    this.animation.frames = [];
    this.counted();
    this.blank();
  }

  onSendOne(index) {
    this.show(index);
  }

  onSendGif() {
    this.makeGif(false);
  }

  onSend() {
    this.emit('animation', this.animation);
  }

  // Every frame while the preview plays
  update(time) {
    if (!this.playing) return;
    this.requestUpdate();
    const {fps} = this.values;
    if (!(fps > 0) || time - this.lastStep < 1000 / fps) return;
    this.lastStep = time;
    this.step();
  }

  // --- the preview

  show(index) {
    const frame = this.animation.frames[index];
    if (!frame) return;
    this.clearCanvas();
    this.context.drawImage(frame, 0, 0);
    this.index = index;
    this.ui.current.textContent = index + 1;
    this.emit('image', this.canvas);
  }

  step() {
    const last = this.animation.length - 1;
    let index = this.index + (this.reverse ? -1 : 1);
    if (index < 0 || index > last) {
      if (this.values.pingpong) {
        this.reverse = index > last;
        index = this.reverse ? last - 1 : 1;
      } else {
        index = this.reverse ? last : 0;
      }
    }
    this.show(Math.max(0, Math.min(last, index)));
  }

  scrollThroughFrames() {
    let scrolled = 0;
    this.canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const {deltaY} = event;
        if (deltaY > 0 ? this.index <= 0 : this.index >= this.animation.length - 1) return;
        scrolled += deltaY;
        if (Math.abs(scrolled) <= 15) return;
        if (scrolled > 0) this.onPrev();
        else this.onNext();
        scrolled = 0;
      },
      {passive: false}
    );
  }

  // --- the stack

  deleteFrame() {
    const {frames} = this.animation;
    this.onPause();
    if (!frames.length) return;
    frames.splice(this.index, 1);
    this.counted();
    if (frames.length) this.show(Math.min(this.index, frames.length - 1));
    else this.blank();
  }

  // After frames were added or removed
  counted() {
    this.animation.length = this.animation.frames.length;
    this.ui.total.textContent = this.animation.length;
  }

  blank() {
    this.index = 0;
    this.clearCanvas();
    this.ui.current.textContent = 0;
  }

  // --- export

  makeSpritesheet() {
    const {width, height, frames, length} = this.animation;
    if (!length) return;
    const sheet = createCanvas(width * length, height);
    const context = sheet.getContext('2d');
    frames.forEach((frame, i) => context.drawImage(frame, i * width, 0));
    this.addExport(sheet.toDataURL(), 'meemoo-spritesheet.png', `${length} frames`);
  }

  // keep: also list the gif in the node
  makeGif(keep) {
    const {width, height, frames, length} = this.animation;
    if (!length || this.encoder) return;
    const images = frames.map((frame) => frame.getContext('2d').getImageData(0, 0, width, height));
    if (this.values.pingpong) images.push(...images.slice(1, -1).reverse());

    const {progress, status} = this.ui;
    this.showEncoding(true);
    status.textContent = 'Setting up GIF...';
    progress.value = 0;

    const started = performance.now();
    this.encoder = workerFrom(gifWorker, ...gifParts);
    this.encoder.onmessage = ({data}) => {
      if (!data.url) {
        progress.value = data.done;
        status.textContent = `GIF ${Math.round(data.done * 100)}% encoded...`;
        return;
      }
      this.stopEncoder();
      if (keep) {
        const seconds = Math.round((performance.now() - started) / 100) / 10;
        const note = `${images.length} frames (${fileSize(data.size)}) encoded in ${seconds}s`;
        this.addExport(data.url, 'meemoo.gif', note);
      }
      this.emit('gif', data.url);
    };
    this.encoder.onerror = () => {
      this.stopEncoder();
      status.textContent = 'GIF encoding error :-(';
    };
    const {fps} = this.values;
    this.encoder.postMessage({frames: images, delay: fps > 0 ? 1000 / fps : 0});
  }

  stopEncoder() {
    this.encoder?.terminate();
    this.encoder = null;
    this.showEncoding(false);
  }

  showEncoding(busy) {
    const {gif, progress, status} = this.ui;
    gif.disabled = busy;
    gif.textContent = busy ? 'make gif (busy...)' : 'make gif';
    progress.hidden = !busy;
    status.textContent = '';
  }

  addExport(url, name, note) {
    const figure = document.createElement('figure');
    figure.innerHTML = `<img class="mm-export" alt="exported animation"><figcaption class="mm-info"><a></a></figcaption>`;
    figure.querySelector('img').src = url;
    const link = figure.querySelector('a');
    link.href = url;
    link.download = name;
    link.textContent = `download ${name}`;
    link.after(` ${note}`);
    this.ui.exports.prepend(figure);
  }
}
MmVariableAnimation.define('mm-variable-animation');
