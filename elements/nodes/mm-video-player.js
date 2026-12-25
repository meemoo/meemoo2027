import {MmElement} from '../mm-element.js';
import {copyImage, createCanvas} from '../lib/image.js';
import {afterRemoval} from '../lib/blobs.js';

const frame = 1 / 30;

export class MmVideoPlayer extends MmElement {
  static info = {title: 'video', author: 'meemoo', description: 'HTML5 video player'};
  static inputs = {
    url: {
      type: 'string',
      description:
        'video file, or space-separated list of urls for different formats (https://…webm https://…mp4)',
    },
    play: {type: 'bang', description: 'play the video'},
    pause: {type: 'bang', description: 'pause the video'},
    time: {type: 'float', description: 'skip to time'},
    volume: {type: 'float', description: 'volume, 0 to 1', min: 0, max: 1, default: 1},
    muted: {type: 'boolean', description: 'silence the video', default: false},
    autoplay: {type: 'boolean', description: 'play as soon as it loads', default: false},
    loop: {type: 'boolean', description: 'start again at the end', default: false},
    forward: {type: 'bang', description: 'skip video forward (depends on browser/codec)'},
    back: {type: 'bang', description: 'skip video back (depends on browser/codec)'},
    send: {type: 'bang', description: 'send the image'},
  };
  static outputs = {
    stream: {type: 'image', description: 'sends constant stream of images', retain: true},
    image: {type: 'image', description: 'sends image only when "send" is hit'},
    time: {type: 'float', description: 'currentTime of video', retain: true},
    ended: {type: 'bang', description: 'sends on video ended event'},
  };
  static css = `
    mm-video-player { display: block; }
    mm-video-player video { display: block; max-width: 100%; }
  `;

  setup() {
    const refs = this.render(`
      <video controls playsinline crossorigin="anonymous" data-ref="video"></video>
      <div>
        <button type="button" data-ref="play">play</button>
        <button type="button" data-ref="pause">pause</button>
        <button type="button" data-ref="send">send</button>
        <button type="button" data-ref="back">back</button>
        <button type="button" data-ref="forward">forward</button>
        <button type="button" data-ref="choose">choose file</button>
        <input type="file" accept="video/*" data-ref="file" hidden>
      </div>
      <div class="mm-info" data-ref="info"></div>`);
    const {video, file, info} = refs;
    this.video = video;
    this.info = info;
    this.canvas = createCanvas();

    for (const name of ['play', 'pause', 'send', 'back', 'forward']) {
      refs[name].addEventListener('click', () => this.receive(name));
    }
    refs.choose.addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      if (file.files[0]) this.loadFile(file.files[0]);
      file.value = '';
    });

    video.addEventListener('loadstart', () => (this.lastTime = null));
    video.addEventListener('seeked', () => (this.lastTime = null));
    video.addEventListener('loadedmetadata', () => (info.textContent = ''));
    video.addEventListener('ended', () => this.emit('ended', true));
    // Captured: with several sources the error fires on a <source>
    video.addEventListener(
      'error',
      () => {
        info.textContent =
          '( ;_;) We can’t load this video. If it is on another site, its host needs to enable CORS (enable-cors.org).';
      },
      true
    );
  }

  connected() {
    // Released when the node left the page
    if (this.file && !this.fileUrl) this.loadFile(this.file);
    if (this.resume) this.onPlay();
  }

  disconnected() {
    this.resume = !this.video.paused;
    this.video.pause();
    afterRemoval(this, () => this.revoke());
  }

  onUrl(url) {
    if (url === this.loaded) return;
    this.loaded = url;
    this.file = null;
    this.revoke();
    this.video.replaceChildren();
    this.video.removeAttribute('src');
    const urls = url.trim().split(/\s+/);
    if (urls.length === 1) {
      if (urls[0]) this.video.src = urls[0];
    } else {
      this.video.append(...urls.map((src) => Object.assign(document.createElement('source'), {src})));
    }
    this.video.load();
  }

  onPlay() {
    this.video.play().catch(() => {}); // no source, or blocked until a click
  }

  onPause() {
    this.video.pause();
  }

  onTime(time) {
    this.video.currentTime = time;
  }

  onVolume(volume) {
    this.video.volume = Math.min(1, Math.max(0, volume));
  }

  onMuted(muted) {
    this.video.muted = muted;
  }

  onAutoplay(autoplay) {
    this.video.autoplay = autoplay;
  }

  onLoop(loop) {
    this.video.loop = loop;
  }

  onForward() {
    this.step(frame);
  }

  onBack() {
    this.step(-frame);
  }

  // While playing or seeking, the next frame that is there
  onSend() {
    if (this.video.paused && this.ready) {
      copyImage(this.video, this.canvas);
      this.emit('image', this.canvas);
    } else this.sendNext = true;
  }

  tick() {
    const {currentTime} = this.video;
    if (!this.ready || (currentTime === this.lastTime && !this.sendNext)) return;
    const moved = currentTime !== this.lastTime;
    this.lastTime = currentTime;
    copyImage(this.video, this.canvas);
    if (moved) this.emit('stream', this.canvas);
    if (this.sendNext) {
      this.sendNext = false;
      this.emit('image', this.canvas);
    }
    if (moved) this.emit('time', currentTime);
  }

  get ready() {
    return this.video.readyState >= 2 && this.video.videoWidth > 0 && !this.video.seeking;
  }

  step(seconds) {
    this.video.pause();
    this.video.currentTime += seconds;
  }

  loadFile(file) {
    this.revoke();
    this.file = file;
    this.loaded = null;
    this.fileUrl = URL.createObjectURL(file);
    this.video.replaceChildren();
    this.video.src = this.fileUrl;
  }

  // Let go of a chosen file
  revoke() {
    if (!this.fileUrl) return;
    this.video.removeAttribute('src');
    this.video.load();
    URL.revokeObjectURL(this.fileUrl);
    this.fileUrl = null;
  }
}
MmVideoPlayer.define('mm-video-player');
