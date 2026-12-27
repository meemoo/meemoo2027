import {isPlugged, isSameGroupPort, nextColor, wireId, type GroupPort} from '../model/doc.ts';
import {putWire} from '../model/edits.ts';
import {fits, portsSignal} from '../runtime/elements.ts';
import {removeItems, setPortName, setPublished} from '../state/commands.ts';
import {doc, edit, groupById, nodeById} from '../state/document.ts';
import {elsewhere, popover} from '../state/view.ts';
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
      <Connect node={node} port={port.name} side={side} type={port.type} />
      <Publish node={node} port={port.name} side={side} />
    </div>
  );
}

/** Wiring without dragging: every port that fits, by node. */
function Connect({node, port, side, type}: GroupPort & {type: string}) {
  const choices = doc.value.nodes.flatMap(({id}) => {
    if (id === node || elsewhere.value.has(id)) return [];
    const {inputs, outputs} = portsSignal(id).value;
    const ports = (side === 'in' ? outputs : inputs).filter((other) =>
      side === 'in' ? fits(other.type, type) : fits(type, other.type)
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
    edit((current) =>
      putWire(current, {
        id: wireId(current),
        color: nextColor(current),
        from: side === 'in' ? there : here,
        to: side === 'in' ? here : there,
      })
    );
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
        <optgroup key={id} label={id}>
          {ports.map(({name}) => (
            <option key={name} value={`${id} ${name}`}>
              {id}.{name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function Publish(port: GroupPort) {
  const group = groupById.value.get(nodeById.value.get(port.node)?.group ?? '');
  if (!group) return null;
  const published = group.ports.find((item) => isSameGroupPort(item, port));
  const where = group.kind ? `<${group.kind}>` : `“${group.label || 'group'}”`;
  return (
    <>
      <label class="popover-publish">
        <input
          type="checkbox"
          checked={Boolean(published)}
          onChange={(event) => setPublished(group.id, port, event.currentTarget.checked)}
        />
        show on {where}
      </label>
      {published && (
        <label class="popover-publish">
          as{' '}
          <input
            type="text"
            aria-label={`name on ${where}`}
            value={published.label ?? port.port}
            onChange={(event) => setPortName(group.id, port, event.currentTarget.value)}
          />
        </label>
      )}
    </>
  );
}
