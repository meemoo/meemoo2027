import {useEffect, useRef, useState} from 'preact/hooks';
import type {TargetedEvent, TargetedKeyboardEvent, TargetedPointerEvent} from 'preact';
import {isBrokenJson} from '../../elements/lib/types.js';
import {isNumeric, liveSignal} from '../runtime/elements.ts';
import {classes} from '../util.ts';
import {editableValue, formatValue, savedText, saveValue, type ValueProps} from './values.ts';

type Field = HTMLInputElement | HTMLTextAreaElement;

/** Breaks are lost on one line, so show where they are. */
const onOneLine = (text: string) => text.replaceAll('\n', ' ↵ ');

/** As high as its lines, over what is below it; the row itself keeps its height. */
function grow(field: Field) {
  field.style.height = '0';
  field.style.height = `${field.scrollHeight}px`;
}

/**
 * Text and numbers. Numbers also change by dragging sideways, and take equations. Text may have
 * several lines: shift+enter adds one, and so does enter where they are usual (`lines`).
 */
export function TextField({node, port}: ValueProps) {
  const live = liveSignal(node, port.name);
  const ref = useRef<any>(null);
  const saved = savedText(node, port);
  const equation = saved?.startsWith('=') && isNumeric(port.type);
  const shown = formatValue(live.value);
  const long = !isNumeric(port.type) && port.type !== 'color';
  /** What someone typed that can't be saved: it stays here, and the input keeps its value. */
  const [broken, setBroken] = useState<string | null>(null);
  // Never replace text while someone types
  useEffect(() => {
    const input: Field = ref.current!;
    if (document.activeElement !== input) input.value = onOneLine(broken ?? shown);
  }, [shown, broken]);

  /** The text as it was when editing began; a wire may bring other values meanwhile. */
  const began = useRef('');
  const begin = (input: Field) => {
    // Tab selects all there is. Other text in its place, such as an equation, would undo that
    const isAll =
      input.value !== '' && input.selectionStart === 0 && input.selectionEnd === input.value.length;
    input.value = saved ?? editableValue(port.type, live.peek());
    began.current = input.value; // as the field has it: only a person's change is one
    if (broken !== null) input.value = broken;
    if (isAll) input.select();
    if (long) grow(input);
  };
  const finish = (input: Field) => {
    input.style.height = '';
    input.scrollTop = input.scrollLeft = 0;
    const text = input.value.trim();
    const changed = input.value !== began.current;
    if (changed && isBrokenJson(port.type, text)) {
      setBroken(input.value);
      input.value = onOneLine(input.value);
      return;
    }
    setBroken(null);
    if (changed) saveValue(node, port, text === '' ? null : text);
    input.value = onOneLine(formatValue(live.peek()));
  };

  const scrub = (event: TargetedPointerEvent<Field>) => {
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

  const props = {
    ref,
    class: classes(
      'value-text plain',
      long && 'value-lines',
      isNumeric(port.type) && 'value-number',
      equation && 'value-equation'
    ),
    'aria-label': port.name,
    'aria-invalid': broken !== null,
    spellcheck: false,
    placeholder: isNumeric(port.type) ? '' : '—',
    title:
      broken !== null
        ? 'not saved: this JSON has a mistake. Escape brings back what was there'
        : equation
          ? `${saved} → ${shown}`
          : isNumeric(port.type)
            ? `${shown}\ndrag to change; "=x*100" changes incoming values`
            : shown,
    onPointerDown: scrub,
    onFocus: (event: TargetedEvent<Field>) => begin(event.currentTarget),
    onBlur: (event: TargetedEvent<Field>) => finish(event.currentTarget),
    onKeyDown: (event: TargetedKeyboardEvent<Field>) => {
      event.stopPropagation();
      const field = event.currentTarget;
      if (event.key === 'Enter' && !event.isComposing) {
        const usual = port.lines || field.value.includes('\n');
        const adds = long && (event.shiftKey || (usual && !event.metaKey && !event.ctrlKey));
        if (!adds) {
          event.preventDefault();
          field.blur();
        }
      }
      if (event.key === 'Escape') {
        field.value = began.current;
        field.blur();
      }
    },
  };
  if (!long) return <input type="text" {...props} />;
  return <textarea rows={1} wrap="off" onInput={(event) => grow(event.currentTarget)} {...props} />;
}
