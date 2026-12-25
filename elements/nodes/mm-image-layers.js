import {MmLayerList} from '../lib/layers.js';

export class MmImageLayers extends MmLayerList {
  static info = {title: 'layers', author: 'meemoo', description: 'make a stack of canvases'};
  static inputs = {
    ...MmLayerList.inputs,
    width: {type: 'int', description: 'exported image width', min: 1, max: 6826, default: 500},
    height: {type: 'int', description: 'exported image height', min: 1, max: 6826, default: 500},
    tile: {type: 'boolean', description: 'tile for wallpaper or textile printing', default: false},
    send: {type: 'bang', description: 'send flattened image'},
  };
  static outputs = {image: {type: 'image', description: 'flattened image', retain: true}};
  static css = `mm-image-layers .mm-canvas { touch-action: none; cursor: move; outline: 1px solid #8884; }`;
  static fields = ['x', 'y', 'alpha'];

  setup() {
    super.setup();
    this.list.addEventListener('input', (event) => this.typeAlpha(event));
    this.dragLayers();
  }

  onSend() {
    this.update();
  }

  update() {
    const {context, canvas} = this;
    const {width, height, tile} = this.values;
    this.resizeCanvas(width, height);
    this.clearCanvas();
    for (const item of this.items) {
      if (!item.visible) continue;
      context.globalAlpha = item.alpha;
      if (tile) this.drawTiled(item);
      else context.drawImage(item.canvas, item.x, item.y);
    }
    context.globalAlpha = 1;
    this.drawPreviews();
    this.emit('image', canvas);
  }

  // Every repeat that reaches into the canvas
  drawTiled({canvas: image, x, y}) {
    const {width, height} = this.canvas;
    const wrap = (value, size) => ((value % size) + size) % size;
    for (let left = wrap(x, width); left > -image.width; left -= width) {
      for (let top = wrap(y, height); top > -image.height; top -= height) {
        this.context.drawImage(image, left, top);
      }
    }
  }

  // --- the selected layer: placing and alpha

  placement() {
    return {x: 0, y: 0, alpha: 1};
  }

  rowExtras() {
    return `<div>alpha <input class="mm-alpha" type="number" min="0" max="1" step="0.1"></div>
      <div class="mm-info">x: <span class="mm-x"></span>, y: <span class="mm-y"></span></div>`;
  }

  showRow(item) {
    super.showRow(item);
    item.row.querySelector('.mm-alpha').value = item.alpha;
    this.showPosition(item);
  }

  showPosition(item) {
    item.row.querySelector('.mm-x').textContent = item.x;
    item.row.querySelector('.mm-y').textContent = item.y;
  }

  typeAlpha(event) {
    if (!event.target.matches('.mm-alpha')) return;
    const item = this.items.find((other) => other.row.contains(event.target));
    const alpha = event.target.valueAsNumber;
    if (!item || Number.isNaN(alpha)) return;
    item.alpha = Math.min(1, Math.max(0, alpha));
    this.save();
    this.requestUpdate();
  }

  dragLayers() {
    let drag = null;
    this.canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !this.selected) return;
      event.preventDefault();
      this.canvas.setPointerCapture(event.pointerId);
      const at = this.pointerPosition(event, this.canvas);
      drag = {item: this.selected, x: at.x - this.selected.x, y: at.y - this.selected.y};
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!drag) return;
      const at = this.pointerPosition(event, this.canvas);
      this.place(drag.item, Math.round(at.x - drag.x), Math.round(at.y - drag.y));
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      this.canvas.addEventListener(type, () => {
        if (drag) this.save();
        drag = null;
      });
    }
  }

  place(item, x, y) {
    if (this.values.tile) {
      // Stay within one tile of the origin
      const {width, height} = this.values;
      if (Math.abs(x) > width) x %= width;
      if (Math.abs(y) > height) y %= height;
    }
    item.x = x;
    item.y = y;
    this.showPosition(item);
    this.requestUpdate();
  }

  nudge(dx, dy) {
    this.place(this.selected, this.selected.x + dx, this.selected.y + dy);
    this.save();
  }
}
MmImageLayers.define('mm-image-layers');
