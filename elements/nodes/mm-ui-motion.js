import {MmElement} from '../mm-element.js';

export class MmUiMotion extends MmElement {
  static info = {
    title: 'motion',
    author: 'meemoo',
    description: 'sends device motion (accelerometer) data as percentage',
  };
  static outputs = {
    tiltLR: {type: 'float', description: 'left-right tilt, normalized to 0.0 - 1.0', retain: true},
    tiltFB: {type: 'float', description: 'front-back tilt, normalized to 0.0 - 1.0', retain: true},
  };
  static css = `
    mm-ui-motion { display: block; padding: 4px; }
    mm-ui-motion .mm-tilt { width: 100px; height: 100px; margin: 8px auto; border: 1px dotted;
      font-size: 80px; line-height: 100px; text-align: center; }
  `;

  setup() {
    const {info, tilt, active, allow} = this.render(`
      <div class="mm-info" data-ref="info"></div>
      <button type="button" data-ref="allow" hidden>allow motion</button>
      <div class="mm-tilt" data-ref="tilt">↑</div>
      <label><input type="checkbox" data-ref="active" checked> active</label>`);
    // iOS asks the person first, and only after a tap
    if (window.DeviceOrientationEvent?.requestPermission) {
      allow.hidden = false;
      allow.addEventListener('click', async () => {
        const answer = await DeviceOrientationEvent.requestPermission().catch(() => 'denied');
        allow.hidden = answer === 'granted';
        info.textContent = answer === 'granted' ? '' : 'motion not allowed';
      });
    }
    if (!window.DeviceOrientationEvent) info.textContent = 'deviceorientation not supported';
    this.orient = ({gamma, beta}) => {
      // A device without a sensor sends one event with nulls
      if (!active.checked || gamma === null || beta === null) return;
      // gamma is left to right in degrees, beta front to back
      allow.hidden = true;
      this.emit('tiltLR', gamma / 180 + 0.5);
      this.emit('tiltFB', beta / 180 + 0.5);
      tilt.style.transform = `rotateZ(${gamma}deg) rotateX(${beta}deg)`;
    };
  }

  connected() {
    window.addEventListener('deviceorientation', this.orient, true);
  }

  disconnected() {
    window.removeEventListener('deviceorientation', this.orient, true);
  }
}
MmUiMotion.define('mm-ui-motion');
