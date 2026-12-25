import {MmImageElement, createCanvas, sizeOf} from '../lib/image.js';

export class MmImageGrid extends MmImageElement {
  static info = {title: 'grid', author: 'forresto', description: 'grid of images'};
  static inputs = {
    image: {type: 'image', description: 'image to add to grid'},
    width: {type: 'int', description: 'grid width', min: 1, default: 500},
    height: {type: 'int', description: 'grid height', min: 1, default: 500},
    rows: {type: 'int', description: 'grid row count', default: 10},
    columns: {type: 'int', description: 'grid column count', default: 10},
    reverse: {type: 'boolean', description: 'if true, most recent in upper-left', default: false},
    clear: {type: 'bang', description: 'clear the image and tiles'},
    send: {type: 'bang', description: 'send the image'},
  };
  static outputs = {image: {type: 'image', description: 'the whole grid image', retain: true}};

  setup() {
    this.tiles = []; // oldest first
  }

  // Every image counts, so keep it as it arrives. A tile is the top left
  // corner of the image, unscaled.
  onImage(image) {
    if (!sizeOf(image).width || !sizeOf(image).height) return;
    const {count, tileWidth, tileHeight} = this.layout();
    // Reuse the canvas of the tile that drops out
    const tile = this.tiles.length >= count ? this.tiles.shift() : createCanvas();
    tile.width = tileWidth;
    tile.height = tileHeight;
    tile.getContext('2d').drawImage(image, 0, 0);
    this.tiles.push(tile);
    this.requestUpdate();
  }

  // A different grid starts over
  onWidth() {
    this.onClear();
  }

  onHeight() {
    this.onClear();
  }

  onRows() {
    this.onClear();
  }

  onColumns() {
    this.onClear();
  }

  onClear() {
    this.tiles = [];
    this.requestUpdate();
  }

  update() {
    const {width, height, columns, tileWidth, tileHeight} = this.layout();
    this.resizeCanvas(width, height);
    this.clearCanvas();
    const tiles = this.values.reverse ? this.tiles.toReversed() : this.tiles;
    tiles.forEach((tile, i) => {
      this.context.drawImage(tile, (i % columns) * tileWidth, Math.floor(i / columns) * tileHeight);
    });
    if (this.values.image) this.emit('image', this.canvas);
  }

  layout() {
    const {width = 500, height = 500, rows = 10, columns = 10} = this.values;
    return {
      width,
      height,
      columns,
      count: Math.max(1, rows * columns),
      tileWidth: Math.max(1, Math.floor(width / columns) || 1),
      tileHeight: Math.max(1, Math.floor(height / rows) || 1),
    };
  }
}
MmImageGrid.define('mm-image-grid');
