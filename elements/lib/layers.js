// Stacks of layers: what mm-image-layers, mm-image-mapper and mm-view-layers
// share.
import {isBefore} from './ports.js';
import {coerce} from './types.js';
import {MmImageElement, copyImage, createCanvas, drawCover, sizeOf} from './image.js';

// Makes the rows of a list sortable, by their data-move="-1|1" buttons and by
// dragging. move(from, to) gets row indexes.
export function reorderable(list, move) {
  const indexOf = (row) => [...list.children].indexOf(row);
  let drag = null;
  list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-move]');
    if (!button) return;
    const from = indexOf(button.closest('li'));
    const to = from + Number(button.dataset.move);
    if (to >= 0 && to < list.children.length) move(from, to);
  });
  list.addEventListener('pointerdown', (event) => {
    const row = event.target.closest('li');
    if (!row || event.button !== 0 || event.target.closest('button, input, label')) return;
    drag = {row, from: indexOf(row), y: event.clientY, id: event.pointerId, moved: false};
    list.setPointerCapture(event.pointerId);
  });
  list.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved && Math.abs(event.clientY - drag.y) < 4) return;
    drag.moved = true;
    const below = [...list.children].find((row) => {
      if (row === drag.row) return false;
      const box = row.getBoundingClientRect();
      return event.clientY < box.top + box.height / 2;
    });
    list.insertBefore(drag.row, below ?? null);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    list.addEventListener(type, (event) => {
      if (drag?.id !== event.pointerId) return;
      const {row, from, moved} = drag;
      drag = null;
      if (moved) move(from, indexOf(row));
    });
  }
}

const arrows = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]};

// Base class of a node that keeps one layer for every wire into it (or image
// given by hand), with a sortable list of them.
//
// A layer is named after the node its wire comes from, and finds its saved
// settings by that name. Saved layers that no name matches, as in apps from
// 2012, go to new sources in order.
export class MmLayerList extends MmImageElement {
  static inputs = {
    image: {type: 'image', description: 'all of the images that go into the layers'},
  };
  static state = {layers: {type: 'json', description: 'order and placement of the layers'}};
  static css = `
    :is(mm-image-layers, mm-image-mapper) { display: flex; gap: 4px; min-height: 12em; }
    :is(mm-image-layers, mm-image-mapper) .mm-side { flex: 0 0 140px; overflow: auto; }
    :is(mm-image-layers, mm-image-mapper) .mm-view { flex: 1; min-width: 0; overflow: auto; }
    :is(mm-image-layers, mm-image-mapper) .mm-canvas { max-width: none; }
    :is(mm-image-layers, mm-image-mapper) ul { list-style: none; margin: 0; padding: 0; }
    :is(mm-image-layers, mm-image-mapper) li { border: 1px solid transparent; padding: 2px; }
    :is(mm-image-layers, mm-image-mapper) li.mm-selected { border-color: currentColor; }
    :is(mm-image-layers, mm-image-mapper) .mm-preview { vertical-align: middle; touch-action: none; cursor: grab; }
    :is(mm-image-layers, mm-image-mapper) .mm-alpha { width: 4em; }
  `;
  static fields = []; // saved per layer, besides name, visible and sort

  setup() {
    const {side, list, view} = this.render(`
      <div class="mm-side" data-ref="side"><ul data-ref="list"></ul></div>
      <div class="mm-view" data-ref="view"></div>`);
    Object.assign(this, {side, list, view});
    view.append(this.canvas);
    this.items = []; // the layers, bottom first
    this.waiting = []; // saved settings with no source yet
    this.sources = new Map(); // wire, or image set by hand → item
    this.deleted = new WeakSet(); // sources whose layer was deleted by hand
    this.selected = null;
    this.onKeydown = (event) => {
      const arrow = arrows[event.key];
      if (!arrow || !this.selected || !this.matches(':hover')) return;
      if (event.target.closest?.('input:not([type="checkbox"]), textarea, select')) return;
      event.preventDefault();
      this.nudge(...arrow);
    };
    reorderable(list, (from, to) => this.reorder(from, to));
    list.addEventListener('pointerdown', (event) => this.selectRow(event));
    list.addEventListener('focusin', (event) => this.selectRow(event));
    // Before any image: a wire may deliver ahead of the saved attributes
    const saved = this.getAttribute('layers');
    if (saved) this.onLayers(coerce('json', saved));
  }

  connected() {
    window.addEventListener('keydown', this.onKeydown, {capture: true});
  }

  disconnected() {
    window.removeEventListener('keydown', this.onKeydown, {capture: true});
  }

  onImage(image, wire) {
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    const source = wire ?? image;
    if (this.deleted.has(source)) return;
    let item = this.sources.get(source);
    const isNew = !item;
    if (isNew) item = {canvas: createCanvas(width, height)};
    // Keep a copy: the source may change its canvas without sending it
    copyImage(image, item.canvas);
    item.dirty = true;
    if (isNew) this.add(source, item);
    this.requestUpdate();
  }

  onLayers(layers) {
    if (!Array.isArray(layers)) return;
    const entries = layers.map((entry) => ({...entry}));
    for (const item of this.sources.values()) {
      Object.assign(item, entries.shift());
      this.showRow(item);
    }
    this.waiting = entries;
    this.items.sort((a, b) => a.sort - b.sort);
    this.renderList();
    this.requestUpdate();
  }

  wireRemoved(name, wire) {
    const item = this.sources.get(wire);
    this.deleted.delete(wire);
    if (!item) return;
    // Keep the settings, so plugging in again restores them
    this.waiting.unshift(this.record(item));
    this.sources.delete(wire);
    this.drop(item);
  }

  // --- for subclasses: where a new layer goes, extra markup of a row and
  // showing its values, and what the arrow keys do

  placement() {
    return {};
  }

  rowExtras() {
    return '';
  }

  showRow(item) {
    item.row.querySelector('.mm-visible').checked = item.visible;
    item.row.querySelector('.mm-name').textContent = item.name;
  }

  nudge() {}

  // --- the layers

  add(source, item) {
    const byName = this.waiting.findIndex((entry) => source.from && entry.name === source.from);
    const [saved] = this.waiting.splice(Math.max(0, byName), 1);
    const top = Math.max(this.items.length + 10, ...this.items.map((other) => other.sort + 1));
    // Images come in any order; a new layer goes under those of the wires after its own
    const isAfter = ([other]) =>
      source.localName === 'mm-wire' && other.localName === 'mm-wire' && isBefore(source, other);
    const above = [...this.sources].filter(isAfter).map(([, other]) => other.sort);
    const next = Math.min(...above);
    const below = Math.max(next - 1, ...this.items.map((other) => other.sort).filter((sort) => sort < next));
    Object.assign(item, {
      name: this.freeName(source),
      visible: true,
      sort: above.length ? (below + next) / 2 : top,
      ...this.placement(item.canvas),
      ...saved,
    });
    this.sources.set(source, item);
    this.items.push(item);
    this.items.sort((a, b) => a.sort - b.sort);
    this.makeRow(item);
    this.renderList();
    this.select(item);
    if (!saved) this.save();
  }

  // Deleted by hand: the source stays ignored
  discard(item) {
    for (const [source, other] of this.sources) {
      if (other !== item) continue;
      this.sources.delete(source);
      this.deleted.add(source);
    }
    this.drop(item);
    this.save();
  }

  drop(item) {
    this.items.splice(this.items.indexOf(item), 1);
    if (this.selected === item) this.select(null);
    this.renderList();
    this.requestUpdate();
  }

  freeName(source) {
    const taken = new Set([...this.items, ...this.waiting].map((item) => item.name));
    const name = source.from || source.id;
    if (name && !taken.has(name)) return name;
    let n = 1;
    while (taken.has(`layer ${n}`)) n++;
    return `layer ${n}`;
  }

  // What is saved of a layer
  record(item) {
    const keys = ['name', 'visible', 'sort', ...this.constructor.fields];
    return Object.fromEntries(keys.map((key) => [key, item[key]]));
  }

  save() {
    const layers = [...this.items, ...this.waiting].map((item) => this.record(item));
    this.persist(
      'layers',
      layers.sort((a, b) => a.sort - b.sort)
    );
  }

  reorder(from, to) {
    const topFirst = [...this.items].reverse();
    topFirst.splice(to, 0, ...topFirst.splice(from, 1));
    this.items = topFirst.reverse();
    this.items.forEach((item, i) => (item.sort = i + 1));
    this.renderList();
    this.save();
    this.requestUpdate();
  }

  select(item) {
    this.selected = item;
    for (const other of this.items) other.row.classList.toggle('mm-selected', other === item);
    this.requestUpdate();
  }

  // --- the list

  makeRow(item) {
    const row = document.createElement('li');
    row.title = 'drag to sort, select to move';
    row.innerHTML = `
      <input class="mm-visible" type="checkbox" title="visible">
      <canvas class="mm-preview" width="50" height="50"></canvas>
      <button type="button" class="mm-delete" title="delete layer">✕</button>
      <div><span class="mm-name"></span>
        <button type="button" data-move="-1" title="move up">↑</button>
        <button type="button" data-move="1" title="move down">↓</button></div>
      ${this.rowExtras()}`;
    row.querySelector('.mm-name').textContent = item.name;
    row.querySelector('.mm-visible').addEventListener('change', (event) => {
      item.visible = event.target.checked;
      this.save();
      this.requestUpdate();
    });
    row.querySelector('.mm-delete').addEventListener('click', () => this.discard(item));
    item.row = row;
    this.showRow(item);
  }

  // Top layer first
  renderList() {
    const rows = this.items.map((item) => item.row).reverse();
    this.list.replaceChildren(...rows);
    rows.forEach((row, i) => {
      row.querySelector('[data-move="-1"]').disabled = i === 0;
      row.querySelector('[data-move="1"]').disabled = i === rows.length - 1;
    });
  }

  selectRow(event) {
    if (event.target.closest('.mm-delete')) return;
    const item = this.items.find((other) => other.row === event.target.closest('li'));
    if (item) this.select(item);
  }

  drawPreviews() {
    for (const item of this.items) {
      if (!item.dirty) continue;
      item.dirty = false;
      const preview = item.row.querySelector('.mm-preview');
      const context = preview.getContext('2d');
      context.clearRect(0, 0, preview.width, preview.height);
      drawCover(context, item.canvas, preview.width, preview.height);
    }
  }
}
