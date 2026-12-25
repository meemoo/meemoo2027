import {MmImageElement, copyImage, createCanvas} from '../lib/image.js';

export class MmImagePaint extends MmImageElement {
  static info = {title: 'paint', author: 'meemoo', description: 'paint on, trace, or cut out an image'};
  static inputs = {
    image: {type: 'image', description: 'image to paint on, trace, or cut out'},
    width: {type: 'int', description: 'canvas width', default: 500},
    height: {type: 'int', description: 'canvas height', default: 500},
    stamp: {type: 'image', description: 'image to use as stamp'},
    fill: {type: 'color', description: 'fill color', default: 'red'},
    stroke: {type: 'color', description: 'stroke color', default: 'black'},
    strokewidth: {type: 'float', description: 'stroke width', default: 2},
    tool: {
      type: 'string',
      description: 'what to draw with; the pixel tools make hard edges',
      options: ['pixelPencil', 'pixelBrush', 'smoothPencil', 'stamp'],
      default: 'smoothPencil',
    },
    mode: {
      type: 'string',
      description:
        "how to combine drawing and image: on (draw on the image), trace (don't use image), or cutout (draw the matte for the image)",
      options: ['on', 'trace', 'cutout'],
      default: 'on',
    },
    clear: {type: 'bang', description: 'clear the canvas'},
    sendEvery: {type: 'boolean', description: 'send each stroke as you make it', default: false},
    send: {type: 'bang', description: 'send the combined canvas'},
  };
  // Three layers: the image, the finished strokes, the stroke being drawn
  static css = `
    mm-image-paint { display: block; overflow: auto; }
    mm-image-paint .mm-paint { position: relative; width: max-content; outline: 1px solid #8884; }
    mm-image-paint .mm-canvas { position: relative; max-width: none; }
    mm-image-paint .mm-trace, mm-image-paint .mm-stroke { position: absolute; top: 0; left: 0; }
    mm-image-paint .mm-stroke { touch-action: none; cursor: crosshair; }
    mm-image-paint .mm-paint:not([data-mode="on"]) .mm-canvas { background: white; }
    mm-image-paint .mm-paint:not([data-mode="on"]):hover .mm-canvas { background: rgba(255, 255, 255, 0.5); }
  `;

  setup() {
    const {stack, trace, strokes} = this.render(`
      <div class="mm-paint" data-ref="stack" data-mode="on">
        <canvas class="mm-trace" data-ref="trace"></canvas>
        <canvas class="mm-stroke" data-ref="strokes"></canvas>
      </div>`);
    Object.assign(this, {stack, trace, strokes});
    trace.after(this.canvas);
    this.pen = strokes.getContext('2d');
    this.combined = createCanvas();

    strokes.addEventListener('pointerdown', (event) => this.startStroke(event));
    strokes.addEventListener('pointermove', (event) => this.moveStroke(event));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      strokes.addEventListener(type, (event) => {
        if (event.pointerId === this.pointer) this.endStroke();
      });
    }
  }

  disconnected() {
    this.endStroke();
  }

  onImage(image) {
    this.source = copyImage(image);
    this.drawTrace();
  }

  onWidth() {
    this.resize();
  }

  onHeight() {
    this.resize();
  }

  onStamp(image) {
    this.stampImage = copyImage(image);
    if (this.painting && this.values.tool === 'stamp') this.stampAt(this.last);
  }

  // The pixel tools paint in the color that was set last, fill or stroke
  onFill(color) {
    this.ink = color;
  }

  onStroke(color) {
    this.ink = color;
  }

  onStrokewidth() {
    this.ink = this.values.stroke;
  }

  onTool() {
    this.ink = this.values.stroke;
  }

  onMode(mode) {
    this.stack.dataset.mode = mode === 'trace' || mode === 'cutout' ? mode : 'on';
  }

  onClear() {
    this.clearCanvas();
  }

  onSend() {
    const {mode} = this.values;
    if (mode === 'trace') {
      this.emit('image', this.canvas);
      return;
    }
    const {combined, canvas} = this;
    this.resizeCanvas(canvas.width, canvas.height, combined);
    const context = combined.getContext('2d');
    context.clearRect(0, 0, combined.width, combined.height);
    context.drawImage(this.trace, 0, 0);
    context.globalCompositeOperation = mode === 'cutout' ? 'destination-in' : 'source-over';
    context.drawImage(canvas, 0, 0);
    context.globalCompositeOperation = 'source-over';
    this.emit('image', combined);
  }

  unplugged(name) {
    if (name !== 'image') return;
    delete this.values.image;
    this.source = null;
    this.drawTrace();
  }

  resize() {
    const {width, height} = this.values;
    if (!width || !height) return;
    this.resizeCanvas(width, height);
    this.resizeCanvas(width, height, this.strokes);
    if (this.resizeCanvas(width, height, this.trace)) this.drawTrace();
  }

  drawTrace() {
    const context = this.trace.getContext('2d');
    context.clearRect(0, 0, this.trace.width, this.trace.height);
    if (this.source?.width && this.source.height) context.drawImage(this.source, 0, 0);
  }

  // --- the pointer

  startStroke(event) {
    if (event.button !== 0 || this.painting) return;
    event.preventDefault();
    this.strokes.setPointerCapture(event.pointerId);
    this.painting = true;
    this.pointer = event.pointerId;
    this.last = this.lastEvent = this.pointerPosition(event, this.strokes);
    this.strokeTo(this.last, this.brushSize(0));
  }

  moveStroke(event) {
    if (!this.painting || event.pointerId !== this.pointer) return;
    // The brush thins with speed, measured from event to event
    const now = this.pointerPosition(event, this.strokes);
    const size = this.brushSize(Math.hypot(now.x - this.lastEvent.x, now.y - this.lastEvent.y));
    this.lastEvent = now;
    const coalesced = event.getCoalescedEvents?.() ?? [];
    for (const step of coalesced.length ? coalesced : [event]) {
      this.strokeTo(this.pointerPosition(step, this.strokes), size);
    }
  }

  // A finished stroke joins the earlier ones
  endStroke() {
    if (!this.painting) return;
    this.painting = false;
    this.context.drawImage(this.strokes, 0, 0);
    this.pen.clearRect(0, 0, this.strokes.width, this.strokes.height);
    if (this.values.sendEvery) this.onSend();
  }

  // --- the tools

  brushSize(speed) {
    const {tool, strokewidth} = this.values;
    if (tool !== 'pixelBrush') return strokewidth;
    return Math.max(1, (strokewidth > 1 ? strokewidth : 2) - speed / 10);
  }

  // From this.last to the point
  strokeTo(to, size) {
    const {tool} = this.values;
    if (tool === 'stamp') this.stampAt(to);
    else if (tool === 'pixelBrush' || tool === 'pixelPencil') this.pixelLine(this.last, to, size);
    else this.smoothLine(this.last, to);
    this.last = to;
  }

  smoothLine(from, to) {
    const {stroke, strokewidth} = this.values;
    const pen = this.pen;
    pen.lineCap = 'round';
    pen.lineWidth = strokewidth;
    pen.strokeStyle = pen.fillStyle = stroke;
    pen.beginPath();
    if (from.x === to.x && from.y === to.y) {
      pen.arc(to.x, to.y, strokewidth / 2, 0, Math.PI * 2);
      pen.fill();
    } else {
      pen.moveTo(from.x, from.y);
      pen.lineTo(to.x, to.y);
      pen.stroke();
    }
  }

  // Squares on whole pixels, for hard edges (after Loktar's Bresenham brush,
  // https://stackoverflow.com/a/10130705/592125)
  pixelLine(from, to, size) {
    const x = Math.floor(from.x);
    const y = Math.floor(from.y);
    const dx = Math.floor(to.x) - x;
    const dy = Math.floor(to.y) - y;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
    this.pen.fillStyle = this.ink;
    for (let i = 0; i <= steps; i++) {
      this.pen.fillRect(x + Math.round((dx * i) / steps), y + Math.round((dy * i) / steps), size, size);
    }
  }

  stampAt({x, y}) {
    const stamp = this.stampImage;
    if (!stamp?.width || !stamp.height) return;
    this.pen.drawImage(
      stamp,
      Math.round(x) - Math.floor(stamp.width / 2),
      Math.round(y) - Math.floor(stamp.height / 2)
    );
  }
}
MmImagePaint.define('mm-image-paint');
