import type {Doc} from '../model/doc.ts';
import {beginGesture} from '../state/document.ts';
import {inList, viewport} from '../state/view.ts';
import type {Box} from './geometry.ts';
import {startDrag} from './gestures.ts';

/** At the corner of the content, because that is what it resizes. */
export function ResizeHandle({
  box,
  name,
  resize,
}: {
  box: Box;
  name: string;
  resize(before: Doc, size: {w?: number; h: number}): Doc;
}) {
  const {x, y, w, h} = box.content;
  const start = (event: PointerEvent) => {
    event.stopPropagation();
    if (event.button) return;
    const gesture = beginGesture();
    const {zoom} = viewport.peek();
    startDrag(event, {
      move(e) {
        const width = Math.max(80, Math.round(w + (e.clientX - event.clientX) / zoom));
        const height = Math.max(24, Math.round(h + (e.clientY - event.clientY) / zoom));
        // The list has a width of its own
        gesture.show((before) => resize(before, inList.peek() ? {h: height} : {w: width, h: height}));
      },
      end: () => gesture.commit(),
      cancel: () => gesture.cancel(),
    });
  };
  return (
    <span
      class="resize"
      title={`resize ${name}`}
      style={{left: `${x + w}px`, top: `${y + h}px`}}
      onPointerDown={start}
    />
  );
}
