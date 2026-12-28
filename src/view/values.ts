// The value of an input: as text, as saved, and changed by hand.
import {sizeOf} from '../../elements/lib/image.js';
import {serialize} from '../../elements/lib/types.js';
import {kebab, sendTo, type Port} from '../runtime/elements.ts';
import {setValue} from '../state/commands.ts';
import {nodeById} from '../state/scene.ts';

/** What every control for a value gets. */
export interface ValueProps {
  node: string;
  port: Port;
}

export function formatValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(4)));
  }
  if (value instanceof HTMLElement) {
    const {width, height} = sizeOf(value);
    return `${width}×${height}`;
  }
  if (Array.isArray(value)) return value.map(formatValue).join(', ');
  if (typeof value === 'object') {
    // An animation, a melody, a sound
    const {frames, phrases, label} = value as {frames?: unknown[]; phrases?: unknown[][]; label?: string};
    if (frames) return `${frames.length} frames`;
    if (phrases) return `${phrases.flat().length} notes`;
    return label ?? '{…}';
  }
  return String(value);
}

/** For editing: whole, where formatValue() abbreviates, and read back as the same value. */
export function editableValue(type: string, value: unknown): string {
  const text = serialize(type, value) ?? '';
  // A list of objects has one on each line
  if (!Array.isArray(value) || !value.some((item) => item && typeof item === 'object')) return text;
  return `[\n${value.map((item) => JSON.stringify(item) ?? 'null').join(',\n')}\n]`;
}

/** The saved text of an input: an attribute, like in the HTML. */
export const savedText = (node: string, port: Port) => nodeById.value.get(node)?.attrs[kebab(port.name)];

export function saveValue(node: string, port: Port, text: string | null) {
  const attribute = kebab(port.name);
  const same = (nodeById.peek().get(node)?.attrs[attribute] ?? null) === text;
  setValue(node, attribute, text);
  // Same text again: the attribute doesn't change, but a wire may have
  // brought another value since, so send it by hand
  if (same && text !== null && !text.startsWith('=')) sendTo(node, port, text);
}
