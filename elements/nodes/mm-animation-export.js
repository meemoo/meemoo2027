// What makes files of an animation: a box. Take its lid off in the editor to see
// it wired.
import {defineBox} from '../mm-box.js';
import './mm-animation-gif.js';
import './mm-animation-sheet.js';
import './mm-file-download.js';
import './mm-ui-button.js';

defineBox('mm-animation-export', {
  title: 'animation export',
  description: 'makes a GIF or a spritesheet of an animation, to download',
  ins: {
    animation: 'gif.animation sheet.animation',
    encodeGif: 'makeGif.bang',
    encodeSpritesheet: 'makeSheet.bang',
  },
  outs: {gif: 'gif.gif', spritesheet: 'sheet.image'},
  css: `
/* A button is there when it can do something */
:scope:has(mm-animation-gif[busy]) #makeGif,
:scope:has(mm-animation-gif[empty]) :is(#makeGif, #makeSheet) {
  display: none;
}
`,
  html: `
    <mm-ui-button id="makeGif" lid label="make gif" data-at="82,272" data-size="180,40"></mm-ui-button>
    <mm-ui-button id="makeSheet" lid label="make spritesheet" data-at="82,503" data-size="180,40"></mm-ui-button>
    <mm-animation-gif id="gif" lid data-at="372,272" data-size="220,60"></mm-animation-gif>
    <mm-file-download id="gifs" lid filename="meemoo.gif" data-at="702,253" data-size="240,180"></mm-file-download>
    <mm-file-download id="sheets" lid filename="meemoo-spritesheet.png" data-at="702,577" data-size="240,180"></mm-file-download>
    <mm-animation-sheet id="sheet" data-at="372,503" data-size="220,60"></mm-animation-sheet>
    <mm-wire from="makeGif" out="bang" to="gif" in="send"></mm-wire>
    <mm-wire from="gif" out="gif" to="gifs" in="file"></mm-wire>
    <mm-wire from="makeSheet" out="bang" to="sheet" in="send"></mm-wire>
    <mm-wire from="sheet" out="image" to="sheets" in="file"></mm-wire>
`,
});
