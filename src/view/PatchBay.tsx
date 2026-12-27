// Inside a box: its own ports, the ins at the left and the outs at the right, as
// rows of ports like those of a node. A wire to a port in here makes one, or
// another end of one; its name is what the box calls it outside.
import type {Side} from '../model/doc.ts';
import {inList} from '../state/view.ts';
import {classes, stop} from '../util.ts';
import {PortRows} from './Ports.tsx';
import {bayBox} from './geometry.ts';
import {placed} from './moving.ts';

export const PatchBay = () => (
  <>
    <Half side="in" />
    <Half side="out" />
  </>
);

function Half({side}: {side: Side}) {
  const box = bayBox(side);
  if (!box) return null;
  return (
    <section
      class={classes('node bay', `bay-${side}`)}
      data-bay={box.id}
      aria-label={side === 'in' ? 'ins of this box' : 'outs of this box'}
      style={{...placed(box.frame), zIndex: 1}}
      onPointerDown={inList.value ? undefined : stop}
    >
      <header class="node-title">{side}</header>
      <PortRows box={box} />
    </section>
  );
}
