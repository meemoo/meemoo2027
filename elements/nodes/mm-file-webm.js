import {MmElement} from '../mm-element.js';
import {copyImage, createCanvas} from '../lib/image.js';
import {DownloadList, afterRemoval} from '../lib/blobs.js';
import {stopStream} from '../lib/media.js';

const types = ['video/webm;codecs=vp9', 'video/webm'];

export class MmFileWebm extends MmElement {
  static info = {title: 'webm', author: 'meemoo', description: 'encode canvas stream to WebM video'};
  static inputs = {
    image: {type: 'image', description: 'image to record'},
    fps: {type: 'int', description: 'framerate in frames per second', default: 30},
    start: {type: 'bang', description: 'start capturing frames into a video'},
    stop: {type: 'bang', description: 'stop capturing frames, save video'},
  };
  static outputs = {url: {type: 'string', description: 'local blob url of video'}};
  static css = `
    mm-file-webm { display: block; padding: 4px; }
    mm-file-webm video { display: block; max-width: 100%; }
  `;

  setup() {
    this.ui = this.render(`
      <div class="mm-info" data-ref="info" role="status"></div>
      <button type="button" data-ref="start" disabled>start capture</button>
      <button type="button" data-ref="stop" disabled>stop</button>
      <video data-ref="video" autoplay muted controls playsinline hidden></video>
      <div data-ref="videos"></div>`);
    this.downloads = new DownloadList(this.ui.videos);
    this.ui.start.addEventListener('click', () => this.onStart());
    this.ui.stop.addEventListener('click', () => this.onStop());
    if (!window.MediaRecorder) {
      this.ui.info.textContent = 'Unsupported browser: https://caniuse.com/mediarecorder';
    }
  }

  disconnected() {
    if (this.recorder) {
      this.recorder.onstop = null;
      this.onStop();
    }
    afterRemoval(this, () => {
      this.downloads.clear();
      this.ui.video.removeAttribute('src');
      this.ui.video.hidden = true;
    });
  }

  onImage() {
    this.ui.start.disabled = Boolean(this.recorder) || !window.MediaRecorder;
  }

  onStart() {
    const mimeType = window.MediaRecorder && types.find((type) => MediaRecorder.isTypeSupported(type));
    if (this.recorder || !this.values.image || !mimeType) return;
    // Frames are copied to a canvas of our own, so any kind of image can be
    // recorded, also when each frame is a different one
    this.canvas = createCanvas();
    this.canvas.getContext('2d'); // captureStream needs one, also without a first frame
    copyImage(this.values.image, this.canvas);
    const {fps} = this.values;
    const stream = this.canvas.captureStream(fps > 0 ? fps : 30);
    const recorder = (this.recorder = new MediaRecorder(stream, {mimeType}));
    const chunks = [];
    recorder.ondataavailable = ({data}) => data.size && chunks.push(data);
    recorder.onstop = () => this.save(new Blob(chunks, {type: 'video/webm'}));
    recorder.start();
    this.ui.start.disabled = true;
    this.ui.stop.disabled = false;
    this.ui.info.textContent = 'recording…';
    this.requestUpdate();
  }

  onStop() {
    const {recorder} = this;
    if (!recorder) return;
    this.recorder = null;
    recorder.stop();
    stopStream(recorder.stream);
    this.ui.start.disabled = false;
    this.ui.stop.disabled = true;
    this.ui.info.textContent = '';
  }

  // Every frame while recording
  update() {
    if (!this.recorder) return;
    copyImage(this.values.image, this.canvas);
    this.requestUpdate();
  }

  save(blob) {
    const size = `${Math.ceil(blob.size / 1024)}kb`;
    const url = this.downloads.add(blob, 'meemoo.webm', 'Download', ` ☙ ${size}`);
    this.ui.video.src = url;
    this.ui.video.hidden = false;
    this.emit('url', url);
  }
}
MmFileWebm.define('mm-file-webm');
