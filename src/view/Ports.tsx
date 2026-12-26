import {theme} from '../../themes/index.ts';
import {samePort, type Side} from '../model/doc.ts';
import {baseType} from '../runtime/elements.ts';
import {doc} from '../state/document.ts';
import {inList, popover, select} from '../state/view.ts';
import {classes, stop} from '../util.ts';
import {PortValue} from './PortValue.tsx';
import {anchorOf, type Box, type PortView} from './geometry.ts';
import {press} from './gestures.ts';
import {canPlug, dragWire, wireDrag} from './wiring.ts';

export const wiresAt = (side: Side, node: string, port: string) =>
  doc.value.wires.filter((wire) => samePort(side === 'in' ? wire.to : wire.from, {node, port}));

function PortRow({view}: {view: PortView}) {
  const {side, node, port, label} = view;
  const wires = wiresAt(side, node, port.name);
  const drag = wireDrag.value;
  const target = drag?.target?.node === node && drag.target.port === port.name && drag.side === side;
  // The wire being moved has left its plug
  const plugged = wires.some((wire) => wire.id !== drag?.wire?.id || drag.side !== side);

  const newWire = (event: PointerEvent) => {
    event.stopPropagation();
    if (event.button) return;
    // In themes without separate plugs, pulling at a plugged input unplugs it
    if (side === 'in' && wires.length && (inList.peek() || theme.peek().metrics.wire !== 'cable'))
      return unplug(event);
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
        drag && (canPlug(drag, side, port.type) ? 'fits' : 'fades'),
        target && 'target'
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
      <span class="label" onPointerDown={fromLabel} onClick={open}>
        {label}
      </span>
      {side === 'in' && <PortValue node={node} port={port} />}
      {plugged && <span class="plug" title="pull to unplug" onPointerDown={unplug} />}
    </div>
  );
}

/** Inputs above the content, outputs below it. */
export function PortRows({box: {content, inputs, outputs}}: {box: Box}) {
  const {header, pad} = theme.value.metrics;
  const rows = (views: PortView[]) =>
    views.map((view) => <PortRow key={`${view.node} ${view.port.name}`} view={view} />);
  return (
    <>
      <div class="ports ports-in" style={{top: `${header}px`}} onPointerDown={stop}>
        {rows(inputs)}
      </div>
      <div class="ports ports-out" style={{top: `${content.y + content.h + pad / 2}px`}} onPointerDown={stop}>
        {rows(outputs)}
      </div>
    </>
  );
}
