import {MmElement} from '../mm-element.js';
import {sizeOf} from '../lib/image.js';
import {deviceOptions, stopStream} from '../lib/media.js';

// Only the camera: what is done with its picture, and the buttons, are other nodes.
export class MmVideoCamera extends MmElement {
  static info = {
    title: 'camera source',
    author: 'meemoo',
    description: 'the picture of a camera, and which cameras there are',
  };
  static inputs = {
    start: {type: 'bang', description: 'start the camera'},
    stop: {type: 'bang', description: 'stop the camera'},
    device: {type: 'string', description: 'which camera: one of those it sends'},
    fps: {type: 'number', description: 'pictures per second', min: 0, max: 60, default: 30},
  };
  static outputs = {
    stream: {type: 'image', description: 'the picture, again and again'},
    live: {type: 'boolean', description: 'true from start to stop', retain: true},
    cameras: {
      type: 'array',
      description: 'the cameras, each with value and label; known once one has started',
      retain: true,
    },
    device: {type: 'string', description: 'the camera in use', retain: true},
  };
  static css = `mm-video-camera { display: block; }`;

  // For CSS: the attribute "live" from start to stop, "unavailable" if there can be none
  setup() {
    this.info = this.render('<div class="mm-info" role="status" data-ref="info"></div>').info;
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    for (const type of ['loadedmetadata', 'resize']) {
      this.video.addEventListener(type, () => this.showInfo());
    }
    // Counts the times it was started; only the newest one counts
    this.request = 0;
    this.warning = '';
    if (!navigator.mediaDevices?.getUserMedia) {
      this.toggleAttribute('unavailable', true);
      this.showInfo('No camera access available in this browser.');
    }
  }

  connected() {
    if (this.wanted) this.onStart();
  }

  disconnected() {
    this.release();
  }

  onDevice(device) {
    if (device === this.current) return;
    this.current = device;
    if (this.wanted) this.onStart();
  }

  // Read when needed
  onFps() {}

  async onStart() {
    if (!navigator.mediaDevices?.getUserMedia) return;
    this.release();
    const {request} = this;
    this.wanted = true;
    this.setLive(true);
    this.showInfo('');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: this.current ? {exact: this.current} : undefined,
          width: {ideal: 1920},
          height: {ideal: 1080},
        },
        audio: false,
      });
    } catch (error) {
      if (request !== this.request) return;
      this.current = undefined;
      this.onStop();
      this.showInfo(
        error.name === 'NotAllowedError' ? '(denied webcam access)' : `(no webcam: ${error.name})`
      );
      return;
    }
    if (request !== this.request) {
      stopStream(stream);
      return;
    }
    this.stream = stream;
    this.nextFrame = 0;
    const [track] = stream.getVideoTracks();
    track.addEventListener('ended', () => this.onStop());
    this.video.srcObject = stream;
    this.video.play().catch(() => {});
    this.current = track.getSettings().deviceId;
    if (this.current) this.emit('device', this.current);
    // They only have names after a person has allowed one
    const options = await deviceOptions('videoinput', 'camera');
    this.emit(
      'cameras',
      options.map(({value, label}) => ({value, label}))
    );
  }

  onStop() {
    this.wanted = false;
    this.release();
    this.setLive(false);
  }

  tick(time) {
    const fps = Math.min(this.values.fps, 60);
    if (!(fps > 0) || !this.stream || this.video.readyState < 2 || !this.video.videoWidth) return;
    if (time < this.nextFrame - 2) return;
    this.nextFrame = Math.max(this.nextFrame + 1000 / fps, time);
    this.emit('stream', this.video);
  }

  // Stop the camera and forget requests still under way.
  release() {
    this.request++;
    stopStream(this.stream);
    this.stream = null;
    this.video.srcObject = null;
  }

  setLive(live) {
    this.toggleAttribute('live', live);
    this.emit('live', live);
  }

  showInfo(warning = this.warning) {
    this.warning = warning;
    const {width, height} = sizeOf(this.stream ? this.video : null);
    this.info.textContent = warning || (width ? `camera: ${width}x${height}` : '');
  }
}
MmVideoCamera.define('mm-video-camera');
