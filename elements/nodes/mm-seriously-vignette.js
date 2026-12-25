import {MmShaderElement} from '../lib/shader.js';

export class MmSeriouslyVignette extends MmShaderElement {
  static info = {title: 'vignette', description: 'darken the corners of an image (WebGL)'};
  static inputs = {
    image: {type: 'image', description: 'input image'},
    amount: {type: 'float', description: 'vignette amount', default: 1, min: 0},
    send: {type: 'bang', description: 'send the processed canvas'},
  };
  // Formula from the vignette effect of Seriously.js by Brian Chirls
  static fragment = `
    precision mediump float;
    varying vec2 vTexCoord;
    uniform sampler2D source;
    uniform float amount;
    void main() {
      vec4 pixel = texture2D(source, vTexCoord);
      vec2 pos = vTexCoord - 0.5;
      gl_FragColor = vec4(pixel.rgb * (1.0 - dot(pos, pos) * amount), pixel.a);
    }`;

  uniforms() {
    return {amount: Math.max(0, this.values.amount)};
  }
}
MmSeriouslyVignette.define('mm-seriously-vignette');
