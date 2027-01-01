import {MmElement} from '../mm-element.js';
import {copyImage, download, isImage, sizeOf} from '../lib/image.js';

const fileSize = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)}kb` : `${Math.round((bytes / 1024 / 1024) * 10) / 10}mb`;

// Not so is what a browser says of a canvas without a size, or one that is too large
const isFile = (url) => /^data:.+,./.test(url);

export class MmFileDownload extends MmElement {
  static info = {
    title: 'download',
    author: 'meemoo',
    description:
      'lists what it gets, each with a link to download it, or is a button that downloads the latest',
  };
  static inputs = {
    file: {type: 'all', description: 'an image, which becomes a PNG, or a data url'},
    filename: {type: 'string', description: 'name of the files', default: 'meemoo.png'},
    list: {
      type: 'boolean',
      description: 'list what comes; off for a button that downloads the latest, as it is when pressed',
      default: true,
    },
    label: {type: 'string', description: 'text on the button', default: 'download'},
    save: {type: 'bang', description: 'download the latest'},
    clear: {type: 'bang', description: 'empty the list, and forget the latest'},
  };
  static css = `
    mm-file-download { display: block; }
    mm-file-download figure { margin: 8px 0; }
    mm-file-download img { display: block; max-width: 100%; }
    mm-file-download > button { width: 100%; min-height: 2em; margin: 0; padding: 0; font-size: 120%; }
  `;

  setup() {
    const {files, status, button} = this.render(`
      <button type="button" data-ref="button" disabled></button>
      <div class="mm-info" data-ref="status" role="status"></div><div data-ref="files"></div>`);
    Object.assign(this, {files, status, button});
    button.addEventListener('click', () => this.onSave());
  }

  onFile(file) {
    this.status.textContent = '';
    this.button.disabled = isImage(file) && !sizeOf(file).width;
    // A live image comes every frame: the button only makes a file when it is pressed
    if (!this.values.list) return;
    const url = isImage(file) ? copyImage(file).toDataURL() : String(file);
    if (isFile(url)) this.add(url);
    else this.fail();
  }

  // For the files that come
  onFilename() {}

  onList(list) {
    if (list) this.button.remove();
    else this.prepend(this.button);
  }

  onLabel(label) {
    this.button.textContent = label;
  }

  onSave() {
    const {file, filename} = this.values;
    if (file === undefined) return;
    this.status.textContent = '';
    if (isImage(file)) {
      copyImage(file).toBlob((blob) => (blob ? download(blob, filename) : this.fail()));
    } else if (isFile(String(file))) {
      Object.assign(document.createElement('a'), {href: file, download: filename}).click();
    } else this.fail();
  }

  onClear() {
    delete this.values.file;
    this.button.disabled = true;
    this.files.replaceChildren();
    this.status.textContent = '';
  }

  fail() {
    this.status.textContent = 'Could not make this file. Is it too large?';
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
    this.files.prepend(figure);
  }
}
MmFileDownload.define('mm-file-download');
