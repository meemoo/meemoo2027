import {MmElement} from '../mm-element.js';
import {copyImage, isImage} from '../lib/image.js';

const fileSize = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)}kb` : `${Math.round((bytes / 1024 / 1024) * 10) / 10}mb`;

export class MmFileDownload extends MmElement {
  static info = {
    title: 'download',
    author: 'meemoo',
    description: 'lists what it gets, each with a link to download it',
  };
  static inputs = {
    file: {type: 'all', description: 'an image, which becomes a PNG, or a data url'},
    filename: {type: 'string', description: 'name of the files', default: 'meemoo.png'},
    clear: {type: 'bang', description: 'empty the list'},
  };
  static css = `
    mm-file-download { display: block; }
    mm-file-download figure { margin: 8px 0; }
    mm-file-download img { display: block; max-width: 100%; }
  `;

  setup() {
    const {list, status} = this.render(
      '<div class="mm-info" data-ref="status" role="status"></div><div data-ref="list"></div>'
    );
    Object.assign(this, {list, status});
  }

  onFile(file) {
    const url = isImage(file) ? copyImage(file).toDataURL() : String(file);
    // What a browser says of a canvas without a size, or one that is too large
    const isFile = /^data:.+,./.test(url);
    this.status.textContent = isFile ? '' : 'Could not make this file. Is it too large?';
    if (isFile) this.add(url);
  }

  // For the files that come
  onFilename() {}

  onClear() {
    this.list.replaceChildren();
    this.status.textContent = '';
  }

  add(url) {
    const {filename} = this.values;
    const figure = document.createElement('figure');
    figure.innerHTML = '<img alt=""><figcaption class="mm-info"><a></a></figcaption>';
    const image = figure.querySelector('img');
    if (url.startsWith('data:image/')) image.src = url;
    else image.remove();
    const link = figure.querySelector('a');
    link.href = url;
    link.download = filename;
    link.textContent = `download ${filename}`;
    link.after(` ${fileSize((url.length - url.indexOf(',') - 1) * 0.75)}`);
    this.list.prepend(figure);
  }
}
MmFileDownload.define('mm-file-download');
