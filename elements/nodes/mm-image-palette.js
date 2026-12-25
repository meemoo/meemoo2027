import {MmElement} from '../mm-element.js';
import {createCanvas, sizeOf, download} from '../lib/image.js';
import {imageWorker} from '../lib/worker.js';
import {quantize} from '../vendor/quantize.js';

// Runs in the worker, which is given quantize()
function paletteWorker(quantize) {
  self.onmessage = ({data: {imageData, max}}) => {
    const pixels = [];
    const {data} = imageData;
    for (let i = 0; i < data.length; i += 4) pixels.push([data[i], data[i + 1], data[i + 2]]);
    const colors = quantize(pixels, max).map((color) => `rgb(${color})`);
    self.postMessage([...new Set(colors)]);
  };
}

// Any CSS color as #rrggbb (a canvas normalizes what it is given)
function toHex(color) {
  const context = createCanvas().getContext('2d');
  context.fillStyle = color;
  return context.fillStyle;
}

export class MmImagePalette extends MmElement {
  static info = {
    title: 'palette',
    author: 'nrabinowitz',
    description: 'get color palette from image color quantize',
  };
  static inputs = {
    image: {type: 'image', description: 'extract palette from this image'},
    palette: {type: 'array', description: 'color palette (array of css colors)'},
    max: {type: 'int', description: 'max number of colors in the palette', default: 16, min: 2, max: 256},
    random: {type: 'bang', description: 'send one random color from palette'},
    sendOne: {type: 'int', description: 'send the color with this index', min: 0},
    send: {type: 'bang', description: 'send the color palette'},
  };
  static outputs = {
    palette: {type: 'array', description: 'color palette (array of css colors)', retain: true},
    color: {type: 'color', description: 'one color'},
  };
  static css = `
    mm-image-palette { display: block; }
    mm-image-palette .mm-swatches { display: flex; flex-wrap: wrap; gap: 1px; }
    mm-image-palette .mm-swatches button {
      width: 48px; height: 48px; margin: 0; padding: 0; border: 0; border-radius: 0;
    }
  `;

  setup() {
    const {swatches, info, rgb, hex} = this.render(`
      <div class="mm-swatches" data-ref="swatches"></div>
      <div class="mm-info" data-ref="info">input an image to make a palette</div>
      <button type="button" data-ref="rgb" disabled>export rgb</button>
      <button type="button" data-ref="hex" disabled>export hex</button>`);
    Object.assign(this, {swatches, info, exportButtons: [rgb, hex]});
    rgb.addEventListener('click', () => this.exportColors('rgb', this.values.palette));
    hex.addEventListener('click', () => this.exportColors('hex', this.values.palette.map(toHex)));
    this.worker = imageWorker({
      run: paletteWorker,
      parts: [quantize],
      job: () => this.sample(),
      done: (palette) => {
        this.persist('palette', palette);
        this.show(palette);
        this.emit('palette', palette);
      },
    });
  }

  connected() {
    if (this.unfinished) this.quantize();
  }

  disconnected() {
    this.unfinished = this.worker.stop() || this.unfinished;
  }

  onImage() {
    this.quantize();
  }

  onPalette(palette) {
    this.show(palette);
  }

  onMax() {
    this.quantize();
  }

  onRandom() {
    const {palette} = this.values;
    if (palette?.length) this.emit('color', palette[Math.floor(palette.length * Math.random())]);
  }

  onSendOne(index) {
    const color = this.values.palette?.[index];
    if (color !== undefined) this.emit('color', color);
  }

  onSend() {
    if (this.values.palette) this.emit('palette', this.values.palette);
  }

  // Out of the page there is no worker: it waits until the node is back
  quantize() {
    this.unfinished = !this.isConnected;
    if (this.isConnected) this.worker.run();
  }

  // The pixels of the image for the worker, big images reduced first
  sample() {
    const {image, max} = this.values;
    let {width, height} = sizeOf(image);
    if (!width || !height) return;
    while (width > 2 && height > 2 && width * height > 500 * 500) {
      width = Math.floor(width / 2);
      height = Math.floor(height / 2);
    }
    const context = createCanvas(width, height).getContext('2d', {willReadFrequently: true});
    context.drawImage(image, 0, 0, width, height);
    try {
      const imageData = context.getImageData(0, 0, width, height);
      return {imageData, max: Math.min(256, Math.max(2, max))};
    } catch {
      this.info.textContent = "Can't getImageData from that image :(";
    }
  }

  show(palette) {
    this.info.textContent = '';
    this.swatches.replaceChildren(
      ...[...palette].map((color) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.title = color;
        button.style.background = color;
        button.addEventListener('click', () => {
          // The computed form, "rgb(1, 2, 3)", whatever the palette held
          const value = getComputedStyle(button).backgroundColor;
          this.info.textContent = value;
          this.emit('color', value);
        });
        return button;
      })
    );
    for (const button of this.exportButtons) button.disabled = !palette.length;
  }

  exportColors(kind, colors) {
    const blob = new Blob([JSON.stringify(colors, null, '  ')], {type: 'application/json'});
    download(blob, `palette-${kind}.json`);
  }
}
MmImagePalette.define('mm-image-palette');
