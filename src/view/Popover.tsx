import {isPlugged, isSameGroupPort, type GroupPort} from '../model/doc.ts';
import {portsSignal} from '../runtime/elements.ts';
import {removeItems, setPublished} from '../state/commands.ts';
import {groupById, nodeById} from '../state/document.ts';
import {popover} from '../state/view.ts';
import {PortValue} from './PortValue.tsx';
import {wiresAt} from './Ports.tsx';
import {wireColor} from './wiring.ts';

/** Details of one port: what it takes, its value, and its wires. */
export function PortPopover() {
  const open = popover.value;
  if (!open) return null;
  const {node, side} = open;
  const {inputs, outputs} = portsSignal(node).value;
  const port = (side === 'in' ? inputs : outputs).find((item) => item.name === open.port) ?? {
    name: open.port,
    type: 'all',
    kind: 'field',
  };
  const wires = wiresAt(side, node, port.name);
  return (
    <div
      class="popover"
      role="dialog"
      aria-label={`${node} ${port.name}`}
      style={{left: `${open.x}px`, top: `${open.y + 12}px`}}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        class="close icon-cancel"
        title="close"
        aria-label="close"
        onClick={() => (popover.value = null)}
      />
      <h2>
        {port.name} ({port.type})
      </h2>
      {port.description && <p>{port.description}</p>}
      {side === 'in' && (
        <div class="popover-value">
          <PortValue node={node} port={port} />
        </div>
      )}
      {wires.length > 0 && (
        <>
          <h2>wires</h2>
          {wires.map((wire) => {
            const end = side === 'in' ? wire.from : wire.to;
            const other = isPlugged(end) ? `${end.node}.${end.port}` : 'loose end';
            return (
              <div class="popover-wire" key={wire.id}>
                <span class="wire-dot" style={{background: wireColor(wire)}} />
                <span>{side === 'in' ? `from ${other}` : `to ${other}`}</span>
                <button
                  type="button"
                  class="icon-scissors"
                  title="disconnect"
                  aria-label={`disconnect ${other}`}
                  onClick={() => removeItems([wire.id])}
                />
              </div>
            );
          })}
        </>
      )}
      <Publish node={node} port={port.name} side={side} />
    </div>
  );
}

function Publish(port: GroupPort) {
  const group = groupById.value.get(nodeById.value.get(port.node)?.group ?? '');
  if (!group) return null;
  return (
    <label class="popover-publish">
      <input
        type="checkbox"
        checked={group.ports.some((item) => isSameGroupPort(item, port))}
        onChange={(event) => setPublished(group.id, port, event.currentTarget.checked)}
      />
      show on “{group.label || 'group'}”
    </label>
  );
}
