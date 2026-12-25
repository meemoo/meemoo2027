// A fragment shader over an image. Every node draws on the same WebGL context
// (browsers allow a page only a handful), so copy the result at once.
import {MmImageElement, createCanvas, setSize, sizeOf} from './image.js';

const vertex = `
  attribute vec2 position;
  varying vec2 vTexCoord;
  void main() {
    vTexCoord = position * 0.5 + 0.5;
    gl_Position = vec4(position, 0.0, 1.0);
  }`;

let shared;

function webgl() {
  if (shared && !shared.gl.isContextLost()) return shared;
  const canvas = createCanvas();
  const gl = canvas.getContext('webgl', {premultipliedAlpha: false, preserveDrawingBuffer: true});
  if (!gl) throw new Error('WebGL is not available');
  // One triangle that covers the whole canvas
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  // Any image size, not only powers of two
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  return (shared = {canvas, gl, programs: new Map()});
}

// Compiles and links the two shaders. The named attributes get locations 0, 1, …
export function createProgram(gl, vertex, fragment, attributes) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  attributes.forEach((name, location) => gl.bindAttribLocation(program, location, name));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader));
    throw new Error(`shader: ${logs.join('')}${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

// The shader reads `source` at vTexCoord (0,0 is bottom left). Uniforms are
// numbers or 3×3 matrices. Without an image the source is black.
export function runShader(fragment, {image, width, height, uniforms = {}}) {
  const {canvas, gl, programs} = webgl();
  if (!programs.has(fragment)) programs.set(fragment, createProgram(gl, vertex, fragment, ['position']));
  const program = programs.get(fragment);
  setSize(canvas, width, height);
  gl.viewport(0, 0, width, height);
  gl.useProgram(program);
  if (image) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  } else {
    const black = new Uint8Array([0, 0, 0, 255]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, black);
  }
  for (const [name, value] of Object.entries(uniforms)) {
    const location = gl.getUniformLocation(program, name);
    if (typeof value === 'number') gl.uniform1f(location, value);
    else gl.uniformMatrix3fv(location, false, value);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return canvas;
}

// Base class of an image effect: a subclass has `static fragment` and returns
// its values from uniforms().
export class MmShaderElement extends MmImageElement {
  uniforms() {
    return {};
  }

  update() {
    const {image} = this.values;
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    const uniforms = this.uniforms();
    const result = runShader(this.constructor.fragment, {image, width, height, uniforms});
    this.resizeCanvas(width, height);
    this.clearCanvas();
    this.context.drawImage(result, 0, 0);
    this.emit('image', this.canvas);
  }
}
