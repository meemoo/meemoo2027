import {MmSliderElement} from '../lib/slider.js';

export class MmUiHslider extends MmSliderElement {
  static info = {title: 'hslider', author: 'meemoo', description: 'horizontal slider'};
  static inputs = {
    ...MmSliderElement.inputs,
    send: {type: 'bang', description: 'send the current value'},
  };
  static css = `
    mm-ui-hslider { display: block; padding: 8px; overflow: hidden; }
    mm-ui-hslider input { width: 100%; margin: 0; }
  `;
}
MmUiHslider.define('mm-ui-hslider');
