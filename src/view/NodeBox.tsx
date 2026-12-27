import {heldBy} from '../collab/people.ts';
import type {NodeDoc} from '../model/doc.ts';
import {updateNode} from '../model/edits.ts';
import {beginGesture, hidden} from '../state/document.ts';
import {inList, raise, selection, stack, viewport} from '../state/view.ts';
import {classes} from '../util.ts';
import {LiveElement} from './LiveElement.tsx';
import {PortRows} from './Ports.tsx';
import {TitleBar} from './TitleBar.tsx';
import {boxes, hasContent, type Box} from './geometry.ts';
import {startDrag} from './gestures.ts';
import {placed, pressItem} from './moving.ts';
import {carried} from './reorder.ts';

/** One node: title, inputs, its live element, and outputs. */
export function NodeBox({node}: {node: NodeDoc}) {
  const isHidden = hidden.value.has(node.id);
  const box = boxes.value.get(node.id);
  const {id} = node;
  const content = hasContent(node);
  return (
    <div
      class={classes(
        'node',
        selection.value.has(id) && 'selected',
        heldBy.value.has(id) && 'held',
        carried.value.has(id) && 'carried'
      )}
      data-node={id}
      style={{
        ...(box && placed(box.frame)),
        zIndex: stack.value[id] ?? 1,
        '--person': heldBy.value.get(id)?.color,
        display: isHidden ? 'none' : undefined,
      }}
      onPointerDownCapture={() => raise(id)}
      onPointerDown={(event) => pressItem(event, id, true)}
    >
      <TitleBar node={node} />
      <div
        class="node-content"
        style={{...(box && placed(box.content)), display: content ? undefined : 'none'}}
        onPointerDown={(event) => pressItem(event, id, false)}
      >
        <LiveElement node={node} />
      </div>
      {box && <PortRows box={box} />}
      {box && content && <ResizeHandle node={node} box={box} />}
    </div>
  );
}

/** At the corner of the content, because that is what it resizes. */
function ResizeHandle({node, box}: {node: NodeDoc; box: Box}) {
  const {x, y, w, h} = box.content;
  const start = (event: PointerEvent) => {
    event.stopPropagation();
    if (event.button) return;
    const gesture = beginGesture();
    const {zoom} = viewport.peek();
    startDrag(event, {
      move(e) {
        const w = Math.max(80, Math.round(node.w + (e.clientX - event.clientX) / zoom));
        const h = Math.max(24, Math.round(node.h + (e.clientY - event.clientY) / zoom));
        // The list has a width of its own
        gesture.show((before) => updateNode(before, node.id, inList.peek() ? {h} : {w, h}));
      },
      end: () => gesture.commit(),
      cancel: () => gesture.cancel(),
    });
  };
  return (
    <span
      class="resize"
      title="resize"
      style={{left: `${x + w}px`, top: `${y + h}px`}}
      onPointerDown={start}
    />
  );
}
