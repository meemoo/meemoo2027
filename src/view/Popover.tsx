import {bayId, bayOf} from '../model/bay.ts';
import {
  endOf,
  isPlugged,
  localId,
  nextColor,
  otherSide,
  wireId,
  type PortRef,
  type Side,
} from '../model/doc.ts';
import {wiresAt} from '../model/wires.ts';
import {fits, portsSignal} from '../runtime/elements.ts';
import {plug, removeItems} from '../state/commands.ts';
import {doc} from '../state/document.ts';
import {allWires, elsewhere, popover, within} from '../state/view.ts';
import {PortValue} from './PortValue.tsx';
import {endName} from './Wires.tsx';
import {takesOneWire, wireColor} from './wiring.ts';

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
  const wires = wiresAt(allWires.value, side, {node, port: port.name});
  return (
    <div
      class="popover"
      role="dialog"
      aria-label={bayOf(node) ? endName({node, port: port.name}) : `${node} ${port.name}`}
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
        {port.label ?? (port.name || 'new port')} ({port.type})
      </h2>
      {port.description && <p>{port.description}</p>}
      {side === 'in' && !bayOf(node) && (
        <div class="popover-value">
          <PortValue node={node} port={port} />
        </div>
      )}
      {wires.length > 0 && (
        <>
          <h2>wires</h2>
          {wires.map((wire) => {
            const end = endOf(wire, otherSide(side));
            const other = isPlugged(end) ? endName(end) : 'loose end';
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
      <Connect node={node} port={port.name} side={side} type={port.type} />
    </div>
  );
}

/** Wiring without dragging: every port that fits, by node. */
function Connect({node, port, side, type}: PortRef & {side: Side; type: string}) {
  if (takesOneWire(node, port)) return null;
  const nodes = doc.value.nodes.map(({id}) => id).filter((id) => id !== node && !elsewhere.value.has(id));
  if (within.value && !bayOf(node)) nodes.push(bayId.in, bayId.out);
  const choices = nodes.flatMap((id) => {
    const {inputs, outputs} = portsSignal(id).value;
    const ports = (side === 'in' ? outputs : inputs).filter(
      ({name, type: other}) =>
        !takesOneWire(id, name) && (side === 'in' ? fits(other, type) : fits(type, other))
    );
    return ports.length ? [{id, ports}] : [];
  });
  if (!choices.length) return null;
  const connect = (value: string) => {
    const [other, name] = value.split(' ');
    const [here, there] = [
      {node, port},
      {node: other, port: name},
    ];
    plug({
      id: wireId(doc.peek()),
      color: nextColor(doc.peek()),
      from: side === 'in' ? there : here,
      to: side === 'in' ? here : there,
    });
    // It is another port now
    if (bayOf(node)) popover.value = null;
  };
  return (
    <select
      class="popover-connect"
      aria-label="connect"
      value=""
      onChange={(event) => {
        connect(event.currentTarget.value);
        event.currentTarget.value = '';
      }}
    >
      <option value="">{side === 'in' ? 'connect from…' : 'connect to…'}</option>
      {choices.map(({id, ports}) => (
        <optgroup key={id} label={bayOf(id) ? `${bayOf(id)} of this box` : localId(id)}>
          {ports.map(({name}) => (
            <option key={name} value={`${id} ${name}`}>
              {endName({node: id, port: name})}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
