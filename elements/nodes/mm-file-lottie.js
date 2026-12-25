import {MmElement} from '../mm-element.js';
import {DownloadList, afterRemoval} from '../lib/blobs.js';

// Modified from https://observablehq.com/@forresto/video-to-lottie
function animationToLottie({width, height, fps, frames}, quality) {
  const center = [Math.floor(width / 2), Math.floor(height / 2), 0];
  const still = (ix, k) => ({a: 0, k, ix});
  return {
    v: '5.5.2',
    fr: fps,
    ip: 0,
    op: frames.length,
    w: width,
    h: height,
    nm: '@forresto/movie-to-lottie',
    ddd: 0,
    assets: frames.map((frame, i) => ({
      id: 'fr_' + i,
      w: width,
      h: height,
      u: '',
      p: frame.toDataURL('image/jpeg', quality),
      e: 1,
    })),
    layers: frames.map((frame, i) => ({
      ddd: 0,
      ind: i + 1,
      ty: 2,
      nm: `fr_${i}.jpg`,
      cl: 'jpg',
      refId: 'fr_' + i,
      sr: 1,
      ks: {
        o: still(11, 100),
        r: still(10, 0),
        p: still(2, center),
        a: still(1, center),
        s: still(6, [100, 100, 100]),
      },
      ao: 0,
      ip: i,
      op: i + 1,
      st: i,
      bm: 0,
    })),
    markers: [],
  };
}

export class MmFileLottie extends MmElement {
  static info = {title: 'lottie', author: 'meemoo', description: 'encode animation to lottie.json file'};
  static inputs = {
    animation: {type: 'animation', description: 'animation to compile'},
    quality: {type: 'number', description: 'jpg quality', default: 0.85, min: 0, max: 1, step: 0.001},
    build: {type: 'bang', description: 'compile lottie.json file and prompt download'},
    clear: {type: 'bang', description: 'forget the animation and the generated files'},
  };
  static outputs = {url: {type: 'string', description: 'local blob url of lottie.json file'}};
  static css = `mm-file-lottie { display: block; padding: 4px; }`;

  setup() {
    this.ui = this.render('<div class="mm-info" data-ref="info">...</div><div data-ref="files"></div>');
    this.downloads = new DownloadList(this.ui.files);
  }

  disconnected() {
    afterRemoval(this, () => this.downloads.clear());
  }

  onAnimation(animation) {
    const count = animation?.frames?.length;
    this.ui.info.textContent = count ? `${animation.width}x${animation.height}, ${count} frames` : '...';
  }

  onBuild() {
    const {animation, quality} = this.values;
    if (!animation?.frames?.length) return;
    const blob = new Blob([JSON.stringify(animationToLottie(animation, quality))], {
      type: 'application/json',
    });
    const size = `${animation.frames.length} frames, ${Math.ceil(blob.size / 1024)}kb`;
    const url = this.downloads.add(blob, 'meemoo.lottie.json', `Download meemoo.lottie.json (${size})`);
    this.emit('url', url);
  }

  onClear() {
    this.downloads.clear();
    delete this.values.animation;
    this.ui.info.textContent = '...';
  }
}
MmFileLottie.define('mm-file-lottie');
