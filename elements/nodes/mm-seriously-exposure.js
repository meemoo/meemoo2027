import {MmShaderElement} from '../lib/shader.js';

export class MmSeriouslyExposure extends MmShaderElement {
  static info = {title: 'exposure', description: 'image exposure (WebGL)'};
  static inputs = {
    image: {type: 'image', description: 'input image'},
    exposure: {type: 'float', description: 'exposure amount', default: 0, min: 0, max: 1},
    send: {type: 'bang', description: 'send the processed canvas'},
  };
  // Formula from the exposure effect of Seriously.js by Brian Chirls
  static fragment = `
    precision mediump float;
    varying vec2 vTexCoord;
    uniform sampler2D source;
    uniform float exposure;
    void main() {
      vec4 pixel = texture2D(source, vTexCoord);
      gl_FragColor = log2(vec4(pow(exposure + 1.41421356237, 2.0))) * pixel;
    }`;

  uniforms() {
    return {exposure: Math.min(1, Math.max(0, this.values.exposure))};
  }
}
MmSeriouslyExposure.define('mm-seriously-exposure');
