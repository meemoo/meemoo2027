// The value of an input, always in view and editable in place.
import {useEffect, useRef} from 'preact/hooks';
import {sizeOf} from '../../elements/lib/image.js';
import {baseType, elementOf, imageTick, liveSignal, sendTo} from '../runtime/elements.ts';
import {TextField} from './TextField.tsx';
import {formatValue, saveValue, type ValueProps} from './values.ts';

export function PortValue(props: ValueProps) {
  const {port, node} = props;
  const type = baseType(port.type);
  if (type === 'bang') return <BangButton {...props} />;
  if (type === 'image') return <Thumbnail node={node} port={port.name} />;
  if (type === 'boolean') return <Checkbox {...props} />;
  if (type === 'color') return <ColorField {...props} />;
  if (port.options?.length) return <Choice {...props} />;
  if (['int', 'float', 'number', 'string', 'array', 'data'].includes(type)) return <TextField {...props} />;
  return <Readout node={node} port={port.name} />;
}

function BangButton({node, port}: ValueProps) {
  const element = elementOf(node);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const flash = (event: Event) => {
      if (event.target !== element || (event as CustomEvent).detail.name !== port.name) return;
      ref.current?.animate([{opacity: 0.2}, {opacity: 1}], 250);
    };
    element?.addEventListener('mm-receive', flash);
    return () => element?.removeEventListener('mm-receive', flash);
  }, [element, port.name]);
  return (
    <button
      ref={ref}
      type="button"
      class="value-bang plain"
      title={`send ${port.label ?? port.name}`}
      onClick={() => sendTo(node, port)}
    >
      bang
    </button>
  );
}

function Thumbnail({node, port}: {node: string; port: string}) {
  const image = liveSignal(node, port).value as CanvasImageSource | undefined;
  const tick = imageTick.value;
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const {width, height} = sizeOf(image);
    if (!width || !height) return;
    const scale = Math.min(canvas.width / width, canvas.height / height);
    context.drawImage(image!, 0, 0, width * scale, height * scale);
  }, [image, tick]);
  return (
    <span class="value-image" title={formatValue(image) || 'no image yet'}>
      <canvas ref={ref} width={44} height={28} />
      <span>{formatValue(image)}</span>
    </span>
  );
}

function Checkbox({node, port}: ValueProps) {
  const value = Boolean(liveSignal(node, port.name).value);
  return (
    <input
      type="checkbox"
      class="value-boolean"
      aria-label={port.name}
      checked={value}
      onChange={(event) => saveValue(node, port, String(event.currentTarget.checked))}
    />
  );
}

function Choice({node, port}: ValueProps) {
  const value = String(liveSignal(node, port.name).value ?? '');
  const options = port.options!.includes(value) ? port.options! : [value, ...port.options!];
  return (
    <select
      class="value-choice plain"
      aria-label={port.name}
      value={value}
      onChange={(event) => saveValue(node, port, event.currentTarget.value)}
    >
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

const toHex = (color: string): string => {
  const context = document.createElement('canvas').getContext('2d')!;
  context.fillStyle = '#000000';
  context.fillStyle = color;
  const [r, g, b] = context.fillStyle.startsWith('#')
    ? [1, 3, 5].map((at) => parseInt(String(context.fillStyle).slice(at, at + 2), 16))
    : String(context.fillStyle)
        .match(/[\d.]+/g)!
        .map(Number);
  return '#' + [r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
};

/** The native picker has no transparency: keep what the color had. */
function withAlpha(hex: string, before: string): string {
  const context = document.createElement('canvas').getContext('2d')!;
  context.fillStyle = before || '#000';
  const alpha = Number(String(context.fillStyle).match(/^rgba\(.*,\s*([\d.]+)\)$/)?.[1] ?? 1);
  if (alpha === 1 || alpha === 0) return hex;
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function ColorField(props: ValueProps) {
  const {node, port} = props;
  const value = String(liveSignal(node, port.name).value ?? '');
  return (
    <span class="value-color">
      <label class="swatch" title="pick a color">
        <span style={{background: value}} />
        <input
          type="color"
          tabIndex={-1}
          aria-label={`${port.name} picker`}
          list="swatches"
          value={value ? toHex(value) : '#000000'}
          onInput={(event) => saveValue(node, port, withAlpha(event.currentTarget.value, value))}
        />
      </label>
      <TextField {...props} />
    </span>
  );
}

function Readout({node, port}: {node: string; port: string}) {
  const value = liveSignal(node, port).value;
  if (value instanceof HTMLElement) return <Thumbnail node={node} port={port} />;
  return (
    <span class="value-readout" title={formatValue(value)}>
      {formatValue(value) || '—'}
    </span>
  );
}
