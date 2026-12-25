import {MmImageElement, sizeOf} from '../lib/image.js';
import {runShader} from '../lib/shader.js';

const width = 800;
const height = 600;
const radians = Math.PI / 180;

// Column-major 3×3 matrices
const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const multiply = (a, b) =>
  b.map((_, i) => [0, 1, 2].reduce((sum, k) => sum + a[k * 3 + (i % 3)] * b[i - (i % 3) + k], 0));
function rotateX(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [1, 0, 0, 0, c, s, 0, -s, c];
}
function rotateY(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c, 0, -s, 0, 1, 0, s, 0, c];
}
function rotateZ(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c, s, 0, -s, c, 0, 0, 0, 1];
}

// A ray per pixel against a sphere of radius 2 at (0, 0, distance), seen with a
// 45° field of view. The texture wraps once around, its top at the north pole.
const fragment = `
  precision highp float;
  varying vec2 vTexCoord;
  uniform sampler2D source;
  uniform mat3 rotation;
  uniform float distance;
  uniform float aspect;
  const float PI = 3.14159265359;
  void main() {
    vec3 ray = vec3((vTexCoord * 2.0 - 1.0) * vec2(aspect, 1.0) * tan(PI / 8.0), -1.0);
    vec3 center = vec3(0.0, 0.0, distance);
    float a = dot(ray, ray);
    float b = dot(ray, center);
    float d = b * b - a * (dot(center, center) - 4.0);
    float t = (b - sqrt(max(d, 0.0))) / a;
    if (t < 0.1) t = (b + sqrt(max(d, 0.0))) / a;
    if (d < 0.0 || t < 0.1) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }
    // Multiplying from the left turns the normal back into the sphere's frame
    vec3 n = ((ray * t - center) / 2.0) * rotation;
    float u = 1.0 - fract(atan(n.z, n.x) / (2.0 * PI));
    float v = 1.0 - acos(clamp(n.y, -1.0, 1.0)) / PI;
    gl_FragColor = texture2D(source, vec2(u, v));
  }`;

export class MmWebglSphere extends MmImageElement {
  static info = {title: 'sphere', description: 'an image wrapped around a sphere; drag to turn it'};
  static inputs = {
    texture: {type: 'image', description: 'image to wrap around, twice as wide as high (like 1024×512)'},
    x: {type: 'float', description: 'x rotation, in turns'},
    y: {type: 'float', description: 'y rotation, in turns'},
    z: {type: 'float', description: 'z rotation, in turns'},
    distance: {type: 'float', description: 'camera distance', default: -6},
  };
  static outputs = {};
  static css = `mm-webgl-sphere > canvas { touch-action: none; cursor: grab; }`;

  setup() {
    this.rotation = identity;
    let last;
    this.canvas.addEventListener('pointerdown', (event) => {
      last = event;
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!last || !this.canvas.hasPointerCapture(event.pointerId)) return;
      const turn = multiply(
        rotateY(((event.clientX - last.clientX) / 10) * radians),
        rotateX(((event.clientY - last.clientY) / 10) * radians)
      );
      this.rotation = multiply(turn, this.rotation);
      last = event;
      this.requestUpdate();
    });
  }

  onX() {
    this.turn();
  }

  onY() {
    this.turn();
  }

  onZ() {
    this.turn();
  }

  update() {
    const {texture, distance} = this.values;
    const size = sizeOf(texture);
    const result = runShader(fragment, {
      image: size.width && size.height ? texture : null,
      width,
      height,
      uniforms: {rotation: this.rotation, distance, aspect: width / height},
    });
    this.resizeCanvas(width, height);
    this.context.drawImage(result, 0, 0);
  }

  // Values from wires replace any turning by hand
  turn() {
    const {x = 0, y = 0, z = 0} = this.values;
    const full = 2 * Math.PI;
    this.rotation = multiply(multiply(rotateY(x * full), rotateX(y * full)), rotateZ(z * full));
    this.requestUpdate();
  }
}
MmWebglSphere.define('mm-webgl-sphere');
