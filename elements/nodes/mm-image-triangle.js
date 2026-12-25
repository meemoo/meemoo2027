import {MmImageElement, paintPath} from '../lib/image.js';

export class MmImageTriangle extends MmImageElement {
  static info = {title: 'triangle', author: 'meemoo', description: 'draw a triangle'};
  static inputs = {
    matte: {type: 'image', description: 'image to cut out'},
    point0: {type: 'array:f2', description: 'x, y for point 0', default: [10, 10]},
    point1: {type: 'array:f2', description: 'x, y for point 1', default: [290, 10]},
    point2: {type: 'array:f2', description: 'x, y for point 2', default: [150, 290]},
    fill: {type: 'color', description: 'fill color', default: 'black'},
    stroke: {type: 'color', description: 'stroke color', default: ''},
    strokewidth: {type: 'float', description: 'stroke width', default: 1},
    send: {type: 'bang', description: 'send the image'},
  };

  update() {
    const {context, canvas} = this;
    const {point0, point1, point2} = this.values;
    const points = [point0, point1, point2];
    if (!points.every((point) => point?.length >= 2)) return;
    // The margin left of and above the triangle is repeated on the other sides
    const extent = (axis) => {
      const values = points.map((point) => Number(point[axis]));
      return Math.ceil(Math.max(0, ...values) + Math.max(0, Math.min(...values)));
    };
    this.resizeCanvas(extent(0), extent(1));
    this.clearCanvas();
    context.beginPath();
    for (const [x, y] of points) context.lineTo(x, y);
    context.closePath();
    paintPath(context, this.values);
    this.emit('image', canvas);
  }
}
MmImageTriangle.define('mm-image-triangle');
