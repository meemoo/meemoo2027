// Automatic layout: once, or after every change to the structure of the graph.
import {effect, signal} from '@preact/signals';
import {storage} from '../host.ts';
import {isPlugged, type Doc} from '../model/doc.ts';
import {sortByFlow} from '../state/commands.ts';
import {beginGesture, doc, receiving, isRefused} from '../state/document.ts';
import {lookingInto} from '../state/scene.ts';
import {allWires, inList, say, session, within} from '../state/view.ts';
import {gesture} from '../view/gestures.ts';
import {wireDrag} from '../view/wiring.ts';
import {computeMoves, type Moves} from './elk.ts';
import {canvasBoxes} from '../view/geometry.ts';

/** True while nodes glide to their new places. */
const gliding = signal(false);

const key = 'meemoo.autolayout';
/** Keep the graph tidy after every change to its structure. */
export const autoLayout = signal(storage.getItem(key) === 'on');
effect(() => storage.setItem(key, autoLayout.value ? 'on' : 'off'));

const applyMoves = (current: Doc, moves: Moves, part = 1): Doc => {
  const next = {
    ...current,
    nodes: current.nodes.map((node) => {
      const move = moves.get(node.id);
      return move ? {...node, x: node.x + move.dx * part, y: node.y + move.dy * part} : node;
    }),
  };
  // Loose ends stay with the node at the other end
  next.wires = current.wires.map((wire) => {
    const {from, to} = wire;
    if (isPlugged(from) === isPlugged(to)) return wire;
    const [plugged, loose] = isPlugged(from) ? [from, to] : [to, from];
    const move = isPlugged(plugged) && moves.get(plugged.node);
    if (!move || isPlugged(loose)) return wire;
    const spot = {x: loose.x + move.dx * part, y: loose.y + move.dy * part};
    return isPlugged(from) ? {...wire, to: spot} : {...wire, from: spot};
  });
  return next;
};

/** Puts what is on screen in order: the list along its wires, or the canvas. */
export const tidyView = () => (inList.peek() ? sortByFlow() : tidy());

let running = false;
/** Lays the canvas out once, as one undoable step. */
export async function tidy(record = true) {
  if (running || doc.peek().nodes.length < 2) return;
  if (lookingInto.peek()) return void (record && isRefused());
  running = true;
  try {
    let current = doc.peek();
    let moves = await computeMoves(current);
    // Changed meanwhile, perhaps while ELK was loading: compute again
    for (let tries = 0; doc.peek() !== current && tries < 3; tries++) {
      current = doc.peek();
      moves = await computeMoves(current);
    }
    if (doc.peek() !== current || gesture.peek()) return;
    if (![...moves.values()].some(({dx, dy}) => dx || dy)) return;
    await glide(moves, record);
  } catch (error) {
    console.error('Layout failed', error);
    say('Could not arrange the nodes');
  } finally {
    running = false;
  }
}

/** Moves nodes smoothly, wires along with them. */
function glide(moves: Moves, record: boolean): Promise<void> {
  const time = inList.peek() || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280;
  const step = beginGesture();
  gliding.value = true;
  return new Promise((resolve) => {
    const start = performance.now();
    const frame = (now: number) => {
      const t = time ? Math.min(1, Math.max(0, (now - start) / time)) : 1;
      step.show((before) => applyMoves(before, moves, t === 1 ? 1 : 1 - (1 - t) ** 3));
      if (t < 1) return void requestAnimationFrame(frame);
      if (record) step.commit();
      gliding.value = false;
      resolve();
    };
    requestAnimationFrame(frame);
  });
}

// --- continuous layout: when the shape of the graph changes, not its places

const shape = () => {
  const visible = [...canvasBoxes.value.values()];
  return JSON.stringify([
    session.value,
    visible.map(({id, frame, anchors}) => [id, frame.w, frame.h, anchors.size]),
    allWires.value.map(({from, to}) => [isPlugged(from) && from, isPlugged(to) && to]),
    [...doc.value.nodes, ...doc.value.groups].map((item) => item.group ?? 0),
  ]);
};
let lastShape = '';
let lastBox: string | null = null;
let timer = 0;
effect(() => {
  if (!autoLayout.value) {
    lastShape = '';
    return;
  }
  const next = shape();
  const busy = gesture.value || wireDrag.value !== null || gliding.value;
  if (receiving || within.value !== lastBox) {
    // Someone else's change is theirs to tidy, and going into a box is none
    lastBox = within.value;
    lastShape = next;
    return;
  }
  if (busy || next === lastShape) return;
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    lastShape = next;
    // Not a step of its own: undoing the change that caused it is enough
    await tidy(false);
  }, 200);
});
