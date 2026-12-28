// @ts-nocheck: its imports are in a checkout of CHIMERA; see build.ts
// A head that replays what the voice did, in 3D or as a section from the side. The 3D one is
// CHIMERA's head on its body (src/rig/head.ts), with only the head's part of the mesh drawn. All
// draw with one WebGL context, onto canvases of their own.
import * as THREE from 'three';
import {wearHead} from 'chimera/src/rig/head.ts';
import {pose} from 'chimera/src/rig/pose.ts';
import {Rig} from 'chimera/src/rig/rig.ts';
import {RigView} from 'chimera/src/rig/view.ts';
import {TeleTrack} from 'chimera/src/show/tele.ts';
import {VoiceModel} from 'chimera/src/ui/analysis.ts';
import {V} from 'chimera/src/ui/colors.ts';
import {AnatomyRenderer} from 'chimera/src/ui/render/anatomy.ts';
import {REST_ARTIC} from 'chimera/src/ui/render/anatomy3d.ts';
import {Glow} from 'chimera/src/ui/render/vector.ts';

const RATE = 48000;
const degrees = 180 / Math.PI;
const BLUES = {blue: V.blue, blueMid: V.blueMid, blueDim: V.blueDim};
// What the section shows, in cm of a grown man, from the glottis. Its bottom is the neck's
const SECTION = {left: -9.4, right: 10.2, top: 23.5};
const LINE = 1.5; // how wide CHIMERA's wireframe is, in pixels
const SHOWN = {pressure: true, particles: true, grid: false, calipers: false};
let renderer;

const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const hexOf = (rgb) =>
  '#' + rgb.map((c) => Math.min(255, Math.round(c)).toString(16).padStart(2, '0')).join('');

// Lets a material's wireframe be `width` times as wide
function widen(material, width) {
  const {fragmentShader} = material;
  material.uniforms.uWidth = width;
  material.fragmentShader =
    'uniform float uWidth;\n' +
    fragmentShader.replace('smoothstep(0.35, 1.15, ', 'smoothstep(0.35 * uWidth, 1.15 * uWidth, ');
  if (!material.fragmentShader.includes('1.15 * uWidth')) throw new Error("CHIMERA's wireframe changed");
}

// A line of [x, y, z, ...] in steps of 1 cm at most. Lines fade out down the neck a step at a time,
// and the spinal cord's is a single one
function shortened(points, count) {
  const out = [points[0], points[1], points[2]];
  for (let i = 3; i < 3 * count; i += 3) {
    const steps = Math.max(1, Math.ceil(Math.abs(points[i + 1] - points[i - 2])));
    for (let step = 1; step <= steps; step++) {
      for (let c = i; c < i + 3; c++) out.push(points[c - 3] + ((points[c] - points[c - 3]) * step) / steps);
    }
  }
  return out;
}

export class Singer {
  /** @param body {female, child}  @param bones the bytes of body.rig.bin */
  constructor(body, bones) {
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({antialias: true, preserveDrawingBuffer: true});
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      renderer.setClearColor(0x000000, 1);
    }
    this.rig = new Rig(bones);
    this.model = new VoiceModel(body, RATE);
    const bodyQuads = this.rig.nq;
    this.head = wearHead(this.rig, this.model);
    this.view = new RigView(this.rig);
    this.view.geo.setDrawRange(6 * bodyQuads, Infinity); // the head's come after the body's
    this.lineWidth = {value: 1};
    widen(this.view.mat, this.lineWidth);
    widen(this.view.backMat, this.lineWidth);
    // What CHIMERA draws in its blues is drawn in the color of `paint`
    this.tint = {...BLUES};
    const {beams} = this.head.head;
    const line = beams.line.bind(beams);
    beams.line = (points, count, color, ...rest) => {
      const blue = Object.keys(BLUES).find((name) => BLUES[name] === color);
      const short = shortened(points, count);
      line(short, short.length / 3, blue ? this.tint[blue] : color, ...rest);
    };
    this.section = new AnatomyRenderer();
    this.glow = new Glow();
    this.skinned = new Float32Array(3 * this.rig.n);
    this.scene = new THREE.Scene();
    this.scene.add(this.view.group, this.head.mount);
    this.camera = new THREE.PerspectiveCamera(24, 1, 5, 2000);
    this.track = null;
    this.clock = Math.random() * 10;
    this.lean = 0;
    this.neck = this.rig.H[this.rig.bone('head')].clone();
  }

  /** What to replay: `face` from the worker, or null. */
  replay(face) {
    this.track = face && new TeleTrack(face);
  }

  /** The color of the lines, as [r, g, b] from 0 to 1, and the wireframe's line width in pixels. */
  paint(color, wireframe) {
    // CHIMERA's own blue, but in this color: as bright, in linear light. Lines thinner than
    // its own are dimmer instead
    const width = wireframe / LINE;
    const light = color.map((c) => c ** 2.2 * Math.min(1, width));
    const scale = (by) => light.map((c) => c * by);
    this.view.look = {fill: scale(0.02), line: scale(0.8), edge: scale(0.5)};
    this.view.group.visible = wireframe > 0;
    this.lineWidth.value = Math.max(1, width);
    const blue = channels(BLUES.blue);
    for (const [name, hex] of Object.entries(BLUES)) {
      this.tint[name] = hexOf(channels(hex).map((c, i) => (c / blue[i]) * color[i] * 255));
    }
  }

  /**
   * Draws the face at `time`, in seconds from the start of the recording (null: silent).
   * `turn` and `tilt` are the viewer's place around the head, in degrees from its front.
   * `view` is '3d', or '2d' for a section from the side that `turn` is on.
   * Returns how open the mouth is, from 0 to 1.
   */
  draw(context, {time, dt, turn, tilt, view}) {
    const {track} = this;
    this.clock += dt;
    const message =
      track && time !== null && time <= track.duration ? track.message(track.indexAt(time)) : null;
    const shape = message ? VoiceModel.articFromArray(message.t.artic) : REST_ARTIC;
    if (view === '2d') this.drawSection(context, {message, shape, dt, turn});
    else this.drawHead(context, {message, shape, dt, turn, tilt});
    return Math.min(1, Math.max(0, shape.lipAp / 1.5));
  }

  drawHead(context, {message, shape, dt, turn, tilt}) {
    const {rig, head, view, camera} = this;
    const {width, height} = context.canvas;

    // A small sway, wider while singing, and the nods the voice gives its head
    const loud = message ? Math.min(1, message.t.outRms * 12) : 0;
    this.lean += (loud - this.lean) * Math.min(1, dt * 1.5);
    const sway = Math.sin(this.clock * 0.9) * (1 + 2.5 * this.lean);
    const {nod, tilt: cock} = head.head.face;
    rig.pose(
      pose({
        spine: {bend: sway, twist: sway * 1.5, flex: -this.lean * 2},
        neck: {flex: -nod * degrees * 1.4, bend: cock * degrees * 1.4 - sway * 0.6, twist: sway * 1.2},
      })
    );

    camera.aspect = width / height;
    // The head's height fits; in a narrow picture its width
    const distance = 74 * Math.max(1, 0.8 / camera.aspect);
    const [a, b] = [turn / degrees, tilt / degrees];
    const target = this.neck.clone().add(new THREE.Vector3(1.5, 11, 0));
    camera.position
      .set(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b))
      .multiplyScalar(distance)
      .add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    renderer.setSize(width, height, false);
    // Line widths are for a head this many pixels high
    const scale = Math.max(1, height / 420);
    head.resize(width / scale, height / scale);
    rig.skin(this.skinned);
    head.update(camera, shape, message, dt);
    head.face(this.skinned, view.posed);
    view.update();
    renderer.render(this.scene, camera);
    context.drawImage(renderer.domElement, 0, 0, width, height, 0, 0, width, height);
  }

  drawSection(context, {message, shape, dt, turn}) {
    const {section, model} = this;
    const {width, height} = context.canvas;
    const scale = Math.max(1, height / 420); // as in drawHead
    const [w, h] = [width / scale, height / scale];
    // CHIMERA leaves room for its readouts; this is the head alone, in the middle
    const size = model.tract.scale;
    const {left, right, top} = SECTION;
    const bottom = 7 - 11.5 * model.bodyParams.pharynx; // as in CHIMERA's bodyPoint
    const fit = Math.min(w / (right - left), h / (top - bottom)) * 0.96;
    section.scale = fit / size;
    section.ox = w / 2 - (fit * (left + right)) / 2;
    section.oy = h / 2 + (fit * (top + bottom)) / 2;

    context.save();
    context.fillStyle = '#000';
    context.fillRect(0, 0, width, height);
    if (Math.sin(turn / degrees) < 0) context.transform(-1, 0, 0, 1, width, 0); // it faces left
    context.scale(scale, scale);
    context.beginPath();
    context.rect(0, 0, w, section.oy - fit * bottom);
    context.clip();
    section.face.update(message, dt);
    Object.assign(V, this.tint);
    try {
      section.draw(context, model, model.frame(shape), shape, message, SHOWN, {
        hover: null,
        drag: null,
        showHandles: false,
        dt,
        formants: [],
        slots: [],
        info: [],
      });
    } finally {
      Object.assign(V, BLUES);
      context.restore();
    }
    this.glow.apply(context.canvas, context, scale);
  }

  dispose() {
    this.head.dispose();
    this.view.dispose();
    this.model.dispose();
  }
}
