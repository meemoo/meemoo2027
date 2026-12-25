import {MmImageElement, paintPath} from '../lib/image.js';

export class MmImageCircle extends MmImageElement {
  static info = {title: 'circle', author: 'meemoo', description: 'draw a circle'};
  static inputs = {
    matte: {type: 'image', description: 'image to cut out'},
    x: {type: 'float', description: 'x of center', default: 50},
    y: {type: 'float', description: 'y of center', default: 50},
    r: {type: 'float', description: 'circle radius', default: 50, min: 0},
    fill: {type: 'color', description: 'fill color', default: 'black'},
    stroke: {type: 'color', description: 'stroke color'},
    strokewidth: {type: 'float', description: 'stroke width', default: 1, min: 0},
    send: {type: 'bang', description: 'send the image'},
  };

  update() {
    const {x, y, r} = this.values;
    this.resizeCanvas(2 * x, 2 * y);
    this.clearCanvas();
    this.context.beginPath();
    this.context.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    paintPath(this.context, this.values);
    this.emit('image', this.canvas);
  }
}
MmImageCircle.define('mm-image-circle');
