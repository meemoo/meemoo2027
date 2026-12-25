import {MmElement} from '../mm-element.js';
import {setSize, sizeOf} from '../lib/image.js';
import {createFaceTracker} from '../vendor/headtrackr.js';

const coordinate = (description) => ({type: 'float', description, retain: true});

export class MmUiFacetracker extends MmElement {
  static info = {
    title: 'facetracker',
    author: 'meemoo',
    description: 'checks image for face, sends coordinates',
  };
  static inputs = {image: {type: 'image', description: 'image to analyse'}};
  static outputs = {
    faceRect: {type: 'array:f4', description: 'a rectangle array with x, y, width, height', retain: true},
    x: coordinate('x of center of face'),
    y: coordinate('y of center of face'),
    width: coordinate('width of face'),
    height: coordinate('height of face'),
  };
  static css = `mm-ui-facetracker { display: block; padding: 4px; }`;

  setup() {
    this.info = this.render('<div class="mm-info" data-ref="info"></div>').info;
    this.canvas = document.createElement('canvas');
    this.context = this.canvas.getContext('2d', {willReadFrequently: true});
    this.findFace = createFaceTracker();
  }

  // Tracking is slow: at most once per screen frame, with the newest image
  onImage() {
    this.fresh = true;
    this.requestUpdate();
  }

  update() {
    if (!this.fresh) return;
    this.fresh = false;
    const {image} = this.values;
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    setSize(this.canvas, width, height);
    this.context.drawImage(image, 0, 0, width, height);
    const {status, face} = this.findFace(this.canvas);
    this.info.textContent = status;
    if (!face) return;
    const {x, y} = face;
    this.emit('faceRect', [
      x - Math.round(face.width / 2),
      y - Math.round(face.height / 2),
      face.width,
      face.height,
    ]);
    this.emit('x', x);
    this.emit('y', y);
    this.emit('width', face.width);
    this.emit('height', face.height);
  }
}
MmUiFacetracker.define('mm-ui-facetracker');
