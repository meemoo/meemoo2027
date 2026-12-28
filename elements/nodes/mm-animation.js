// The animation of the library: a box, made of frames, a player and what people
// want around them. Take its lid off in the editor to see it wired.
import {defineBox} from '../mm-box.js';
import './mm-animation-export.js';
import './mm-animation-frames.js';
import './mm-animation-player.js';
import './mm-ui-button.js';
import './mm-ui-checkbox.js';
import './mm-ui-hslider.js';
import './mm-util-gate.js';

defineBox('mm-animation', {
  title: 'animation',
  description: 'collects pictures as frames, plays them, and makes a GIF of them',
  ins: {
    push: 'frames.push',
    length: 'frames.length',
    fps: 'speed.value',
    pingpong: 'pingpong.value',
    play: 'player.play',
    pause: 'player.pause',
    prev: 'player.prev',
    next: 'player.next',
    clear: 'frames.clear',
    sendOne: 'player.show',
    sendGif: 'export.send',
    send: 'frames.send',
  },
  outs: {image: 'player.image', animation: 'frames.animation', gif: 'export.gif'},
  css: `
/* The buttons are beside each other; an app's own rules win from these */
:where(:scope) {
  flex-flow: row wrap;
  align-content: start;
}
:where(#player, #pingpong, #speed, #export) {
  flex: 0 0 100%;
}
/* A button is there when it can do something */
:scope:has(mm-animation-player[playing]) #play,
:scope:not(:has(mm-animation-player[playing])) #pause,
:scope:has(mm-animation-frames[empty]) :is(#play, #prev, #next, #remove, #export) {
  display: none;
}
`,
  html: `
    <mm-animation-player id="player" lid data-at="1082,718" data-size="320,260"></mm-animation-player>
    <mm-ui-button id="play" lid label="play" data-at="782,437" data-size="160,40"></mm-ui-button>
    <mm-ui-button id="pause" lid label="pause" data-at="782,669" data-size="160,40"></mm-ui-button>
    <mm-ui-button id="prev" lid label="prev" data-at="782,1160" data-size="160,40"></mm-ui-button>
    <mm-ui-button id="next" lid label="next" data-at="782,1710" data-size="160,40"></mm-ui-button>
    <mm-ui-button id="remove" lid label="delete frame" data-at="782,205" data-size="160,40"></mm-ui-button>
    <mm-ui-checkbox id="pingpong" lid label="pingpong (loop back and forth)" data-at="732,1465" data-size="220,34"></mm-ui-checkbox>
    <mm-ui-hslider id="speed" lid label="fps" value="12" min="1" max="30" step="1" data-at="402,957" data-size="220,50"></mm-ui-hslider>
    <mm-animation-export id="export" lid data-at="1087,1134" data-size="300,220"></mm-animation-export>
    <mm-animation-frames id="frames" data-at="738,938" data-size="200,30"></mm-animation-frames>
    <mm-util-gate id="which" data-at="1522,910" data-size="140,30"></mm-util-gate>
    <mm-wire from="frames" out="animation" to="player" in="animation"></mm-wire>
    <mm-wire from="frames" out="animation" to="export" in="animation"></mm-wire>
    <mm-wire from="speed" out="value" to="frames" in="fps"></mm-wire>
    <mm-wire from="pingpong" out="checked" to="player" in="pingpong"></mm-wire>
    <mm-wire from="pingpong" out="checked" to="export" in="pingpong"></mm-wire>
    <mm-wire from="play" out="bang" to="player" in="play"></mm-wire>
    <mm-wire from="pause" out="bang" to="player" in="pause"></mm-wire>
    <mm-wire from="prev" out="bang" to="player" in="prev"></mm-wire>
    <mm-wire from="next" out="bang" to="player" in="next"></mm-wire>
    <mm-wire from="player" out="index" to="which" in="data"></mm-wire>
    <mm-wire from="remove" out="bang" to="player" in="pause"></mm-wire>
    <mm-wire from="remove" out="bang" to="which" in="prev"></mm-wire>
    <mm-wire from="which" out="data" to="frames" in="remove"></mm-wire>
`,
});
