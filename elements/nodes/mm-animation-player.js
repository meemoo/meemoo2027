import {MmImageElement} from '../lib/image.js';

export class MmAnimationPlayer extends MmImageElement {
  static info = {
    title: 'player',
    author: 'meemoo',
    description: 'plays an animation, or shows one frame of it',
  };
  static inputs = {
    animation: {type: 'animation', description: 'what to play, at its fps'},
    pingpong: {type: 'boolean', description: 'loop animation back and forth', default: false},
    play: {type: 'bang', description: 'start the animation'},
    pause: {type: 'bang', description: 'stop at this frame'},
    prev: {type: 'bang', description: 'pause, and show the frame before'},
    next: {type: 'bang', description: 'pause, and show the next frame'},
    show: {type: 'int', description: 'show the frame with this index; the first is 0', min: 0},
    send: {type: 'bang', description: 'send the image'},
  };
  static outputs = {
    image: {type: 'image', description: 'the frame that shows', retain: true},
    index: {type: 'int', description: 'which one that is; the first is 0', retain: true},
  };
  static css = `mm-animation-player { display: block; }`;

  // For CSS: the attribute "playing"
  setup() {
    const {current, total} = this.render(
      '<div class="mm-info">frame <span data-ref="current">0</span>/<span data-ref="total">0</span></div>'
    );
    Object.assign(this, {current, total, frames: [], index: 0, reverse: false, lastStep: 0});
    this.scrollThroughFrames();
  }

  onAnimation({width, height, frames}) {
    if (frames === this.frames) return;
    const hasNew = frames.at(-1) !== this.frames.at(-1);
    this.frames = frames;
    this.total.textContent = frames.length;
    if (!frames.length) return this.blank();
    if (this.resizeCanvas(width, height)) this.shown = null;
    const last = frames.length - 1;
    // At rest the newest shows. Else what shows stays, or what came after it if that is gone
    let index = frames.indexOf(this.shown);
    if (index < 0) index = Math.min(this.index, last);
    this.goTo(hasNew && !this.playing ? last : index);
  }

  onPingpong(pingpong) {
    if (!pingpong) this.reverse = false;
  }

  onPlay() {
    this.setPlaying(true);
    this.requestUpdate();
  }

  onPause() {
    this.setPlaying(false);
  }

  onPrev() {
    this.onPause();
    this.goTo(this.index > 0 ? this.index - 1 : this.frames.length - 1);
  }

  onNext() {
    this.onPause();
    this.goTo(this.index < this.frames.length - 1 ? this.index + 1 : 0);
  }

  onShow(index) {
    this.goTo(index, true);
  }

  // Every frame of the page while it plays
  update(time) {
    if (!this.playing) return;
    this.requestUpdate();
    const {animation, pingpong} = this.values;
    if (!(animation?.fps > 0) || time - this.lastStep < 1000 / animation.fps) return;
    this.lastStep = time;
    const last = this.frames.length - 1;
    let index = this.index + (this.reverse ? -1 : 1);
    if (index < 0 || index > last) {
      if (pingpong) {
        this.reverse = index > last;
        index = this.reverse ? last - 1 : 1;
      } else {
        index = this.reverse ? last : 0;
      }
    }
    this.goTo(Math.max(0, Math.min(last, index)), true);
  }

  // again: draw and send it also if it shows already
  goTo(index, again = false) {
    const frame = this.frames[index];
    if (!frame) return;
    this.index = index;
    this.current.textContent = index + 1;
    if (again || frame !== this.shown) {
      this.shown = frame;
      this.clearCanvas();
      this.context.drawImage(frame, 0, 0);
      this.emit('image', this.canvas);
    }
    this.emit('index', index);
  }

  blank() {
    this.index = 0;
    this.shown = null;
    this.current.textContent = 0;
    this.clearCanvas();
    this.emit('index', 0);
  }

  setPlaying(playing) {
    this.playing = playing;
    this.toggleAttribute('playing', playing);
  }

  scrollThroughFrames() {
    let scrolled = 0;
    this.canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const {deltaY} = event;
        if (deltaY > 0 ? this.index <= 0 : this.index >= this.frames.length - 1) return;
        scrolled += deltaY;
        if (Math.abs(scrolled) <= 15) return;
        if (scrolled > 0) this.onPrev();
        else this.onNext();
        scrolled = 0;
      },
      {passive: false}
    );
  }
}
MmAnimationPlayer.define('mm-animation-player');
