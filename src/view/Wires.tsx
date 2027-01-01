import {signal} from '@preact/signals';
import {theme, type Metrics} from '../../themes/index.ts';
import {bayOf} from '../model/bay.ts';
import {isPlugged, localId, otherSide, type End, type Spot, type WireDoc} from '../model/doc.ts';
import {removeItems} from '../state/commands.ts';
import {groupById, nodeById} from '../state/scene.ts';
import {bay, inList, raise, select, selection} from '../state/view.ts';
import {classes} from '../util.ts';
import {anchorOf, groupFrames, wireViews} from './geometry.ts';
import {lanePath, wirePath} from './paths.ts';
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

/** In the list wires run beside the nodes; a loose one is short and straight. */
const pathOf = (style: Metrics['wire'], from: Spot, to: Spot, lane?: number) =>
  !inList.value
    ? wirePath(style, from, to)
    : lane === undefined
      ? `M ${from.x} ${from.y} L ${to.x} ${to.y}`
      : lanePath(from, to, lane);

/** Whether a wire has an end in an open box. */
const isOfBox = ({from, to}: WireDoc) =>
  [from, to].some((end) => {
    let id = isPlugged(end) ? nodeById.value.get(end.node)?.group : undefined;
    while (id && !groupFrames.value.has(id)) id = groupById.value.get(id)?.group;
    return Boolean(id);
  });

/** The drawn wires, under the nodes: those of open boxes lie on them, the others pass behind. */
export function Wires({ofBoxes}: {ofBoxes: boolean}) {
  const style = theme.value.metrics.wire;
  const drag = wireDrag.value;
  const order = lifted.value;
  const views = wireViews.value
    .filter(({wire}) => isOfBox(wire) === ofBoxes)
    .sort((a, b) => order.indexOf(a.wire.id) - order.indexOf(b.wire.id));
  return (
    <svg class="wires" width="1" height="1">
      {views.map(({wire, from, to, lane}) => {
        const path = pathOf(style, from, to, lane);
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

export function endName(end: End): string {
  if (!isPlugged(end)) return 'nothing yet';
  const half = bayOf(end.node);
  if (!half) return `${localId(end.node)}.${end.port}`;
  const row = bay.value.find((item) => item.side === half && item.id === end.port);
  return row ? `${half} “${row.label}”` : `${half}, as a new port`;
}
const describe = (wire: WireDoc) => `${endName(wire.from)} → ${endName(wire.to)}\ndouble-click to remove`;

/** The wire in hand, over everything. */
export function WirePreview() {
  const drag = wireDrag.value;
  if (!drag) return null;
  // A loose end in the list is drawn somewhere else than the document has it
  const view = wireViews.value.find(({wire}) => wire.id === drag.wire?.id);
  const fixed = view
    ? drag.side === 'in'
      ? view.from
      : view.to
    : anchorOf(drag.fixed, otherSide(drag.side));
  if (!fixed) return null;
  const at = drag.target ? (anchorOf(drag.target, drag.side) ?? drag.at) : drag.at;
  const [from, to] = drag.side === 'in' ? [fixed, at] : [at, fixed];
  return (
    <svg class="wires wires-preview" width="1" height="1">
      <Cable
        path={pathOf(theme.value.metrics.wire, from, to, 20)}
        color={drag.wire ? wireColor(drag.wire) : drag.color}
        className="wire-group preview"
      />
      <circle class="wire-tip" cx={at.x} cy={at.y} r="4" />
    </svg>
  );
}

/** The working part: real <mm-wire> elements, the same as in a saved page, and in the same order. */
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
      'mm-viewsource': any;
    }
  }
}
