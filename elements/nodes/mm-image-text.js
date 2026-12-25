import {MmImageElement} from '../lib/image.js';

export class MmImageText extends MmImageElement {
  static info = {title: 'text', author: 'meemoo', description: 'draw text to a canvas'};
  static inputs = {
    text: {type: 'string', description: 'text to render to image', default: 'text'},
    font: {
      type: 'string',
      description: 'font settings. example: "18pt Courier New" or "bold 36px Tahoma"',
      default: 'bold 30px Tahoma',
    },
    height: {type: 'int', description: 'height of canvas (font height is set in font)', default: 60},
    fill: {type: 'color', description: 'fill color', default: 'white'},
    stroke: {type: 'color', description: 'stroke color', default: 'black'},
    strokewidth: {type: 'float', description: 'stroke width', default: 1},
    send: {type: 'bang', description: 'send the image'},
  };

  update() {
    const {context, canvas} = this;
    const {text, font, height, fill, stroke, strokewidth} = this.values;
    context.font = font;
    this.resizeCanvas(Math.ceil(context.measureText(text).width) + 20, height);
    this.clearCanvas();
    // Resizing resets the context
    context.font = font;
    const y = Math.floor(height / 2);
    if (fill) {
      context.fillStyle = fill;
      context.fillText(text, 10, y);
    }
    if (stroke && strokewidth > 0) {
      context.strokeStyle = stroke;
      context.lineWidth = strokewidth;
      context.strokeText(text, 10, y);
    }
    this.emit('image', canvas);
  }
}
MmImageText.define('mm-image-text');
