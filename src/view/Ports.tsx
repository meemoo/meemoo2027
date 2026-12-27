import {useRef} from 'preact/hooks';
import {theme} from '../../themes/index.ts';
import {samePort, type Side} from '../model/doc.ts';
import type {BayRow} from '../model/bay.ts';
import {baseType} from '../runtime/elements.ts';
import {setRowName} from '../state/commands.ts';
import {allWires, inList, popover, select} from '../state/view.ts';
import {lookingInto} from '../state/scene.ts';
import {classes, stop} from '../util.ts';
import {PortValue} from './PortValue.tsx';
import {anchorOf, type Box, type PortView} from './geometry.ts';
import {press} from './gestures.ts';
import {canPlug, dragWire, takesOneWire, wireDrag} from './wiring.ts';

export const wiresAt = (side: Side, node: string, port: string) =>
  allWires.value.filter((wire) => samePort(side === 'in' ? wire.to : wire.from, {node, port}));

function PortRow({view}: {view: PortView}) {
  const {side, node, port, label, bay} = view;
  const wires = wiresAt(side, node, port.name);
  const drag = wireDrag.value;
  const target = drag?.target?.node === node && drag.target.port === port.name && drag.side === side;
  // The wire being moved has left its plug
  const plugged = wires.some((wire) => wire.id !== drag?.wire?.id || drag.side !== side);

  const newWire = (event: PointerEvent) => {
    event.stopPropagation();
    if (event.button) return;
    // In themes without separate plugs, pulling at a plugged input unplugs it
    const isPulled = side === 'in' && (inList.peek() || theme.peek().metrics.wire !== 'cable');
    if (wires.length && (isPulled || takesOneWire(node, port.name))) return unplug(event);
    press(event, {drag: () => dragWire(event, side === 'in' ? 'out' : 'in', {node, port: port.name}, null)});
  };
  /** Beside the hole a finger scrolls the list. */
  const fromLabel = (event: PointerEvent) =>
    inList.peek() && event.pointerType === 'touch' ? event.stopPropagation() : newWire(event);
  const unplug = (event: PointerEvent) => {
    event.stopPropagation();
    const wire = wires.at(-1);
    if (event.button || !wire) return;
    select([wire.id]);
    press(event, {drag: () => dragWire(event, side, side === 'in' ? wire.from : wire.to, wire)});
  };
  const open = (event: MouseEvent) => {
    event.stopPropagation();
    const anchor = anchorOf({node, port: port.name}, side);
    if (anchor) popover.value = {node, port: port.name, side, x: anchor.x, y: anchor.y};
  };

  return (
    <div
      class={classes(
        `port port-${side} type-${baseType(port.type)}`,
        plugged && 'plugged',
        drag && (canPlug(drag, side, {node, port: port.name}, port.type) ? 'fits' : 'fades'),
        target && 'target',
        bay && !bay.row && 'new-port'
      )}
      data-port={port.name}
      data-side={side}
      data-node={node}
    >
      <button
        type="button"
        class="hole plain"
        title={`${label} (${port.type})${port.description ? `\n${port.description}` : ''}`}
        aria-label={`${side === 'in' ? 'input' : 'output'} ${label}`}
        onPointerDown={newWire}
        onClick={open}
      />
      {bay?.row ? (
        <RowName row={bay.row} />
      ) : (
        <span class="label" onPointerDown={fromLabel} onClick={open}>
          <span>{label}</span>
        </span>
      )}
      {side === 'in' && !bay && <PortValue node={node} port={port} />}
      {bay?.value && <PortValue {...bay.value} />}
      {plugged && <span class="plug" title="pull to unplug" onPointerDown={unplug} />}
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
