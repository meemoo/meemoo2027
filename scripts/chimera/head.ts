// @ts-nocheck: its imports are in a checkout of CHIMERA; see build.ts
// A head and shoulders that replay what the voice did. CHIMERA's head (src/rig/head.ts) worn by
// its body, framed from the chest up. All draw with one WebGL context, onto canvases of their own.
import * as THREE from 'three';
import {wearHead} from 'chimera/src/rig/head.ts';
import {pose} from 'chimera/src/rig/pose.ts';
import {Rig} from 'chimera/src/rig/rig.ts';
import {CHIMERA_LOOK, RigView} from 'chimera/src/rig/view.ts';
import {TeleTrack} from 'chimera/src/show/tele.ts';
import {VoiceModel} from 'chimera/src/ui/analysis.ts';
import {REST_ARTIC} from 'chimera/src/ui/render/anatomy3d.ts';

const RATE = 48000;
const degrees = 180 / Math.PI;
let renderer;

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
    this.head = wearHead(this.rig, this.model);
    this.view = new RigView(this.rig);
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

  /** The color of the wireframe, as [r, g, b] from 0 to 1. */
  paint(color) {
    // CHIMERA's own blue, but in this color: as bright, in linear light
    const light = color.map((c) => c ** 2.2);
    const scale = (by) => light.map((c) => c * by);
    this.view.look = {fill: scale(0.02), line: scale(0.8), edge: scale(0.5)};
  }

  /**
   * Draws the face at `time`, in seconds from the start of the recording (null: silent).
   * `turn` and `tilt` are the viewer's place around the head, in degrees from its front.
   * Returns how open the mouth is, from 0 to 1.
   */
  draw(context, {time, dt, turn, tilt}) {
    const {rig, head, view, camera, track} = this;
    const {width, height} = context.canvas;
    this.clock += dt;
    const message =
      track && time !== null && time <= track.duration ? track.message(track.indexAt(time)) : null;
    const shape = message ? VoiceModel.articFromArray(message.t.artic) : REST_ARTIC;

    // A small sway, wider while singing, and the nods the voice gives its head
    const loud = message ? Math.min(1, message.t.outRms * 12) : 0;
    this.lean += (loud - this.lean) * Math.min(1, dt * 1.5);
    const sway = Math.sin(this.clock * 0.9) * (1 + 2.5 * this.lean);
    const breath = Math.sin(this.clock * 1.6);
    const {nod, tilt: cock} = head.head.face;
    const shrug = 1 + breath + 3 * this.lean;
    rig.pose(
      pose({
        spine: {bend: sway, twist: sway * 1.5, flex: -this.lean * 2},
        neck: {flex: -nod * degrees * 1.4, bend: cock * degrees * 1.4 - sway * 0.6, twist: sway * 1.2},
        bothArms: {shrug, raise: 4},
      })
    );

    camera.aspect = width / height;
    // The head's height fits; in a narrow picture its width
    const distance = 92 * Math.max(1, 0.8 / camera.aspect);
    const [a, b] = [turn / degrees, tilt / degrees];
    const target = this.neck.clone().add(new THREE.Vector3(1.5, 5.5, 0));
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
    return Math.min(1, Math.max(0, shape.lipAp / 1.5));
  }

  dispose() {
    this.head.dispose();
    this.view.dispose();
    this.model.dispose();
  }
}
