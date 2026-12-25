import {MmElement} from '../mm-element.js';

const position = (hand, axis, range) => ({
  type: 'float',
  description: `${axis} ${range} of hand${hand} position`,
  retain: true,
});

// Talks to the Leap Motion service on this computer, which sends JSON frames.
export class MmUiLeap extends MmElement {
  static info = {title: 'leap', author: 'meemoo', description: 'leap motion hand tracker'};
  static outputs = {
    hand0x: position(0, 'x', 'left (-300) to right (300)'),
    hand0y: position(0, 'y', 'down(80) to up(900)'),
    hand0z: position(0, 'z', 'in(-300) to out(300)'),
    hand1x: position(1, 'x', 'left (-300) to right (300)'),
    hand1y: position(1, 'y', 'down(80) to up(900)'),
    hand1z: position(1, 'z', 'in(-300) to out(300)'),
    pointer0xz: {type: 'float', description: 'rotation on plane', retain: true},
    pointer1xz: {type: 'float', description: 'rotation on plane', retain: true},
  };
  static css = `mm-ui-leap { display: block; padding: 4px; }`;

  setup() {
    const {info, active} = this.render(`
      <div class="mm-info" data-ref="info"></div>
      <label><input type="checkbox" data-ref="active" checked> active</label>`);
    this.info = info;
    this.active = active;
    // Ticking the box again also retries a lost connection
    active.addEventListener('change', () => {
      if (active.checked && !this.socket) this.open();
    });
  }

  connected() {
    this.open();
  }

  disconnected() {
    if (!this.socket) return;
    this.socket.onclose = this.socket.onmessage = this.socket.onopen = null;
    this.socket.close();
    this.socket = this.frame = null;
  }

  // Only the newest frame, once per screen frame
  update() {
    const {hands = [], pointables = []} = this.frame || {};
    this.frame = null;
    hands.slice(0, 2).forEach(({palmPosition}, i) => {
      ['x', 'y', 'z'].forEach((axis, at) => this.emit(`hand${i}${axis}`, palmPosition[at]));
    });
    pointables.slice(0, 2).forEach(({direction}, i) => {
      if (direction)
        this.emit(`pointer${i}xz`, Math.atan2(direction[2], direction[0]) / (Math.PI * 2) - 0.25);
    });
  }

  open() {
    const socket = (this.socket = new WebSocket('ws://127.0.0.1:6437'));
    socket.onopen = () => (this.info.textContent = 'connected');
    socket.onclose = () => {
      this.socket = null;
      this.info.textContent = 'no Leap Motion service';
    };
    socket.onmessage = ({data}) => {
      const frame = JSON.parse(data);
      if (!frame.hands || !this.active.checked) return;
      this.frame = frame;
      this.requestUpdate();
    };
  }
}
MmUiLeap.define('mm-ui-leap');
