import {useRef} from 'preact/hooks';
import {theme} from '../../themes/index.ts';
import type {WireDoc} from '../model/doc.ts';
import type {BayRow} from '../model/bay.ts';
import {baseType} from '../runtime/elements.ts';
import {moveWire, setRowName} from '../state/commands.ts';
import {edit} from '../state/document.ts';
import {inList, popover, select} from '../state/view.ts';
import {lookingInto} from '../state/scene.ts';
import {classes, stop} from '../util.ts';
import {PortValue} from './PortValue.tsx';
import {anchorOf, type Box, type PortView} from './geometry.ts';
import {press} from './gestures.ts';
import {endName} from './Wires.tsx';
import {canPlug, dragWire, takesOneWire, wireDrag, type Home} from './wiring.ts';

function PortRow({view}: {view: PortView}) {
  const {side, node, port, label, wires, bay} = view;
  const drag = wireDrag.value;
  const target = drag?.target?.node === node && drag.target.port === port.name && drag.side === side;
  const plugged = wires.some((wire) => wire.id !== drag?.wire?.id || drag.side !== side);

  /** Where the wires are now, if there are several to go past. */
  const homeOf = (wire?: WireDoc): Home | undefined => {
    const slots = wires.map(({id}) => ({id, at: anchorOf({node, port: port.name}, side, undefined, id)!}));
    return wire && slots.length > 1 ? {id: wire.id, side, slots} : undefined;
  };
  const newWire = (event: PointerEvent, wire = wires.at(-1)) => {
    event.stopPropagation();
    if (event.button) return;
    // In themes without separate plugs, pulling at a plugged input unplugs it
    const isPulled = side === 'in' && (inList.peek() || theme.peek().metrics.wire !== 'cable');
    if (wire && (isPulled || takesOneWire(node, port.name))) return unplug(event, wire);
    const other = side === 'in' ? 'out' : 'in';
    const home = homeOf(wire);
    if (home) select([home.id]);
    press(event, {drag: () => dragWire(event, other, {node, port: port.name}, null, home)});
  };
  /** Beside the hole a finger scrolls the list. */
  const fromLabel = (event: PointerEvent) =>
    inList.peek() && event.pointerType === 'touch' ? event.stopPropagation() : newWire(event);
  const unplug = (event: PointerEvent, wire: WireDoc) => {
    event.stopPropagation();
    if (event.button) return;
    select([wire.id]);
    const fixed = side === 'in' ? wire.from : wire.to;
    press(event, {drag: () => dragWire(event, side, fixed, wire, homeOf(wire))});
  };
  /** Arrow keys take a wire past its neighbor, and stay with it. */
  const move = (event: KeyboardEvent, at: number) => {
    const to = at + (event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0);
    if (to === at || wires.length < 2) return;
    event.preventDefault();
    if (!wires[to]) return;
    const holes = (event.currentTarget as Element).closest('.port')!.querySelectorAll<HTMLElement>('.hole');
    edit((current) => moveWire(current, wires[at].id, side, wires[to].id));
    holes[to].focus();
  };
  const open = (event: MouseEvent) => {
    event.stopPropagation();
    const anchor = anchorOf({node, port: port.name}, side);
    if (anchor) popover.value = {node, port: port.name, side, x: anchor.x, y: anchor.y};
  };

  const description = port.description ? `\n${port.description}` : '';
  const hole = (at: number) => {
    const wire: WireDoc | undefined = wires[at];
    const isOne = wires.length > 1;
    return (
      <button
        type="button"
        class="hole plain"
        title={`${label} (${port.type})${description}${isOne ? '\ndrag up or down to change the order' : ''}`}
        aria-label={
          `${side === 'in' ? 'input' : 'output'} ${label}` +
          (isOne
            ? `, wire ${at + 1} of ${wires.length}: ${endName(side === 'in' ? wire.from : wire.to)}`
            : '')
        }
        onPointerDown={(event) => newWire(event, wire)}
        onKeyDown={(event) => move(event, at)}
        onClick={open}
      />
    );
  };
  // The wire being moved has left its plug
  const plug = (wire?: WireDoc) =>
    wire &&
    !(wire.id === drag?.wire?.id && drag.side === side) && (
      <span
        class="plug"
        title={wires.length > 1 ? 'pull to unplug, or drag past the others' : 'pull to unplug'}
        onPointerDown={(event) => unplug(event, wire)}
      />
    );

  return (
    <div
      class={classes(
        `port port-${side} type-${baseType(port.type)}`,
        plugged && 'plugged',
        drag && (canPlug(drag, side, {node, port: port.name}, port.type) ? 'fits' : 'fades'),
        target && 'target',
        bay && !bay.row && 'new-port'
      )}
      style={{'--slots': Math.max(1, wires.length)}}
      data-port={port.name}
      data-side={side}
      data-node={node}
    >
      {hole(0)}
      {bay?.row ? (
        <RowName row={bay.row} />
      ) : (
        <span class="label" onPointerDown={fromLabel} onClick={open}>
          <span>{label}</span>
        </span>
      )}
      {side === 'in' && !bay && <PortValue node={node} port={port} />}
      {bay?.value && <PortValue {...bay.value} />}
      {plug(wires[0])}
      {/* The first is in the row of the label, the others below it */}
      {wires.slice(1).map((wire, i) => (
        <div key={i} class="slot" style={{'--slot': i + 1}}>
          {hole(i + 1)}
          {plug(wire)}
        </div>
      ))}
    </div>
  );
}

/** What a port of the box is called outside. */
function RowName({row}: {row: BayRow}) {
  const before = useRef(row.label);
  const {label} = row;
  return (
    <input
      type="text"
      class="label plain"
      aria-label={`name of ${label}`}
      title={label}
      spellcheck={false}
      readOnly={Boolean(lookingInto.value)}
      value={label}
      onPointerDown={stop}
      onFocus={() => (before.current = label)}
      onKeyDown={(event) => {
        event.stopPropagation();
        const field = event.currentTarget;
        if (event.key === 'Escape') field.value = before.current;
        if (event.key === 'Enter' || event.key === 'Escape') field.blur();
      }}
      onBlur={(event) => {
        const field = event.currentTarget;
        if (field.value === before.current) return;
        const {value} = field;
        // What it is called in the end may be another name
        field.value = before.current;
        setRowName(row, value);
      }}
    />
  );
}

/** Inputs, and under them outputs. */
export function PortRows({box: {inputs, outputs}}: {box: Box}) {
  const rows = (views: PortView[]) =>
    views.map((view) => <PortRow key={`${view.side} ${view.node} ${view.port.name}`} view={view} />);
  return (
    <div class="ports" style={{top: `${theme.value.metrics.header}px`}} onPointerDown={stop}>
      {rows(inputs)}
      {rows(outputs)}
    </div>
  );
}
