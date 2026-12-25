import {createCanvas} from '../lib/image.js';
import {MmLayerList} from '../lib/layers.js';
import {createProgram} from '../lib/shader.js';

const corners = [0, 1, 2, 3]; // top left, top right, bottom left, bottom right

const vertex = `
  attribute vec3 point;
  attribute vec2 uv;
  uniform vec2 size;
  varying vec2 at;
  void main() {
    at = uv;
    vec2 clip = point.xy / size * vec2(2.0, -2.0) + vec2(-1.0, 1.0);
    gl_Position = vec4(clip * point.z, 0.0, point.z);
  }`;
const fragment = `
  precision mediump float;
  uniform sampler2D image;
  varying vec2 at;
  void main() {
    gl_FragColor = texture2D(image, at);
  }`;

// Draws images onto four-cornered shapes with true perspective: the GPU
// corrects for the w of each corner. The weights are those of the projective
// square-to-quad mapping (Paul Heckbert, 1989; see also MvG's explanation,
// https://math.stackexchange.com/a/339033/78081).
function createWarper() {
  const canvas = createCanvas();
  const gl = canvas.getContext('webgl');
  const program = createProgram(gl, vertex, fragment, ['point', 'uv']);
  gl.useProgram(program);
  // Per corner: x, y, w, then the texture's u, v
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  [
    [3, 0],
    [2, 12],
  ].forEach(([length, offset], location) => {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, length, gl.FLOAT, false, 20, offset);
  });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const size = gl.getUniformLocation(program, 'size');

  return {
    canvas,
    render(width, height, layers) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(size, width, height);
      for (const layer of layers) {
        const w = cornerWeights(layer);
        const vertices = corners.flatMap((i) => [layer['x' + i], layer['y' + i], w[i], i % 2, i >> 1]);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STREAM_DRAW);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, layer.canvas);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
    close() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

function cornerWeights({x0, y0, x1, y1, x2, y2, x3, y3}) {
  const dx1 = x1 - x3,
    dx2 = x2 - x3,
    sx = x0 - x1 + x3 - x2;
  const dy1 = y1 - y3,
    dy2 = y2 - y3,
    sy = y0 - y1 + y3 - y2;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  const w = [1, 1 + g, 1 + h, 1 + g + h];
  // A folded or flat shape has no perspective
  return w.every((value) => value > 0 && Number.isFinite(value)) ? w : [1, 1, 1, 1];
}

function contains(layer, {x, y}) {
  const around = [0, 1, 3, 2];
  let inside = false;
  around.forEach((i, n) => {
    const j = around[(n + 1) % 4];
    const [ax, ay, bx, by] = [layer['x' + i], layer['y' + i], layer['x' + j], layer['y' + j]];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
  });
  return inside;
}

export class MmImageMapper extends MmLayerList {
  static info = {
    title: 'mapper',
    author: 'meemoo',
    description: 'projection mapping: warp images by their corners',
  };
  static outputs = {};
  static css = `
    mm-image-mapper .mm-stage { position: relative; width: max-content; }
    mm-image-mapper .mm-canvas { background: black; }
    mm-image-mapper .mm-point {
      position: absolute; width: 16px; height: 16px; margin: -8px 0 0 -8px; box-sizing: border-box;
      border: 2px solid white; border-radius: 50%; box-shadow: 0 0 0 1px black;
      touch-action: none; cursor: move;
    }
    mm-image-mapper .mm-point.mm-selected { background: white; }
    mm-image-mapper .mm-point[hidden] { display: none; }
  `;
  static fields = corners.flatMap((i) => ['x' + i, 'y' + i]);

  setup() {
    super.setup();
    const stage = document.createElement('div');
    stage.className = 'mm-stage';
    this.view.append(stage);
    stage.append(this.canvas);
    this.handles = corners.map((i) => {
      const handle = document.createElement('div');
      handle.className = 'mm-point';
      handle.title = ['top-left', 'top-right', 'bottom-left', 'bottom-right'][i];
      handle.hidden = true;
      this.dragCorner(handle, i);
      stage.append(handle);
      return handle;
    });
    const deselect = document.createElement('button');
    deselect.type = 'button';
    deselect.textContent = 'deselect';
    deselect.addEventListener('click', () => this.select(null));
    this.side.append(deselect);
    this.canvas.addEventListener('pointerdown', (event) => {
      const at = this.pointerPosition(event, this.canvas);
      const hit = this.items.findLast((item) => item.visible && contains(item, at));
      if (hit) this.select(hit);
    });
  }

  disconnected() {
    super.disconnected();
    this.warper?.close();
    this.warper = null;
  }

  update() {
    // Large enough for every corner
    const extent = (axis) =>
      Math.min(4096, Math.max(500, ...this.items.flatMap((item) => corners.map((i) => item[axis + i]))));
    const width = Math.ceil(extent('x'));
    const height = Math.ceil(extent('y'));
    this.resizeCanvas(width, height);
    this.clearCanvas();
    const visible = this.items.filter((item) => item.visible);
    if (visible.length) {
      this.warper ||= createWarper();
      this.warper.render(width, height, visible);
      this.context.drawImage(this.warper.canvas, 0, 0);
    }
    this.showHandles();
    this.drawPreviews();
  }

  placement({width, height}) {
    return {x0: 0, y0: 0, x1: width, y1: 0, x2: 0, y2: height, x3: width, y3: height};
  }

  select(item) {
    if (item !== this.selected) this.corner = null;
    super.select(item);
  }

  // Arrows move the corner last dragged, or else the whole layer
  nudge(dx, dy) {
    for (const i of this.corner === null ? corners : [this.corner]) {
      this.selected['x' + i] += dx;
      this.selected['y' + i] += dy;
    }
    this.save();
    this.requestUpdate();
  }

  // At its own size in the second window, so that the pixels stay where they are
  popout() {
    super.popout();
    const mirror = this._popup?.document.querySelector('canvas');
    if (mirror) mirror.style.cssText = 'display:block';
  }

  showHandles() {
    this.handles.forEach((handle, i) => {
      handle.hidden = !this.selected;
      handle.classList.toggle('mm-selected', this.corner === i);
      if (!this.selected) return;
      handle.style.left = this.selected['x' + i] + 'px';
      handle.style.top = this.selected['y' + i] + 'px';
    });
  }

  dragCorner(handle, i) {
    let grab = null;
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !this.selected) return;
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      this.corner = i;
      const at = this.pointerPosition(event, this.canvas);
      grab = {x: at.x - this.selected['x' + i], y: at.y - this.selected['y' + i]};
      this.requestUpdate();
    });
    handle.addEventListener('pointermove', (event) => {
      if (!grab || !this.selected) return;
      const at = this.pointerPosition(event, this.canvas);
      this.selected['x' + i] = Math.round(at.x - grab.x);
      this.selected['y' + i] = Math.round(at.y - grab.y);
      this.requestUpdate();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      handle.addEventListener(type, () => {
        if (grab) this.save();
        grab = null;
      });
    }
  }
}
MmImageMapper.define('mm-image-mapper');
