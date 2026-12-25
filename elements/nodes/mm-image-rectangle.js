import {MmImageElement, sizeOf} from '../lib/image.js';

export class MmImageRectangle extends MmImageElement {
  static info = {title: 'rectangle', author: 'meemoo', description: 'draw a rectangle'};
  static inputs = {
    background: {type: 'image', description: 'image to draw on'},
    x: {type: 'float', description: 'x of top-left corner', default: 75},
    y: {type: 'float', description: 'y of top-left corner', default: 75},
    w: {type: 'float', description: 'rectangle width', default: 350},
    h: {type: 'float', description: 'rectangle height', default: 350},
    // After x, y, w, h, so that a saved rect wins over their defaults
    rect: {type: 'array:f4', description: 'a rectangle array with x, y, width, height'},
    fill: {type: 'color', description: 'fill color', default: ''},
    stroke: {type: 'color', description: 'stroke color', default: 'black'},
    strokewidth: {type: 'float', description: 'stroke width', default: 1},
    send: {type: 'bang', description: 'send the image'},
  };

  onRect([x, y, w, h]) {
    Object.assign(this.values, {x, y, w, h});
    this.requestUpdate();
  }

  update() {
    const {context, canvas} = this;
    const {background, x, y, w, h, fill, stroke, strokewidth} = this.values;
    const size = sizeOf(background);
    const under = size.width && size.height;
    // Without a background, the margin left and above is repeated on the other sides
    this.resizeCanvas(under ? size.width : w + 2 * x, under ? size.height : h + 2 * y);
    this.clearCanvas();
    if (under) context.drawImage(background, 0, 0);
    if (fill) {
      context.fillStyle = fill;
      context.fillRect(x, y, w, h);
    }
    if (stroke && strokewidth > 0) {
      context.strokeStyle = stroke;
      context.lineWidth = strokewidth;
      context.strokeRect(x, y, w, h);
    }
    this.emit('image', canvas);
  }
}
MmImageRectangle.define('mm-image-rectangle');
