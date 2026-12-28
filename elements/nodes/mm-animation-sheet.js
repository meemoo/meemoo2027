import {MmImageElement} from '../lib/image.js';

export class MmAnimationSheet extends MmImageElement {
  static info = {
    title: 'spritesheet',
    author: 'meemoo',
    description: 'puts all frames of an animation in one picture, side by side',
  };
  static inputs = {
    animation: {type: 'animation', description: 'what to make it of'},
    send: {type: 'bang', description: 'make the picture and send it'},
  };
  static css = `mm-animation-sheet { display: block; }`;

  // Read when needed
  onAnimation() {}

  onSend() {
    const {animation} = this.values;
    if (!animation?.length) return;
    const {width, height, frames, length} = animation;
    this.resizeCanvas(width * length, height);
    this.clearCanvas();
    frames.forEach((frame, i) => this.context.drawImage(frame, i * width, 0));
    this.emit('image', this.canvas);
  }
}
MmAnimationSheet.define('mm-animation-sheet');
