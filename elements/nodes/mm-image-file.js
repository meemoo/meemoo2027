import {MmElement} from '../mm-element.js';

export class MmImageFile extends MmElement {
  static info = {title: 'choose image', author: 'meemoo', description: 'an image from this device'};
  static inputs = {
    label: {type: 'string', description: 'text on the button', default: 'choose image'},
    send: {type: 'bang', description: 'send the image again'},
  };
  static outputs = {
    chosen: {type: 'bang', description: 'an image was chosen, and comes next'},
    image: {type: 'image', description: 'the image', retain: true},
  };
  static css = `
    mm-image-file { display: block; padding: 4px; }
    mm-image-file [hidden] { display: none; }
  `;

  setup() {
    const {button, file, info} = this.render(`
      <button type="button" data-ref="button"></button>
      <input type="file" accept="image/*" data-ref="file" hidden>
      <span class="mm-info" role="status" data-ref="info"></span>`);
    Object.assign(this, {button, info});
    button.addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      if (file.files[0]) this.load(file.files[0]);
      file.value = '';
    });
  }

  onLabel(label) {
    this.button.textContent = label;
  }

  onSend() {
    if (this.image) this.emit('image', this.image);
  }

  async load(file) {
    const image = (this.loading = new Image());
    const url = URL.createObjectURL(file);
    image.src = url;
    try {
      await image.decode();
    } catch {
      if (this.loading === image) this.info.textContent = '(could not read that image)';
      return;
    } finally {
      URL.revokeObjectURL(url);
    }
    // Another was chosen meanwhile
    if (this.loading !== image) return;
    this.info.textContent = '';
    this.image = image;
    this.emit('chosen', true);
    this.emit('image', image);
  }
}
MmImageFile.define('mm-image-file');
