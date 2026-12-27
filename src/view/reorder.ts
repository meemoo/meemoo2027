// Dragging something to another place in the list.
import {computed} from '@preact/signals';
import {membersOf, type Doc} from '../model/doc.ts';
import {itemById, listOf, placeAt} from '../model/order.ts';
import {beginGesture} from '../state/document.ts';
import {raise} from '../state/view.ts';
import {scene} from '../state/scene.ts';
import {scrollAtEdges, toCanvas} from './camera.ts';
import {boxes, groupFrames} from './geometry.ts';
import type {Drag} from './gestures.ts';
import {between, held} from './list.ts';

/** Ids of everything that moves along with the pointer. */
export const carried = computed(() => {
  const id = held.value?.id;
  return new Set(id ? [id, ...membersOf(scene.value, id).nodes, ...membersOf(scene.value, id).groups] : []);
});

const frameOf = (id: string) => boxes.peek().get(id)?.frame ?? groupFrames.peek().get(id);

/** Where the top of this item would be at every index of its list. */
function slotsFor(before: Doc, id: string): number[] {
  const list = listOf(before, itemById(before, id)?.group);
  let y = frameOf(list[0].id)?.y ?? 0;
  const slots = [y];
  for (const other of list) {
    if (other.id === id) continue;
    y += (frameOf(other.id)?.h ?? -between) + between;
    slots.push(y);
  }
  return slots;
}

export function reorder(start: PointerEvent, id: string): Drag {
  const top = frameOf(id)?.y;
  if (top === undefined) return {move() {}};
  const from = toCanvas(start).y;
  const step = beginGesture();
  const slots = slotsFor(step.before, id);
  for (const inside of [id, ...membersOf(step.before, id).nodes]) raise(inside);
  return scrollAtEdges({
    move(event) {
      const y = top + toCanvas(event).y - from;
      const nearest = slots.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));
      held.value = {id, y};
      step.show((before) => placeAt(before, id, slots.indexOf(nearest)));
    },
    end() {
      held.value = null;
      step.commit();
    },
    cancel() {
      held.value = null;
      step.cancel();
    },
  });
}
