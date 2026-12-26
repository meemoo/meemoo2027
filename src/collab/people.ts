// Who else is here: their pointers and what they have selected.
import {computed, effect, signal} from '@preact/signals';
import {wireColors, type Spot} from '../model/doc.ts';
import {inList, selection} from '../state/view.ts';
import {canvasRef, toCanvas} from '../view/camera.ts';

export interface Person {
  frame: string;
  name: string;
  me: boolean;
  visible: boolean;
  value: unknown;
}
export interface Presence {
  watch(watcher: (people: readonly Person[]) => void): () => void;
  set(value: unknown): void;
}
interface Shown {
  at: Spot | null;
  selected: string[];
}

const people = signal<readonly Person[]>([]);

const colorOf = (frame: string) =>
  wireColors[[...frame].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % wireColors.length];

/** Values come from other people's browsers: check them. */
function shownBy(value: any): Shown {
  const at = value?.at;
  return {
    at: Number.isFinite(at?.x) && Number.isFinite(at?.y) ? {x: at.x, y: at.y} : null,
    selected: Array.isArray(value?.selected)
      ? value.selected.filter((id: unknown) => typeof id === 'string')
      : [],
  };
}

export const others = computed(() =>
  people.value
    .filter((person) => !person.me)
    .map((person) => ({...person, color: colorOf(person.frame), ...shownBy(person.value)}))
);
/** Node or group id → the color of someone else who has it selected. */
export const heldBy = computed(() => {
  const result = new Map<string, {color: string; name: string}>();
  for (const {selected, color, name} of others.value)
    for (const id of selected) result.set(id, {color, name});
  return result;
});

export function sharePresence(presence: Presence) {
  presence.watch((list) => (people.value = list));
  let at: Spot | null = null;
  const tell = () => {
    const selected = [...selection.peek()].slice(0, 40);
    presence.set({at: at && {x: Math.round(at.x), y: Math.round(at.y)}, selected});
  };
  window.addEventListener('pointermove', (event) => {
    at = !inList.peek() && canvasRef.current?.contains(event.target as Node) ? toCanvas(event) : null;
    tell();
  });
  document.documentElement.addEventListener('pointerleave', () => {
    at = null;
    tell();
  });
  effect(() => {
    selection.value;
    tell();
  });
}
