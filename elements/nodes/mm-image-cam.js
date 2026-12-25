import {MmImageElement, drawCover, sizeOf} from '../lib/image.js';
import {deviceOptions, stopStream} from '../lib/media.js';

export class MmImageCam extends MmImageElement {
  static info = {title: 'cam', author: 'meemoo', description: 'webcam (HTML5 getUserMedia)'};
  static inputs = {
    width: {type: 'int', description: 'video width', min: 1, max: 1920, default: 500},
    height: {type: 'int', description: 'video height', min: 1, max: 1080, default: 500},
    fps: {
      type: 'number',
      description: 'frames per second to update the canvas',
      min: 0,
      max: 60,
      default: 30,
    },
    showOnionskin: {type: 'boolean', description: 'show/hide onionskin'},
    start: {type: 'bang', description: 'start the camera'},
    stop: {type: 'bang', description: 'stop the camera'},
    send: {type: 'bang', description: 'send the image'},
  };
  static outputs = {
    stream: {type: 'image', description: 'sends constant stream of images', retain: true},
    image: {type: 'image', description: 'sends image only when "send" is hit'},
  };
  static css = `
    mm-image-cam { display: block; }
    mm-image-cam [hidden] { display: none; }
    mm-image-cam .mm-cam-stack { position: relative; width: fit-content; max-width: 100%; }
    mm-image-cam .mm-cam-stack.mm-mirror { transform: scaleX(-1); }
    mm-image-cam .mm-onionskin {
      position: absolute; top: 0; left: 0; width: 100%; height: 100%; opacity: 0.5; pointer-events: none;
    }
  `;

  setup() {
    this.ui = this.render(`
      <div class="mm-cam-stack" data-ref="stack"><canvas class="mm-onionskin" data-ref="onionskin" hidden></canvas></div>
      <div>
        <button type="button" data-ref="startButton">start camera</button>
        <select data-ref="cameras" aria-label="camera" hidden></select>
        <button type="button" data-ref="sendButton" hidden>send</button>
        <button type="button" data-ref="stopButton" hidden>stop</button>
        <button type="button" data-ref="chooseButton">choose image</button>
        <input type="file" accept="image/*" data-ref="file" hidden>
        <br>
        <label><input type="checkbox" data-ref="mirror"> mirror preview</label>
        <label><input type="checkbox" data-ref="onionBox"> show onionskin</label>
      </div>
      <div class="mm-info" data-ref="info"></div>`);
    const {stack, startButton, cameras, sendButton, stopButton, chooseButton, file, mirror, onionBox} =
      this.ui;
    stack.prepend(this.canvas);

    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    for (const type of ['loadedmetadata', 'resize']) {
      this.video.addEventListener(type, () => this.showInfo());
    }
    // Counts the camera and file requests; only the newest one is used
    this.request = 0;

    startButton.addEventListener('click', () => this.onStart());
    stopButton.addEventListener('click', () => this.onStop());
    sendButton.addEventListener('click', () => this.onSend());
    chooseButton.addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      if (file.files[0]) this.loadImage(file.files[0]);
      file.value = '';
    });
    cameras.addEventListener('change', () => {
      this.cameraId = cameras.value;
      this.onStart();
    });
    mirror.addEventListener('change', () => stack.classList.toggle('mm-mirror', mirror.checked));
    onionBox.addEventListener('change', () => {
      this.persist('showOnionskin', onionBox.checked);
      this.onShowOnionskin(onionBox.checked);
    });

    if (!navigator.mediaDevices?.getUserMedia) {
      startButton.textContent = 'no cam access';
      startButton.disabled = true;
      this.warning = 'No camera access available in this browser.';
      this.showInfo();
    }
  }

  connected() {
    if (this.wanted) this.onStart();
  }

  disconnected() {
    this.release();
  }

  onWidth() {
    this.fit();
  }

  onHeight() {
    this.fit();
  }

  onShowOnionskin(show) {
    this.ui.onionBox.checked = show;
    this.ui.onionskin.hidden = !show;
  }

  async onStart() {
    if (!navigator.mediaDevices?.getUserMedia) return;
    this.release();
    const {request} = this;
    this.wanted = true;
    this.warning = '';
    this.showLive(true);
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: this.cameraId ? {exact: this.cameraId} : undefined,
          width: {ideal: 1920},
          height: {ideal: 1080},
        },
        audio: false,
      });
    } catch (error) {
      if (request !== this.request) return;
      this.cameraId = undefined;
      this.onStop();
      this.warning =
        error.name === 'NotAllowedError' ? '(denied webcam access)' : `(no webcam: ${error.name})`;
      this.showInfo();
      return;
    }
    if (request !== this.request) {
      stopStream(stream);
      return;
    }
    this.stream = stream;
    this.still = null;
    this.nextFrame = 0;
    const [track] = stream.getVideoTracks();
    track.addEventListener('ended', () => this.onStop());
    this.video.srcObject = stream;
    this.video.play().catch(() => {});
    this.listCameras(track.getSettings().deviceId);
  }

  onStop() {
    this.wanted = false;
    this.sendNext = false;
    this.release();
    this.showLive(false);
  }

  // Before the first frame is there, "send" waits for it
  onSend() {
    if (this.ready) {
      this.draw(this.video);
      this.snapshot();
    } else if (this.wanted) this.sendNext = true;
    else if (this.hasPicture) this.snapshot();
  }

  tick(time) {
    const fps = Math.min(this.values.fps, 60);
    if (!(fps > 0) || !this.ready || time < this.nextFrame - 2) return;
    this.nextFrame = Math.max(this.nextFrame + 1000 / fps, time);
    this.draw(this.video);
    this.emit('stream', this.canvas);
    if (this.sendNext) this.snapshot();
  }

  get ready() {
    return Boolean(this.stream && this.video.readyState >= 2 && this.video.videoWidth);
  }

  // Stop the camera and forget requests still under way.
  release() {
    this.request++;
    stopStream(this.stream);
    this.stream = null;
    this.video.srcObject = null;
  }

  async listCameras(current) {
    const options = await deviceOptions('videoinput', 'camera', current);
    this.ui.cameras.replaceChildren(...options);
    this.ui.cameras.hidden = !options.length;
  }

  // A chosen file takes the place of the camera
  async loadImage(file) {
    this.onStop();
    const {request} = this;
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.src = url;
    try {
      await image.decode();
    } catch {
      if (request !== this.request) return;
      this.warning = '(could not read that image)';
      this.showInfo();
      return;
    } finally {
      URL.revokeObjectURL(url);
    }
    if (request !== this.request) return;
    this.still = image;
    this.warning = '';
    this.draw(image);
    this.showInfo();
    this.emit('stream', this.canvas);
    this.emit('image', this.canvas);
  }

  // Both canvases at the output size
  fit() {
    const {width, height} = this.values;
    if (!width || !height) return;
    this.resizeCanvas(width, height, this.ui.onionskin);
    if (!this.resizeCanvas(width, height)) return;
    if (this.still) {
      this.draw(this.still);
      this.emit('stream', this.canvas);
    }
    this.showInfo();
  }

  draw(source) {
    const {width, height} = this.canvas;
    this.clearCanvas();
    drawCover(this.context, source, width, height);
    this.hasPicture = true;
  }

  // Send the picture, and leave it over the preview as an onionskin
  snapshot() {
    this.sendNext = false;
    const onion = this.ui.onionskin.getContext('2d');
    onion.clearRect(0, 0, this.ui.onionskin.width, this.ui.onionskin.height);
    onion.drawImage(this.canvas, 0, 0);
    this.emit('image', this.canvas);
  }

  showLive(live) {
    this.ui.startButton.hidden = this.ui.chooseButton.hidden = live;
    this.ui.stopButton.hidden = this.ui.sendButton.hidden = !live;
  }

  showInfo() {
    const input = sizeOf(this.stream ? this.video : this.still);
    const parts = [];
    if (input.width) {
      parts.push(`input: ${input.width}x${input.height}, output: ${this.canvas.width}x${this.canvas.height}`);
    }
    if (this.warning) parts.push(this.warning);
    this.ui.info.textContent = parts.join(' ');
  }
}
MmImageCam.define('mm-image-cam');
