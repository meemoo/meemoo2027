import {MmElement} from '../mm-element.js';
import {copyImage} from '../lib/image.js';

export class MmAnimationFrames extends MmElement {
  static info = {
    title: 'frames',
    author: 'meemoo',
    description: 'keeps a copy of each picture it gets, as the frames of an animation',
  };
  static inputs = {
    push: {type: 'image', description: 'adds image to end of array'},
    remove: {type: 'int', description: 'takes the frame with this index out; the first is 0', min: 0},
    length: {type: 'int', description: 'how many to keep, the newest ones; 0 is all', min: 0},
    fps: {type: 'float', description: 'frames per second to animate', default: 12},
    pingpong: {type: 'boolean', description: 'to be looped back and forth', default: false},
    clear: {type: 'bang', description: 'delete all frames in the animation'},
    send: {type: 'bang', description: 'sends animation object'},
  };
  static outputs = {
    animation: {
      type: 'animation',
      description:
        'animation object has width, height, fps, pingpong, frames (array of canvases), and length (frames.length)',
      retain: true,
    },
  };
  static css = `mm-animation-frames { display: block; padding: 4px; }`;

  // For CSS: the attribute "empty" while there are no frames
  setup() {
    this.info = this.render('<div class="mm-info" data-ref="info"></div>').info;
    this.frames = [];
  }

  onPush(image) {
    const frame = copyImage(image);
    if (frame.width) this.keep([...this.frames, frame]);
  }

  onRemove(index) {
    if (this.frames[index]) this.keep(this.frames.filter((_, i) => i !== index));
  }

  onLength(max) {
    if (max > 0 && this.frames.length > max) this.keep(this.frames);
  }

  onFps() {
    this.onSend();
  }

  onPingpong() {
    this.onSend();
  }

  onClear() {
    this.keep([]);
  }

  // The array and the object are new every time: who holds one keeps what it was
  onSend() {
    const {frames} = this;
    const {width = 0, height = 0} = frames.at(-1) ?? {};
    this.toggleAttribute('empty', !frames.length);
    this.info.textContent = frames.length ? `${frames.length} frames, ${width}x${height}` : 'no frames';
    const {fps, pingpong} = this.values;
    this.emit('animation', {width, height, fps, pingpong: Boolean(pingpong), frames, length: frames.length});
  }

  keep(frames) {
    const {length: max} = this.values;
    this.frames = max > 0 ? frames.slice(-max) : frames;
    this.onSend();
  }
}
MmAnimationFrames.define('mm-animation-frames');
