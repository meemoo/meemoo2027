// Pointer gestures: press() tells a click from a drag, and a drag follows its
// pointer until it is released, or cancelled with Escape.
import {signal} from '@preact/signals';

/** True during any drag: iframes must not swallow the pointer. */
export const gesture = signal(false);

export interface Drag {
  move(event: PointerEvent): void;
  end?(event: PointerEvent): void;
  cancel?(): void;
}

/** Listens to one pointer, wherever it goes, until the returned function is called. */
function follow(start: PointerEvent, handlers: Partial<Record<string, (event: PointerEvent) => void>>) {
  const aborter = new AbortController();
  for (const [name, handle] of Object.entries(handlers)) {
    const listener = (event: Event) => {
      if ((event as PointerEvent).pointerId === start.pointerId) handle!(event as PointerEvent);
    };
    window.addEventListener(name, listener, {signal: aborter.signal, capture: true});
  }
  return aborter;
}

export function startDrag(start: PointerEvent, drag: Drag) {
  gesture.value = true;
  const finish = (then?: () => void) => {
    aborter.abort();
    gesture.value = false;
    then?.();
  };
  const cancel = () => finish(() => drag.cancel?.());
  const aborter = follow(start, {
    pointermove: (event) => drag.move(event),
    pointerup: (event) => finish(() => drag.end?.(event)),
    pointercancel: cancel,
  });
  const escape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    cancel();
  };
  window.addEventListener('keydown', escape, {signal: aborter.signal, capture: true});
}

interface Press {
  /** Released without having moved. */
  click?(): void;
  /** Called once the pointer has moved `distance` pixels. */
  drag(): Drag;
  distance?: number;
}

export function press(start: PointerEvent, {click, drag, distance = 4}: Press) {
  const aborter = follow(start, {
    pointermove(event) {
      if (Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < distance) return;
      aborter.abort();
      const begun = drag();
      startDrag(start, begun);
      begun.move(event);
    },
    pointerup() {
      aborter.abort();
      click?.();
    },
    pointercancel: () => aborter.abort(),
  });
}

/** A click or tap. Moving first makes it something else, such as scrolling. */
export const tap = (start: PointerEvent, run: () => void) =>
  press(start, {click: run, drag: () => ({move() {}})});

export const elementUnder = (event: PointerEvent) => document.elementFromPoint(event.clientX, event.clientY);
