// Inside a box: its own ports, at its sides, with the wires that go through them.
import {borderPorts} from './geometry.ts';

export const BorderPorts = () => (
  <>
    {borderPorts.value.map(({side, node, port, label, at}) => (
      <div
        key={`${side} ${node} ${port.name}`}
        class={`border-port border-${side}`}
        style={{left: `${at.x}px`, top: `${at.y}px`}}
        title={`${side === 'in' ? 'comes into' : 'goes out of'} this box: ${node}.${port.name}`}
      >
        <span>{label}</span>
        <i />
      </div>
    ))}
  </>
);
