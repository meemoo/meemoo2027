// The nodes of the app, nested in the page as in the saved file: what is in a
// group is inside an <mm-group>, and all in the order of the list, for who goes
// from one to the next with the keyboard. Views only draw around them, so an
// element moves when it changes groups or its place in the list, and never else.
import {render, type RefObject} from 'preact';
import {useLayoutEffect, useRef} from 'preact/hooks';
import {insideOf} from '../model/kinds.ts';
import {listOf} from '../model/order.ts';
import {doc} from '../state/document.ts';
import {nodeById} from '../state/scene.ts';
import {around, elsewhere, lidOn, raise, stack} from '../state/view.ts';
import {NodeBox} from './NodeBox.tsx';
import {boxes} from './geometry.ts';
import {pressItem} from './moving.ts';

/**
 * Puts an element into another one. Where the browser can (not yet in Safari),
 * it moves as it is: pages in it don't reload, and sound and cameras run on.
 */
function put(parent: Element, child: Element) {
  if (child.parentNode === parent) return;
  if (parent.moveBefore && parent.isConnected && child.isConnected) parent.moveBefore(child, null);
  else parent.append(child);
}

/**
 * Puts these in this order. One that runs already only moves if it can as it is. Where the
 * browser can't, a camera that runs on is worth more: it is in its place the next time it opens.
 */
const isRunning = (place: Element) => place.querySelector('.node') !== null;
function sort(parent: Element, children: Element[]) {
  let next: Element | null = null;
  for (const child of children.toReversed()) {
    let after = child.nextElementSibling;
    while (after && !children.includes(after)) after = after.nextElementSibling;
    if (after !== next) {
      if (parent.moveBefore && parent.isConnected) parent.moveBefore(child, next);
      else if (!isRunning(child)) parent.insertBefore(child, next);
    }
    next = child;
  }
}

export function Nodes({root}: {root: RefObject<HTMLElement | null>}) {
  /** Where each node is drawn. Ours to move, which is why Preact renders into them one by one. */
  const places = useRef(new Map<string, HTMLElement>()).current;
  const frames = useRef(new Map<string, HTMLElement>()).current;
  // What is in the definition of a kind runs in the boxes of that kind, not here
  const {nodes, groups} = insideOf(doc.value);
  // Read here, so that a change of any brings us back
  const [isLid, closed, order, outside] = [lidOn.value, boxes.value, stack.value, elsewhere.value];
  const way = around.value;

  useLayoutEffect(() => {
    for (const {id} of groups) {
      if (frames.has(id)) continue;
      const frame = document.createElement('mm-group');
      frame.id = id;
      // A press on the lid chooses the box, as with a node
      const isClosed = () => frame.classList.contains('closed');
      frame.addEventListener('pointerdown', () => isClosed() && raise(id), {capture: true});
      frame.addEventListener('pointerdown', (event) => isClosed() && pressItem(event, id, false));
      frames.set(id, frame);
    }
    const inside = (group?: string) => (group && frames.get(group)) || root.current!;
    // Outer ones first, so that what moves goes from one place in the page to another
    const placed = new Set<string>();
    const place = ({id, group}: {id: string; group?: string}) => {
      if (placed.has(id)) return;
      placed.add(id);
      const outer = groups.find((item) => item.id === group);
      if (outer) place(outer);
      put(inside(group), frames.get(id)!);
    };
    groups.forEach(place);

    const fresh = new Map<Element, string>();
    for (const {id, group} of nodes) {
      const known = places.get(id);
      const at = known ?? document.createElement('div');
      put(inside(group), at);
      if (known) continue;
      at.className = 'place';
      places.set(id, at);
      fresh.set(at, id);
    }
    const left = new Set(nodes.map((node) => node.id));
    for (const [id, at] of places) {
      if (left.has(id)) continue;
      render(null, at);
      at.remove();
      places.delete(id);
    }
    for (const group of [undefined, ...groups.map((item) => item.id)]) {
      const items = listOf(doc.peek(), group).map(({id}) => places.get(id) ?? frames.get(id)!);
      sort(inside(group), items);
    }
    // In their place by now, so that nothing moves that runs
    for (const [at, id] of fresh) render(<Place id={id} />, at);
    // For the lid: what is on it, and in which order. That of a box is only that box
    const isOn = (id: string, lid: boolean) =>
      isLid && way.size ? way.has(id) || (lid && !outside.has(id)) : lid;
    for (const group of [undefined, ...groups.map((item) => item.id)]) {
      listOf(doc.peek(), group).forEach(({id, lid}, index) => {
        const at = places.get(id) ?? frames.get(id)!;
        at.toggleAttribute('lid', isOn(id, lid));
        at.style.setProperty('--order', String(index));
      });
    }
    // The lid of a closed box lies on its plate
    for (const [id, frame] of frames) {
      const box = isLid ? undefined : closed.get(id);
      frame.classList.toggle('closed', Boolean(box));
      // Nothing is on it: only the plate
      frame.classList.toggle('blank', Boolean(box && !box.content.h));
      const {x = 0, y = 0} = box?.frame ?? {};
      const at = box?.content;
      const place = at
        ? {left: x + at.x, top: y + at.y, width: at.w, height: at.h}
        : {left: null, top: null, width: null, height: null};
      for (const [name, value] of Object.entries(place))
        frame.style.setProperty(name, value === null ? null : `${value}px`);
      frame.style.zIndex = at ? String(order[id] ?? 1) : '';
    }
    for (const [id, frame] of frames) {
      if (placed.has(id)) continue;
      frame.remove();
      frames.delete(id);
    }
  });

  useLayoutEffect(
    () => () => {
      for (const at of places.values()) render(null, at);
    },
    []
  );

  return null;
}

function Place({id}: {id: string}) {
  const node = nodeById.value.get(id);
  return node ? <NodeBox node={node} /> : null;
}

declare global {
  interface Element {
    moveBefore?(child: Node, before: Node | null): void;
  }
}
