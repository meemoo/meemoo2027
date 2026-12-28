// A box in the box: what the animation of the library makes files with.
import {defineBox} from '../mm-box.js';
import './mm-animation-gif.js';
import './mm-animation-sheet.js';
import './mm-file-download.js';
import './mm-ui-button.js';
import './mm-util-gate.js';

defineBox('mm-animation-export', {
  title: 'animation export',
  description: 'makes a GIF or a spritesheet of an animation, to download',
  ins: {animation: 'gif.animation sheet.animation', pingpong: 'gif.pingpong', send: 'gif.send'},
  outs: {gif: 'gif.gif'},
  css: `
:scope:has(mm-animation-gif[busy]) #makeGif {
  display: none;
}
`,
  html: `
    <mm-ui-button id="makeGif" lid label="make gif" data-at="82,352" data-size="180,40"></mm-ui-button>
    <mm-ui-button id="makeSheet" lid label="make spritesheet" data-at="82,603" data-size="180,40"></mm-ui-button>
    <mm-animation-gif id="gif" lid data-at="372,272" data-size="220,60"></mm-animation-gif>
    <mm-file-download id="gifs" lid filename="meemoo.gif" data-at="1052,363" data-size="240,180"></mm-file-download>
    <mm-file-download id="sheets" lid filename="meemoo-spritesheet.png" data-at="702,437" data-size="240,180"></mm-file-download>
    <mm-animation-sheet id="sheet" data-at="372,470" data-size="220,60"></mm-animation-sheet>
    <mm-util-gate id="asked" data-at="725,250" data-size="140,30"></mm-util-gate>
    <mm-wire from="makeGif" out="bang" to="asked" in="one"></mm-wire>
    <mm-wire from="makeGif" out="bang" to="gif" in="send"></mm-wire>
    <mm-wire from="gif" out="gif" to="asked" in="data"></mm-wire>
    <mm-wire from="asked" out="data" to="gifs" in="file"></mm-wire>
    <mm-wire from="makeSheet" out="bang" to="sheet" in="send"></mm-wire>
    <mm-wire from="sheet" out="image" to="sheets" in="file"></mm-wire>
`,
});
