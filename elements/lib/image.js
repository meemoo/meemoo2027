// Shared by every node that draws. Images on wires may be canvases, videos,
// <img> or ImageBitmaps.
import {MmElement} from '../mm-element.js';

export function sizeOf(image) {
  return {
    width: image?.videoWidth || image?.naturalWidth || image?.displayWidth || image?.width || 0,
    height: image?.videoHeight || image?.naturalHeight || image?.displayHeight || image?.height || 0,
  };
}

export function createCanvas(width = 1, height = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export const isImage = (value) =>
  value instanceof HTMLCanvasElement ||
  value instanceof HTMLImageElement ||
  value instanceof HTMLVideoElement ||
  value instanceof ImageBitmap;

// Setting a canvas size also clears it, so this only does it on a change.
// Returns true if it changed (context settings such as fillStyle are then reset).
export function setSize(canvas, width, height) {
  const w = Math.max(1, Math.round(width) || 1);
  const h = Math.max(1, Math.round(height) || 1);
  if (canvas.width === w && canvas.height === h) return false;
  canvas.width = w;
  canvas.height = h;
  return true;
}

// A copy of an image, to keep or change: a new canvas, or the one given. An
// image without a size leaves it as it was.
export function copyImage(image, canvas = createCanvas(0, 0)) {
  const {width, height} = sizeOf(image);
  if (width && height) {
    setSize(canvas, width, height);
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
  }
  return canvas;
}

// The largest centered part of the source with the target's proportions.
export function coverCrop(source, target) {
  const scale = Math.min(source.width / target.width, source.height / target.height);
  const width = target.width * scale;
  const height = target.height * scale;
  return {
    x: (source.width - width) / 2,
    y: (source.height - height) / 2,
    width,
    height,
  };
}

export function drawCover(context, image, width, height) {
  const size = sizeOf(image);
  if (!size.width || !size.height) return;
  const crop = coverCrop(size, {width, height});
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
}

export function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

// Fills and strokes the current path as the inputs of a shape node say. A matte
// image is then cut to that shape.
export function paintPath(context, {fill, stroke, strokewidth, matte}) {
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke && strokewidth > 0) {
    context.strokeStyle = stroke;
    context.lineWidth = strokewidth;
    context.stroke();
  }
  if (matte) {
    context.globalCompositeOperation = 'source-in';
    context.drawImage(matte, 0, 0);
    context.globalCompositeOperation = 'source-over';
  }
}

const compositeModes = `
  source-over source-in source-out source-atop destination-over destination-in destination-out
  destination-atop lighter darker copy xor normal multiply screen overlay darken lighten color-dodge
  color-burn hard-light soft-light difference exclusion hue saturation color luminosity`;

// The "composite" input of nodes that draw an image over what is already there
export const compositeInput = {
  type: 'string',
  description:
    'how the image mixes with what is under it: source-over (on top), destination-over (behind), lighter, xor, …, or a blend mode such as multiply or screen',
  options: compositeModes.trim().split(/\s+/),
  default: 'source-over',
};

// A checkerboard behind the canvas of this tag, to show what is transparent
export const checkerboard = (tag) => `
  ${tag} > .mm-canvas {
    background: repeating-conic-gradient(color-mix(in srgb, currentColor 20%, transparent) 0 25%, transparent 0 50%) 0 0 / 16px 16px;
  }
`;

const stamp = () => new Date().toLocaleString('sv').replace(/[: ]/g, '-');

// Base class: this.canvas (shown in the node) and this.context.
export class MmImageElement extends MmElement {
  static outputs = {image: {type: 'image', description: 'the image', retain: true}};
  static css = `
    .mm-canvas { max-width: 100%; display: block; }
  `;

  constructor() {
    super();
    this.canvas = createCanvas(10, 10);
    this.canvas.className = 'mm-canvas';
    this.context = this.canvas.getContext('2d', this.constructor.contextOptions);
  }

  connectedCallback() {
    if (!this._isSetUp) this.prepend(this.canvas);
    super.connectedCallback();
  }

  onSend() {
    this.emit('image', this.canvas);
  }

  saveImage() {
    this.canvas.toBlob((blob) => {
      const app = this.closest('mm-graph')?.dataset.url;
      const name = ['meemoo', app, this.id || 'image', stamp()].filter(Boolean).join('-');
      if (blob) download(blob, `${name}.png`);
    });
  }

  // A second window that mirrors the canvas, for a projector or a second
  // screen. Calling it again closes that window.
  popout() {
    if (this._popup && !this._popup.closed) {
      this._popup.close();
      this._popup = null;
      return;
    }
    const popup = (this._popup = window.open('', `meemoo-${this.id}`, 'popup,width=800,height=600'));
    if (!popup) return;
    popup.document.title = 'meemoo';
    popup.document.body.style.cssText = 'margin:0;background:black;overflow:hidden';
    const mirror = popup.document.createElement('canvas');
    mirror.style.cssText = 'width:100vw;height:100vh;object-fit:contain;display:block';
    popup.document.body.replaceChildren(mirror);
    const context = mirror.getContext('2d');
    const draw = () => {
      if (popup.closed || this._popup !== popup) return;
      setSize(mirror, this.canvas.width, this.canvas.height);
      context.clearRect(0, 0, mirror.width, mirror.height);
      context.drawImage(this.canvas, 0, 0);
      popup.requestAnimationFrame(draw);
    };
    draw();
  }

  // See setSize(). Another canvas than the node's own can be given.
  resizeCanvas(width, height, canvas = this.canvas) {
    return setSize(canvas, width, height);
  }

  clearCanvas() {
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
