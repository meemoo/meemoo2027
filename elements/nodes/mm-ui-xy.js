import {MmElement} from '../mm-element.js';

const clamp = (number) => Math.min(1, Math.max(0, number));

export class MmUiXy extends MmElement {
  static info = {title: 'xy pad', author: 'meemoo', description: 'sends coordinates as percentage'};
  static inputs = {
    repeat: {
      type: 'boolean',
      description: 'send every frame while held, also when it holds still',
      default: false,
    },
  };
  static outputs = {
    x: {type: 'float', description: 'from 0 (left) to 1 (right)', retain: true},
    y: {type: 'float', description: 'from 0 (top) to 1 (bottom)', retain: true},
  };
  static css = `
    mm-ui-xy { display: block; height: 100%; min-height: 120px; }
    mm-ui-xy .mm-pad { position: relative; box-sizing: border-box; height: 100%; min-height: 120px;
      border: 1px solid; overflow: hidden; touch-action: none; user-select: none; cursor: crosshair; }
    mm-ui-xy .mm-marker { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-size: 20px; }
  `;

  setup() {
    const {pad, info, marker} = this.render(`
      <div class="mm-pad" data-ref="pad">
        <span class="mm-info" data-ref="info">(0.5,0.5)</span>
        <span class="mm-marker" data-ref="marker">+</span>
      </div>`);
    const move = (event) => {
      const point = this.pointerPosition(event, pad);
      const x = clamp(point.x / pad.offsetWidth);
      const y = clamp(point.y / pad.offsetHeight);
      marker.style.left = `${x * 100}%`;
      marker.style.top = `${y * 100}%`;
      info.textContent = `(${Math.round(x * 1000) / 1000},${Math.round(y * 1000) / 1000})`;
      this.point = {x, y};
      this.hasMoved = true;
      this.sendPoint();
    };
    this.held = new Set();
    pad.addEventListener('pointerdown', (event) => {
      pad.setPointerCapture(event.pointerId);
      this.held.add(event.pointerId);
      move(event);
      this.requestUpdate();
    });
    pad.addEventListener('pointermove', (event) => {
      if (this.held.has(event.pointerId)) move(event);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      pad.addEventListener(type, (event) => this.held.delete(event.pointerId));
    }
  }

  disconnected() {
    this.held.clear();
  }

  update() {
    if (!this.values.repeat || !this.held.size) return;
    if (!this.hasMoved) this.sendPoint();
    this.hasMoved = false;
    this.requestUpdate();
  }

  sendPoint() {
    this.emit('x', this.point.x);
    this.emit('y', this.point.y);
  }
}
MmUiXy.define('mm-ui-xy');
