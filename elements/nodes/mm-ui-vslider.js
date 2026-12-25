import {MmSliderElement} from '../lib/slider.js';

export class MmUiVslider extends MmSliderElement {
  static info = {title: 'vslider', author: 'meemoo', description: 'vertical slider'};
  static css = `
    mm-ui-vslider { display: flex; gap: 8px; box-sizing: border-box; height: 100%; min-height: 150px; padding: 8px; overflow: hidden; }
    mm-ui-vslider input { writing-mode: vertical-lr; direction: rtl; height: auto; margin: 0; touch-action: none; }
  `;
}
MmUiVslider.define('mm-ui-vslider');
