import {MmImageElement} from '../lib/image.js';
import {reorderable} from '../lib/layers.js';

export class MmViewLayers extends MmImageElement {
  static info = {
    title: 'layers',
    author: 'meemoo',
    description: 'can get any of the canvases in the graph and make a stack of them',
  };
  static outputs = {};
  static css = `
    mm-view-layers { display: block; }
    mm-view-layers .mm-canvas { width: 100%; }
    mm-view-layers ul { list-style: none; margin: 0; padding: 0; }
    mm-view-layers li span { touch-action: none; cursor: grab; }
  `;

  setup() {
    const {list, refresh} = this.render(`
      <div class="mm-info">deprecated: use the image layers node instead</div>
      <ul data-ref="list"></ul>
      <button type="button" data-ref="refresh">refresh</button>`);
    this.list = list;
    this.nodes = []; // bottom first, as listed
    this.shown = new Set();
    refresh.addEventListener('click', () => this.refresh());
    reorderable(list, (from, to) => {
      this.nodes.splice(to, 0, ...this.nodes.splice(from, 1));
      this.renderList();
    });
  }

  connected() {
    // Give the other nodes of a loading app time to appear
    this.timer = setTimeout(() => this.refresh(), 1000);
  }

  disconnected() {
    clearTimeout(this.timer);
  }

  // Sources don't say when they change, so follow them every frame
  tick() {
    if (this.shown.size) this.draw();
  }

  // Every node of the graph that has a canvas, keeping the order of those listed
  refresh() {
    const root = this.closest('mm-graph') ?? document.body;
    const found = [...root.querySelectorAll('*')].filter(
      (element) => element !== this && element.canvas instanceof HTMLCanvasElement
    );
    this.nodes = [
      ...this.nodes.filter((node) => found.includes(node)),
      ...found.filter((node) => !this.nodes.includes(node)),
    ];
    for (const node of this.shown) if (!found.includes(node)) this.shown.delete(node);
    this.renderList();
  }

  renderList() {
    this.list.replaceChildren(
      ...this.nodes.map((node, i) => {
        const row = document.createElement('li');
        row.innerHTML = `<input type="checkbox" title="visible"> <span></span>
          <button type="button" data-move="-1" title="move up">↑</button>
          <button type="button" data-move="1" title="move down">↓</button>`;
        const box = row.querySelector('input');
        box.checked = this.shown.has(node);
        box.addEventListener('change', () => {
          if (box.checked) this.shown.add(node);
          else this.shown.delete(node);
          this.draw();
        });
        row.querySelector('span').textContent = `${node.localName.replace('mm-', '')} ${node.id}`;
        row.querySelector('[data-move="-1"]').disabled = i === 0;
        row.querySelector('[data-move="1"]').disabled = i === this.nodes.length - 1;
        return row;
      })
    );
    this.draw();
  }

  // Every layer is as wide as the view
  draw() {
    const layers = this.nodes
      .filter((node) => this.shown.has(node) && node.isConnected)
      .map((node) => node.canvas)
      .filter((canvas) => canvas.width && canvas.height);
    const width = Math.max(1, ...layers.map((canvas) => canvas.width));
    const heights = layers.map((canvas) => (canvas.height * width) / canvas.width);
    this.resizeCanvas(width, Math.max(1, ...heights));
    this.clearCanvas();
    layers.forEach((canvas, i) => this.context.drawImage(canvas, 0, 0, width, heights[i]));
  }
}
MmViewLayers.define('mm-view-layers');
