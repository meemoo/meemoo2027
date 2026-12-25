import {signal} from '@preact/signals';
import {theme} from '../../themes/index.ts';
import {isPlugged, type End, type WireDoc} from '../model/doc.ts';
import {removeItems} from '../state/commands.ts';
import {raise, select, selection} from '../state/view.ts';
import {classes} from '../util.ts';
import {anchorOf, wireViews} from './geometry.ts';
import {wirePath} from './paths.ts';
import {wireColor, wireDrag} from './wiring.ts';

/** Wires drawn on top, because someone touched them last. */
const lifted = signal<string[]>([]);
const lift = (id: string) => (lifted.value = [...lifted.peek().filter((item) => item !== id), id]);

function Cable({path, color, className}: {path: string; color: string; className: string}) {
  return (
    <g class={className} style={{'--wire': color}}>
      <path class="wire-shadow" d={path} />
      <path class="wire" d={path} />
      <path class="wire-shine" d={path} />
    </g>
  );
}

/** The drawn wires, under the nodes. */
export function Wires() {
  const style = theme.value.metrics.wire;
  const drag = wireDrag.value;
  const order = lifted.value;
  const views = [...wireViews.value].sort((a, b) => order.indexOf(a.wire.id) - order.indexOf(b.wire.id));
  return (
    <svg class="wires" width="1" height="1">
      {views.map(({wire, from, to}) => {
        const path = wirePath(style, from, to);
        const moving = drag?.wire?.id === wire.id;
        return (
          <g
            key={wire.id}
            data-wire={wire.id}
            onPointerDown={(event) => {
              if (event.button) return;
              event.stopPropagation();
              select([wire.id]);
              lift(wire.id);
              for (const end of [wire.from, wire.to]) if (isPlugged(end)) raise(end.node);
            }}
            onDblClick={(event) => {
              event.stopPropagation();
              removeItems([wire.id]);
            }}
          >
            <title>{describe(wire)}</title>
            <Cable
              path={path}
              color={wireColor(wire)}
              className={classes(
                'wire-group',
                selection.value.has(wire.id) && 'selected',
                moving && 'moving'
              )}
            />
            <path class="wire-hit" d={path} />
          </g>
        );
      })}
    </svg>
  );
}

export const endName = (end: End) => (isPlugged(end) ? `${end.node}.${end.port}` : 'nothing yet');
const describe = (wire: WireDoc) => `${endName(wire.from)} → ${endName(wire.to)}\ndouble-click to remove`;

/** The wire in hand, over everything. */
export function WirePreview() {
  const drag = wireDrag.value;
  if (!drag) return null;
  const fixed = anchorOf(drag.fixed, drag.side === 'in' ? 'out' : 'in');
  if (!fixed) return null;
  const at = drag.target ? (anchorOf(drag.target, drag.side) ?? drag.at) : drag.at;
  const [from, to] = drag.side === 'in' ? [fixed, at] : [at, fixed];
  return (
    <svg class="wires wires-preview" width="1" height="1">
      <Cable
        path={wirePath(theme.value.metrics.wire, from, to)}
        color={drag.wire ? wireColor(drag.wire) : drag.color}
        className="wire-group preview"
      />
      <circle class="wire-tip" cx={at.x} cy={at.y} r="4" />
    </svg>
  );
}

/** The working part: real <mm-wire> elements, the same as in a saved page. */
export function LiveWires({wires}: {wires: WireDoc[]}) {
  return (
    <>
      {wires.map((wire) => {
        const [from, to] = [wire.from, wire.to];
        return (
          <mm-wire
            key={wire.id}
            data-id={wire.id}
            {...(isPlugged(from) && {from: from.node, out: from.port})}
            {...(isPlugged(to) && {to: to.node, in: to.port})}
          />
        );
      })}
    </>
  );
}

declare module 'preact' {
  namespace JSX {
    interface IntrinsicElements {
      'mm-graph': any;
      'mm-wire': any;
    }
  }
}
