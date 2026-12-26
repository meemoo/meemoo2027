import type {Metrics} from '../../themes/index.ts';
import type {Spot} from '../model/doc.ts';

/** Straight pieces with rounded corners. */
function rounded(points: Spot[], radius: number): string {
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [before, corner, after] = [points[i - 1], points[i], points[i + 1]];
    const lengthIn = Math.hypot(corner.x - before.x, corner.y - before.y);
    const lengthOut = Math.hypot(after.x - corner.x, after.y - corner.y);
    const r = Math.min(radius, lengthIn / 2, lengthOut / 2);
    if (r < 0.5) {
      path += ` L ${corner.x} ${corner.y}`;
      continue;
    }
    const towards = (to: Spot, length: number) =>
      `${corner.x + ((to.x - corner.x) / length) * r} ${corner.y + ((to.y - corner.y) / length) * r}`;
    path += ` L ${towards(before, lengthIn)} Q ${corner.x} ${corner.y} ${towards(after, lengthOut)}`;
  }
  const last = points.at(-1)!;
  return `${path} L ${last.x} ${last.y}`;
}

/** Leaves to the right, arrives from the left, and turns square corners. */
function square(from: Spot, to: Spot, stub: number, radius: number): string {
  const [start, end] = [from.x + stub, to.x - stub];
  if (end >= start) {
    const middle = Math.round((from.x + to.x) / 2);
    return rounded([from, {x: middle, y: from.y}, {x: middle, y: to.y}, to], radius);
  }
  const middle = Math.round((from.y + to.y) / 2);
  return rounded(
    [from, {x: start, y: from.y}, {x: start, y: middle}, {x: end, y: middle}, {x: end, y: to.y}, to],
    radius
  );
}

/** In the list: out to the left, along the nodes, and back in. */
export const lanePath = (from: Spot, to: Spot, lane: number) => {
  const x = Math.min(from.x, to.x) - lane;
  return rounded([from, {x, y: from.y}, {x, y: to.y}, to], 6);
};

export function wirePath(style: Metrics['wire'], from: Spot, to: Spot): string {
  switch (style) {
    case 'cable':
      // As in 2012: 35 straight, then a curve
      return (
        `M ${from.x} ${from.y} L ${from.x + 35} ${from.y} ` +
        `C ${from.x + 60} ${from.y} ${to.x - 60} ${to.y} ${to.x - 35} ${to.y} L ${to.x} ${to.y}`
      );
    case 'noodle': {
      const reach = Math.max(30, Math.min(160, Math.hypot(to.x - from.x, to.y - from.y) / 2));
      return `M ${from.x} ${from.y} C ${from.x + reach} ${from.y} ${to.x - reach} ${to.y} ${to.x} ${to.y}`;
    }
    case 'pipe':
      return square(from, to, 24, 10);
    case 'line':
      return square(from, to, 16, 0);
  }
}
