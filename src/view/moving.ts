// Selecting and moving nodes and groups.
import {moveBy} from '../model/edits.ts';
import {movingNodes} from '../state/commands.ts';
import {beginGesture} from '../state/document.ts';
import {select, selection, viewport} from '../state/view.ts';
import type {Rect} from './geometry.ts';
import {press, type Drag} from './gestures.ts';

/** Selects on press, and moves the selection when dragged. */
export function pressItem(event: PointerEvent, id: string, movable: boolean) {
  if (event.button) return;
  event.stopPropagation();
  const adds = event.shiftKey || event.ctrlKey || event.metaKey;
  const chosen = new Set(selection.peek());
  const was = chosen.has(id);
  if (adds) was ? chosen.delete(id) : chosen.add(id);
  if (adds || !was) select(adds ? chosen : [id]);
  if (movable) press(event, {drag: () => moveSelection(event)});
}

function moveSelection(start: PointerEvent): Drag {
  const moving = movingNodes(selection.peek());
  const gesture = beginGesture();
  const {zoom} = viewport.peek();
  return {
    move(event) {
      const dx = Math.round((event.clientX - start.clientX) / zoom);
      const dy = Math.round((event.clientY - start.clientY) / zoom);
      gesture.show((before) => moveBy(before, moving, dx, dy));
    },
    end: () => gesture.commit(),
    cancel: () => gesture.cancel(),
  };
}

/** Places something on the canvas. */
export const placed = ({x, y, w, h}: Rect) => ({
  left: `${x}px`,
  top: `${y}px`,
  width: `${w}px`,
  height: `${h}px`,
});
