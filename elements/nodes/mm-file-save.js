import {MmElement} from '../mm-element.js';
import {copyImage, download, sizeOf} from '../lib/image.js';

export class MmFileSave extends MmElement {
  static info = {
    title: 'save image',
    author: 'forresto',
    description: 'a button that saves the image as a PNG',
  };
  static inputs = {
    image: {type: 'image', description: 'image to save'},
    label: {type: 'string', description: 'text on the button', default: 'save image'},
    filename: {type: 'string', description: 'name of the file', default: 'meemoo.png'},
    save: {type: 'bang', description: 'press the button'},
  };
  static css = `
    mm-file-save { display: block; min-height: 2em; }
    mm-file-save > button { width: 100%; height: 100%; margin: 0; padding: 0; font-size: 120%; }
  `;

  setup() {
    this.button = this.render('<button type="button" data-ref="button" disabled></button>').button;
    this.button.addEventListener('click', () => this.onSave());
  }

  onLabel(label) {
    this.button.textContent = label;
  }

  // For the next file
  onFilename() {}

  // As it is now: the image may go on changing
  onSave() {
    const {image, filename} = this.values;
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    copyImage(image).toBlob((blob) => {
      if (blob) download(blob, filename);
      else this.button.textContent = 'too large to save';
    });
  }

  update() {
    this.button.disabled = !sizeOf(this.values.image).width;
  }
}
MmFileSave.define('mm-file-save');
