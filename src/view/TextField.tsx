import {useEffect, useRef} from 'preact/hooks';
import type {TargetedPointerEvent} from 'preact';
import {isNumeric, liveSignal} from '../runtime/elements.ts';
import {classes} from '../util.ts';
import {editableValue, formatValue, savedText, saveValue, type ValueProps} from './values.ts';

/** Text and numbers. Numbers also change by dragging sideways, and take equations. */
export function TextField({node, port}: ValueProps) {
  const live = liveSignal(node, port.name);
  const ref = useRef<HTMLInputElement>(null);
  const saved = savedText(node, port);
  const equation = saved?.startsWith('=') && isNumeric(port.type);
  const shown = formatValue(live.value);
  // Never replace text while someone types
  useEffect(() => {
    const input = ref.current!;
    if (document.activeElement !== input) input.value = shown;
  }, [shown]);

  /** The text as it was when editing began; a wire may bring other values meanwhile. */
  const began = useRef('');
  const begin = (input: HTMLInputElement) => {
    input.value = began.current = saved ?? editableValue(live.peek());
  };
  const finish = (input: HTMLInputElement) => {
    const text = input.value.trim();
    if (input.value !== began.current) saveValue(node, port, text === '' ? null : text);
    input.value = formatValue(live.peek());
  };

  const scrub = (event: TargetedPointerEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (!isNumeric(port.type) || equation || event.button || document.activeElement === input) return;
    const start = Number(live.peek() ?? port.default ?? 0);
    const span = port.max !== undefined && port.min !== undefined ? port.max - port.min : 0;
    const perPixel = span ? span / 200 : port.type === 'int' || Math.abs(start) >= 10 ? 1 : 0.01;
    let moved = false;
    const aborter = new AbortController();
    const options = {signal: aborter.signal};
    const move = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      const dx = e.clientX - event.clientX;
      if (!moved && Math.abs(dx) < 4) return;
      moved = true;
      let next = start + dx * perPixel * (e.shiftKey ? 0.1 : 1);
      next = Math.min(port.max ?? Infinity, Math.max(port.min ?? -Infinity, next));
      const text = port.type === 'int' ? String(Math.round(next)) : String(Number(next.toPrecision(4)));
      saveValue(node, port, text);
      input.value = text;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== event.pointerId) return;
      aborter.abort();
      if (!moved && e.type === 'pointerup') {
        input.focus();
        input.select();
      }
    };
    event.preventDefault();
    window.addEventListener('pointermove', move, options);
    window.addEventListener('pointerup', up, options);
    window.addEventListener('pointercancel', up, options);
  };

  return (
    <input
      ref={ref}
      type="text"
      class={classes(
        'value-text plain',
        isNumeric(port.type) && 'value-number',
        equation && 'value-equation'
      )}
      aria-label={port.name}
      spellcheck={false}
      placeholder={isNumeric(port.type) ? '' : '—'}
      title={
        equation
          ? `${saved} → ${shown}`
          : isNumeric(port.type)
            ? `${shown}\ndrag to change; "=x*100" changes incoming values`
            : shown
      }
      onPointerDown={scrub}
      onFocus={(event) => begin(event.currentTarget)}
      onBlur={(event) => finish(event.currentTarget)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          event.currentTarget.value = began.current;
          event.currentTarget.blur();
        }
      }}
    />
  );
}
