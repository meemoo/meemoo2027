import {signal} from '@preact/signals';
import {useEffect} from 'preact/hooks';
import {isPlugged, type Side, type Spot, type WireDoc} from '../model/doc.ts';
import {elementOf} from '../runtime/elements.ts';
import {select} from '../state/view.ts';
import {endName} from './Wires.tsx';
import {wireViews} from './geometry.ts';
import {press} from './gestures.ts';
import {formatValue} from './values.ts';
import {askForNode, dragWire, wireColor, wireDrag} from './wiring.ts';

/** Plugs of loose ends: drag to a port, or click to add a node there. */
export function LooseEnds() {
  const drag = wireDrag.value;
  return (
    <>
      {wireViews.value.flatMap(({wire, from, to}) =>
        (['out', 'in'] as Side[]).map((side) => {
          const end = side === 'in' ? wire.to : wire.from;
          if (isPlugged(end) || (drag?.wire?.id === wire.id && drag.side === side)) return null;
          return (
            <LooseEnd key={`${wire.id} ${side}`} wire={wire} side={side} at={side === 'in' ? to : from} />
          );
        })
      )}
    </>
  );
}

function LooseEnd({wire, side, at}: {wire: WireDoc; side: Side; at: Spot}) {
  const other = side === 'in' ? wire.from : wire.to;
  return (
    <div
      class={`loose loose-${side}`}
      data-loose={wire.id}
      style={{left: `${at.x}px`, top: `${at.y}px`, '--wire': wireColor(wire)}}
    >
      <button
        type="button"
        class="plug plain"
        title="a loose end: drag it to a port, or click to add a node here"
        aria-label={`loose end of ${endName(other)}`}
        onPointerDown={(event) => {
          event.stopPropagation();
          if (event.button) return;
          select([wire.id]);
          press(event, {click: () => askForNode(wire), drag: () => dragWire(event, side, other, wire)});
        }}
      />
      {side === 'in' && isPlugged(wire.from) && <Probe end={wire.from} />}
    </div>
  );
}

/** A loose end shows what comes out of it, so a wire doubles as a probe. */
const probes = signal<Record<string, unknown>>({});
function Probe({end}: {end: {node: string; port: string}}) {
  const key = `${end.node} ${end.port}`;
  const element = elementOf(end.node);
  useEffect(() => {
    if (!element) return;
    let last = 0;
    const show = (value: unknown) => (probes.value = {...probes.peek(), [key]: value});
    const listener = (event: Event) => {
      if (event.target !== element || !(event instanceof CustomEvent) || performance.now() - last < 80)
        return;
      last = performance.now();
      show(event.detail);
    };
    element.addEventListener(end.port, listener);
    const known = element.retained?.(end.port);
    if (known !== undefined) show(known);
    return () => {
      element.removeEventListener(end.port, listener);
      const {[key]: _, ...rest} = probes.peek();
      probes.value = rest;
    };
  }, [element, end.port]);
  const value = probes.value[key];
  if (value === undefined) return null;
  return <span class="probe">{value === true ? 'bang' : formatValue(value)}</span>;
}
