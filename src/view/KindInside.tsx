// Inside a box of a kind: its nodes are drawn here, but what runs in them stays
// where it is, in that very <my-camera>. It is only laid over what is drawn, so
// going in and out stops nothing.
import {useLayoutEffect, useRef} from 'preact/hooks';
import {localId} from '../model/doc.ts';
import {homeOf, insideOf} from '../model/kinds.ts';
import {filled, type LiveBox} from '../runtime/boxes.ts';
import {elementOf, register, type LiveNode} from '../runtime/elements.ts';
import {report} from '../runtime/own.ts';
import {setValue} from '../state/commands.ts';
import {groupById, nodeById, scene} from '../state/scene.ts';
import {elsewhere, hidden, lidOn, raise, stack, via, within} from '../state/view.ts';
import {NodeBox} from './NodeBox.tsx';
import {boxes, type Rect} from './geometry.ts';
import {pressItem} from './moving.ts';

/** The definition someone is in, if any. */
const definition = () => {
  const group = groupById.value.get(within.value ?? '');
  return group && (group.kind ? group : homeOf(scene.value, group));
};

export function KindNodes() {
  const kind = definition();
  if (!kind || lidOn.value) return null;
  return (
    <>
      {insideOf(scene.value, kind)
        .nodes.filter(({id}) => !elsewhere.value.has(id) && !hidden.value.has(id))
        .map((node) => (
          <NodeBox key={node.id} node={node} isDrawnOnly />
        ))}
    </>
  );
}

const marks = ['entered', 'away', 'laid', 'closed', 'blank'];

export function KindInside() {
  /** Whatever was marked last time, to be cleaned. */
  const touched = useRef(new Set<HTMLElement>()).current;
  const known = useRef(new Map<string, {element: LiveNode; forget: () => void}>()).current;
  const kind = definition();
  const steps = via.value;
  const isLid = lidOn.value;
  const [placed, order, inClosed] = [boxes.value, stack.value, hidden.value];
  const first = elementOf(steps[0] ?? '');
  filled.value;

  const forgetAll = () => {
    for (const {forget} of known.values()) forget();
    known.clear();
  };

  useLayoutEffect(() => {
    const now = new Set<HTMLElement>();
    const mark = (element: HTMLElement, name: string, box?: Rect, z = 1) => {
      now.add(element);
      for (const other of marks) element.classList.toggle(other, other === name);
      const {style} = element;
      for (const [property, value] of Object.entries({
        left: box?.x,
        top: box?.y,
        width: box?.w,
        height: box?.h,
      }))
        style.setProperty(property, value === undefined ? null : `${value}px`);
      style.zIndex = box ? String(z) : '';
    };
    const clean = (element: HTMLElement) => {
      mark(element, '');
      if ('graph' in element) (element as LiveBox).graph?.setAttribute('layout', 'lid');
    };

    const left = new Set(known.keys());
    /** Listens to an element in here. */
    const take = (id: string, tag: string, element: LiveNode) => {
      left.delete(id);
      if (known.get(id)?.element === element) return;
      known.get(id)?.forget();
      const unregister = register(id, element, {
        persist: (attribute, text) => setValue(id, attribute, text),
        error: (error) => report(tag, error),
      });
      const aborter = new AbortController();
      const {signal} = aborter;
      const isLaid = () => element.classList.contains('laid');
      element.addEventListener('pointerdown', () => isLaid() && raise(id), {capture: true, signal});
      element.addEventListener('pointerdown', (event) => isLaid() && pressItem(event, id, false), {signal});
      known.set(id, {
        element,
        forget() {
          aborter.abort();
          unregister();
        },
      });
      // It may have been ready for long
      element.dispatchEvent(new CustomEvent('mm-ports'));
    };

    let host = first as LiveBox | undefined;
    if (kind) {
      for (const [index, id] of steps.entries()) {
        const isLast = index === steps.length - 1;
        // With the lid on, the box itself is as it is
        if (!host?.graph || (isLast && isLid)) break;
        mark(host, 'entered');
        host.graph.removeAttribute('layout');
        if (isLast) break;
        const next = host.graph.node(localId(steps[index + 1])) as LiveBox | null;
        if (next) take(steps[index + 1], nodeById.value.get(steps[index + 1])?.tag ?? '', next);
        for (const element of partsOf(scene.value, nodeById.value.get(id)?.tag, host))
          if (element !== next) mark(element, 'away');
        host = next ?? undefined;
      }
    }
    if (kind && host?.graph) {
      const {nodes, groups} = insideOf(scene.value, kind);
      const at = (id: string): Rect | undefined => {
        const box = placed.get(id);
        return box && {...box.content, x: box.frame.x + box.content.x, y: box.frame.y + box.content.y};
      };
      for (const {id, tag} of nodes) {
        const element = host.graph.node(localId(id));
        if (!element) continue;
        take(id, tag, element);
        if (isLid || inClosed.has(id)) continue;
        const box = at(id);
        mark(element, box ? 'laid' : 'away', box, order[id]);
      }
      for (const id of left) {
        known.get(id)!.forget();
        known.delete(id);
      }
      if (!isLid)
        for (const {id, collapsed} of groups) {
          const frame = host.graph.querySelector<HTMLElement>(`mm-group#${CSS.escape(localId(id))}`);
          const box = collapsed ? at(id) : undefined;
          if (!frame || !box) continue;
          mark(frame, 'closed', box, order[id]);
          frame.classList.toggle('blank', !box.h);
        }
    } else forgetAll();
    for (const element of touched) if (!now.has(element)) clean(element);
    touched.clear();
    for (const element of now) touched.add(element);
  });
  useLayoutEffect(() => forgetAll, []);
  return null;
}

/** The elements of the nodes in a running box. */
function partsOf(current: typeof scene.value, tag: string | undefined, host: LiveBox): HTMLElement[] {
  const kind = current.groups.find((group) => group.kind && group.kind === tag);
  if (!kind) return [];
  return insideOf(current, kind).nodes.flatMap(({id}) => host.graph.node(localId(id)) ?? []);
}
