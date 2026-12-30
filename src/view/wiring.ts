// Moving the ends of wires: which port a wire may go into, and what happens
// when it is let go.
import {signal} from '@preact/signals';
import {theme} from '../../themes/index.ts';
import {
  endOf,
  isPlugged,
  nextColor,
  wireId,
  type End,
  type PortRef,
  type Side,
  type Spot,
  type WireDoc,
} from '../model/doc.ts';
import {bayOf, newPort} from '../model/bay.ts';
import {baseType, findPort, fits, isNumeric, portsSignal} from '../runtime/elements.ts';
import {moveWire, plug} from '../state/commands.ts';
import {beginGesture, doc} from '../state/document.ts';
import {inList, quickAdd, select, within} from '../state/view.ts';
import {groupById} from '../state/scene.ts';
import {isOverCanvas, scrollAtEdges, toCanvas} from './camera.ts';
import {anchorOf, canvasBoxes, wireViews} from './geometry.ts';
import {elementUnder, type Drag} from './gestures.ts';

export interface WireDrag {
  /** The existing wire being moved, or null for a new one. */
  wire: WireDoc | null;
  color: string;
  /** The end that stays. */
  fixed: End;
  fixedType: string;
  /** Which end moves: "in" looks for an input. */
  side: Side;
  at: Spot;
  target: PortRef | null;
}
export const wireDrag = signal<WireDrag | null>(null);

/** The type of the port an end is plugged into; a loose end takes anything. */
export function typeAt(end: End, side: Side): string {
  return isPlugged(end) ? (findPort(end.node, side, end.port)?.type ?? 'all') : 'all';
}

/** In a plain group a port of the bay is one port inside, so its one wire can only go elsewhere. */
export const takesOneWire = (node: string, port: string) =>
  bayOf(node) !== null && port !== newPort && !groupById.value.get(within.value ?? '')?.kind;

export function canPlug(drag: WireDrag, side: Side, {node, port}: PortRef, type: string): boolean {
  if (side !== drag.side) return false;
  if (bayOf(node) && isPlugged(drag.fixed) && bayOf(drag.fixed.node)) return false;
  if (takesOneWire(node, port)) {
    const end = drag.wire && endOf(drag.wire, side);
    if (!end || !isPlugged(end) || end.node !== node || end.port !== port) return false;
  }
  return side === 'in' ? fits(drag.fixedType, type) : fits(type, drag.fixedType);
}

/** From inside, the ins are where wires start. */
const isSideOf = (half: string, side: Side) => bayOf(half) !== side;

/** The port under the pointer, or the best one of the node under it. */
function findTarget(event: PointerEvent, drag: WireDrag): PortRef | null {
  const under = elementUnder(event);
  const port = under?.closest<HTMLElement>('[data-port]');
  if (port) {
    const {side, node, port: name} = port.dataset as {side: Side; node: string; port: string};
    const type = findPort(node, side, name)?.type ?? 'all';
    return canPlug(drag, side, {node, port: name}, type) ? {node, port: name} : null;
  }
  // Anywhere else on the bay: as a new port
  const half = under?.closest<HTMLElement>('[data-bay]')?.dataset.bay;
  if (half)
    return canPlug(drag, drag.side, {node: half, port: newPort}, 'all') && isSideOf(half, drag.side)
      ? {node: half, port: newPort}
      : null;
  const node = under?.closest<HTMLElement>('[data-node]')?.dataset.node;
  if (!node || (isPlugged(drag.fixed) && drag.fixed.node === node)) return null;
  return bestPort(node, drag);
}

/**
 * The port of these that suits a wire best: one of the same type, then one
 * without a wire. Bangs and "all" take anything, so they come last.
 */
export function bestFit(
  ports: {name: string; type: string}[],
  side: Side,
  type: string,
  taken = new Set<string>()
) {
  let best: {name: string; score: number} | null = null;
  for (const port of ports) {
    if (!(side === 'in' ? fits(type, port.type) : fits(port.type, type))) continue;
    const likeness =
      port.type === type
        ? 6
        : ['bang', 'all'].includes(baseType(port.type))
          ? 0
          : isNumeric(port.type) && isNumeric(type)
            ? 4
            : 2;
    const score = likeness + (taken.has(port.name) ? 0 : 1);
    if (!best || score > best.score) best = {name: port.name, score};
  }
  return best;
}

function bestPort(node: string, drag: WireDrag): PortRef | null {
  const {inputs, outputs} = portsSignal(node).peek();
  const taken = new Set(
    doc
      .peek()
      .wires.filter((wire) => wire.id !== drag.wire?.id)
      .map((wire) => endOf(wire, drag.side))
      .filter(isPlugged)
      .filter((end) => end.node === node)
      .map((end) => end.port)
  );
  const best = bestFit(drag.side === 'in' ? inputs : outputs, drag.side, drag.fixedType, taken);
  return best && {node, port: best.name};
}

/** Where a loose end goes on the canvas when it was dropped in the list: near its other end. */
function looseSpot(fixed: End, side: Side): Spot {
  const {x, y} = anchorOf(fixed, side === 'in' ? 'out' : 'in', canvasBoxes.peek()) ?? {x: 100, y: 100};
  return {x: x + (side === 'in' ? 70 : -70), y: y + 60};
}

/**
 * Takes one end of a wire in hand; the other stays at `fixed`. `side` is the
 * kind of port the moving end looks for. Without a `wire`, a new one is made.
 */
export function dragWire(
  start: PointerEvent,
  side: Side,
  fixed: End,
  wire: WireDoc | null,
  home?: Home
): Drag {
  const other: Side = side === 'in' ? 'out' : 'in';
  const drag: WireDrag = {
    wire,
    side,
    fixed,
    color: wire?.color ?? nextColor(doc.peek()),
    fixedType: typeAt(fixed, other),
    at: toCanvas(start),
    target: null,
  };
  const sorting = home && sortAt(home);
  if (!sorting) wireDrag.value = drag;
  return scrollAtEdges({
    move(event) {
      const at = toCanvas(event);
      if (sorting?.move(at)) return void (wireDrag.value = null);
      const current = {...(wireDrag.peek() ?? drag), at};
      wireDrag.value = {...current, target: findTarget(event, current)};
    },
    end(event) {
      if (!wireDrag.peek()) return sorting?.end();
      const {target, at} = wireDrag.peek()!;
      wireDrag.value = null;
      // Dropped back on the toolbar or a panel: leave everything as it was
      if (!target && !isOverCanvas(event)) return;
      const {x, y} = inList.peek() ? looseSpot(fixed, side) : at;
      const end: End = target ?? {x: Math.round(x), y: Math.round(y)};
      const id = wire?.id ?? wireId(doc.peek());
      plug({
        id,
        color: drag.color,
        from: side === 'in' ? fixed : end,
        to: side === 'in' ? end : fixed,
      });
      if (!target) select([id]);
    },
    cancel() {
      sorting?.cancel();
      wireDrag.value = null;
    },
  });
}

/** A wire at a port with several, and where each of them is from the top. */
export interface Home {
  id: string;
  side: Side;
  slots: {id: string; at: Spot}[];
}

/** While the pointer is at the port, its wire goes past the others. Further away it is pulled out. */
function sortAt({id, side, slots}: Home) {
  const step = beginGesture();
  const reach = {x: 24, y: 14};
  const back = () => step.show((before) => before);
  return {
    move({x, y}: Spot): boolean {
      const [first, last] = [slots[0].at, slots.at(-1)!.at];
      if (Math.abs(x - first.x) > reach.x || y < first.y - reach.y || y > last.y + reach.y) {
        back();
        return false;
      }
      const near = slots.reduce((a, b) => (Math.abs(b.at.y - y) < Math.abs(a.at.y - y) ? b : a));
      step.show((before) => moveWire(before, id, side, near.id));
      return true;
    },
    end: step.commit,
    cancel: step.cancel,
  };
}

/** Asks for a node to plug the loose end into. */
export function askForNode(wire: WireDoc) {
  const view = wireViews.peek().find((item) => item.wire.id === wire.id);
  if (view) quickAdd.value = {...(isPlugged(wire.to) ? view.from : view.to), wire: wire.id};
}

/** Color of a wire in this theme. */
export function wireColor(wire: WireDoc): string {
  const {colorOf} = theme.value;
  if (!colorOf) return wire.color;
  const type = isPlugged(wire.from) ? typeAt(wire.from, 'out') : typeAt(wire.to, 'in');
  return colorOf(type);
}
