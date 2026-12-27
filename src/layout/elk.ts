// The Eclipse Layout Kernel: a document goes in, and out comes how far each node
// should move. ELK gets every box with its real port positions, and expanded
// groups as nested graphs.
import type {ELK, ElkNode} from 'elkjs/lib/elk-api.js';
import {isOfBay} from '../model/bay.ts';
import {isPlugged, membersOf, type Doc} from '../model/doc.ts';
import {groupById, nodeById} from '../state/scene.ts';
import {allWires, elsewhere, hidden, within} from '../state/view.ts';
import {bayBox, canvasBoxes, groupPad, type Box} from '../view/geometry.ts';

/** By way of a blob: a frame without an origin may not start one from an address. */
async function startWorker(): Promise<Worker> {
  const {default: url} = await import('elkjs/lib/elk-worker.min.js?url');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`ELK could not be loaded (${response.status})`);
  return new Worker(URL.createObjectURL(new Blob([await response.text()], {type: 'text/javascript'})));
}

let elk: Promise<ELK> | null = null;
/** Loaded on first use: 1.6 MB that most visits don't need. */
const getElk = () =>
  (elk ??= (async () => {
    const [{default: Elk}, worker] = await Promise.all([import('elkjs/lib/elk-api.js'), startWorker()]);
    return new Elk({workerFactory: () => worker});
  })());

const options = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  'elk.edgeRouting': 'SPLINES',
  'elk.spacing.nodeNode': '40',
  'elk.spacing.componentComponent': '60',
  'elk.layered.spacing.nodeNodeBetweenLayers': '90',
  'elk.layered.spacing.edgeNodeBetweenLayers': '30',
  // Centers every column. Straight wires would cost more: with outputs at the
  // bottom and inputs at the top, they turn each chain into a staircase
  'elk.layered.nodePlacement.strategy': 'SIMPLE',
  // Keep the person's order where it doesn't matter
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
};

function boxToElk(box: Box): ElkNode {
  const {frame, anchors} = box;
  return {
    id: box.id,
    width: frame.w,
    height: frame.h,
    layoutOptions: {'elk.portConstraints': 'FIXED_POS'},
    ports: [...anchors].map(([name, spot]) => ({
      id: `${box.id}|${name}`,
      x: spot.x - frame.x,
      y: spot.y - frame.y,
      width: 0,
      height: 0,
      layoutOptions: {
        'elk.port.side': name.startsWith('in ') ? 'WEST' : 'EAST',
      },
    })),
  };
}

function toElk(current: Doc): ElkNode {
  const visible = canvasBoxes.peek();
  const childrenOf = (group: string | undefined): ElkNode[] => {
    const items: {node: ElkNode; y: number; x: number}[] = [];
    for (const item of [...current.nodes, ...current.groups]) {
      if (item.group !== group) continue;
      const box = visible.get(item.id);
      if (box) items.push({node: boxToElk(box), x: box.frame.x, y: box.frame.y});
      else if (groupById.peek().has(item.id) && !hidden.peek().has(item.id)) {
        const children = childrenOf(item.id);
        const {side, top, bottom} = groupPad;
        items.push({
          x: 0,
          y: 0,
          node: {
            id: item.id,
            children,
            layoutOptions: {
              'elk.padding': `[top=${top},left=${side},bottom=${bottom},right=${side}]`,
            },
          },
        });
      }
    }
    // "Model order" is reading order on the canvas
    return items.sort((a, b) => a.x - b.x || a.y - b.y).map((item) => item.node);
  };
  const bayWires = allWires.peek().filter(isOfBay);
  const edges = [...current.wires, ...bayWires].flatMap(({id, from, to}) => {
    if (!isPlugged(from) || !isPlugged(to)) return [];
    if (elsewhere.peek().has(from.node) || elsewhere.peek().has(to.node)) return [];
    const boxOf = (node: string) => hidden.peek().get(node) ?? node;
    const [source, target] = [boxOf(from.node), boxOf(to.node)];
    if (source === target) return [];
    return [
      {
        id,
        sources: [`${source}|out ${from.node} ${from.port}`],
        targets: [`${target}|in ${to.node} ${to.port}`],
      },
    ];
  });
  /** The patch bay stands at both ends, so that what is wired to it comes near. */
  const bays = (['in', 'out'] as const).flatMap((half) => {
    const box = bayBox(half);
    if (
      !box ||
      !bayWires.some(({from, to}) => [from, to].some((end) => isPlugged(end) && end.node === box.id))
    )
      return [];
    const node = boxToElk(box);
    const layer = half === 'in' ? 'FIRST' : 'LAST';
    return [{...node, layoutOptions: {...node.layoutOptions, 'elk.layered.layering.layerConstraint': layer}}];
  });
  return {
    id: 'root',
    layoutOptions: options,
    children: [...bays, ...childrenOf(within.peek() ?? undefined)],
    edges,
  };
}

/** Node id → how far to move it. */
export type Moves = Map<string, {dx: number; dy: number}>;

export async function computeMoves(current: Doc): Promise<Moves> {
  const visible = canvasBoxes.peek();
  // A failed start is tried again next time
  const kernel = await getElk().catch((error) => {
    elk = null;
    throw error;
  });
  const result = await kernel.layout(toElk(current));
  const moves: Moves = new Map();
  const read = (parent: ElkNode, x: number, y: number) => {
    for (const child of parent.children ?? []) {
      const [left, top] = [x + (child.x ?? 0), y + (child.y ?? 0)];
      const box = visible.get(child.id);
      if (!box) {
        read(child, left, top);
        continue;
      }
      const move = {
        dx: Math.round(left - box.frame.x),
        dy: Math.round(top - box.frame.y),
      };
      const inside = nodeById.peek().has(child.id) ? [child.id] : membersOf(current, child.id).nodes;
      for (const id of inside) moves.set(id, move);
    }
  };
  read(result, 40, 40);
  return moves;
}
