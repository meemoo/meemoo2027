// The camera of the library: a box, made of a source and what people want
// around it. Take its lid off in the editor to see it wired.
import {defineBox} from '../mm-box.js';
import './mm-image-blend.js';
import './mm-image-file.js';
import './mm-image-fit.js';
import './mm-ui-button.js';
import './mm-ui-checkbox.js';
import './mm-ui-hslider.js';
import './mm-ui-select.js';
import './mm-util-gate.js';
import './mm-video-camera.js';

defineBox('mm-camera', {
  title: 'camera',
  description: 'a camera with snapshots and an onion skin',
  ins: {
    start: 'source.start',
    stop: 'source.stop',
    send: 'snapshot.send',
    resolution: 'resolution.value',
    fps: 'source.fps',
    showOnionskin: 'onion.value',
    onionOpacity: 'skin.value',
    mirror: 'mirror.value',
    width: 'fit.width',
    height: 'fit.height',
  },
  outs: {stream: 'fit.image', image: 'snapshot.data'},
  css: `
/* A button is there when it can do something */
:scope:has(mm-video-camera[live]) :is(#start, #choose),
:scope:not(:has(mm-video-camera[live])) :is(#stop, #send),
:scope:has(mm-video-camera[unavailable]) #start,
#which[empty],
:scope:not(:has(mm-video-camera[live])) #which,
:scope:not(:has(#onion input:checked)) #skin {
  display: none;
}
`,
  html: `
    <mm-image-blend id="screen" lid data-at="1342,552" data-size="320,240"></mm-image-blend>
    <mm-ui-button id="start" lid label="start camera" data-at="62,613" data-size="180,40"></mm-ui-button>
    <mm-image-file id="choose" lid data-at="62,368" data-size="180,34"></mm-image-file>
    <mm-ui-button id="send" lid label="send" data-at="722,707" data-size="180,40"></mm-ui-button>
    <mm-ui-button id="stop" lid label="stop" data-at="62,864" data-size="180,40"></mm-ui-button>
    <mm-ui-select id="which" lid label="camera" keep="false" data-at="682,939" data-size="220,34"></mm-ui-select>
    <mm-ui-select id="resolution" lid label="size" options="320x240, 640x480, 1280x720, 480x480" value="640x480" data-at="352,512" data-size="220,34"></mm-ui-select>
    <mm-ui-checkbox id="mirror" lid label="mirror preview" data-at="1052,1079" data-size="180,34"></mm-ui-checkbox>
    <mm-ui-checkbox id="onion" lid label="onion skin" data-at="1052,780" data-size="180,34"></mm-ui-checkbox>
    <mm-ui-hslider id="skin" lid value="0.5" data-at="1012,465" data-size="220,50"></mm-ui-hslider>
    <mm-video-camera id="source" lid data-at="352,774" data-size="220,24"></mm-video-camera>
    <mm-image-fit id="fit" width="640" height="480" data-at="682,325" data-size="220,190"></mm-image-fit>
    <mm-util-gate id="snapshot" data-at="1022,224" data-size="140,30"></mm-util-gate>
    <mm-wire from="start" out="bang" to="source" in="start"></mm-wire>
    <mm-wire from="stop" out="bang" to="source" in="stop"></mm-wire>
    <mm-wire from="choose" out="chosen" to="source" in="stop"></mm-wire>
    <mm-wire from="which" out="value" to="source" in="device"></mm-wire>
    <mm-wire from="source" out="device" to="which" in="value"></mm-wire>
    <mm-wire from="source" out="cameras" to="which" in="options"></mm-wire>
    <mm-wire from="source" out="stream" to="fit" in="image"></mm-wire>
    <mm-wire from="choose" out="image" to="fit" in="image"></mm-wire>
    <mm-wire from="resolution" out="value" to="fit" in="size"></mm-wire>
    <mm-wire from="fit" out="image" to="snapshot" in="data"></mm-wire>
    <mm-wire from="source" out="live" to="snapshot" in="cancel"></mm-wire>
    <mm-wire from="choose" out="chosen" to="snapshot" in="one"></mm-wire>
    <mm-wire from="send" out="bang" to="snapshot" in="send"></mm-wire>
    <mm-wire from="fit" out="image" to="screen" in="under"></mm-wire>
    <mm-wire from="snapshot" out="data" to="screen" in="over"></mm-wire>
    <mm-wire from="onion" out="checked" to="screen" in="show"></mm-wire>
    <mm-wire from="skin" out="value" to="screen" in="opacity"></mm-wire>
    <mm-wire from="mirror" out="checked" to="screen" in="mirror"></mm-wire>
`,
});
