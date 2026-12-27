import {heldBy} from '../collab/people.ts';
import type {NodeDoc} from '../model/doc.ts';
import {updateNode} from '../model/edits.ts';
import {elsewhere, hidden, lidOn, openCode, openFile, panel, raise, selection, stack} from '../state/view.ts';
import {classes} from '../util.ts';
import {LiveElement} from './LiveElement.tsx';
import {PortRows} from './Ports.tsx';
import {TitleBar} from './TitleBar.tsx';
import {boxes, hasContent, type Rect} from './geometry.ts';
import {placed, pressItem} from './moving.ts';
import {carried} from './reorder.ts';
import {ResizeHandle} from './Resize.tsx';
import {Hole, Screw} from './Screw.tsx';

/** One node: title, inputs, its live element, and outputs. */
export function NodeBox({node}: {node: NodeDoc}) {
  const box = boxes.value.get(node.id);
  const {id} = node;
  const content = hasContent(node);
  // On the lid of the app, or of a closed box, nothing is drawn around it
  const lid = lidOn.value || hidden.value.has(id);
  return (
    <div
      class={classes(
        'node',
        lid && 'bare',
        selection.value.has(id) && 'selected',
        heldBy.value.has(id) && 'held',
        carried.value.has(id) && 'carried'
      )}
      data-node={id}
      style={{
        ...(box && placed(box.frame)),
        zIndex: stack.value[id] ?? 1,
        '--person': heldBy.value.get(id)?.color,
        display: !lid && elsewhere.value.has(id) ? 'none' : undefined,
      }}
      onPointerDownCapture={() => lid || raise(id)}
      onPointerDown={(event) => lid || pressItem(event, id, true)}
    >
      {!lid && <TitleBar node={node} />}
      <div
        class="node-content"
        style={{...(box && placed(box.content)), display: content ? undefined : 'none'}}
        onPointerDown={(event) => lid || pressItem(event, id, false)}
      >
        <LiveElement node={node} lid={lid} />
      </div>
      {!lid && box && <PortRows box={box} />}
      {!lid && box && <CodeScrew id={id} tag={node.tag} foot={box.foot} />}
      {!lid && box && content && (
        <ResizeHandle box={box} name={id} resize={(before, size) => updateNode(before, id, size)} />
      )}
    </div>
  );
}

/** The lid of a node is its content; under it is code. That opens beside it. */
function CodeScrew({id, tag, foot}: {id: string; tag: string; foot: Rect}) {
  if (!foot.h) return null;
  if (panel.value === 'source' && openFile.value.node === id && openFile.value.tag === tag)
    return <Hole label={`put the lid on ${id}`} onClick={() => (panel.value = null)} />;
  return (
    <div class="foot" style={placed(foot)}>
      <Screw label={`take the lid off ${id}`} inside="code" onClick={() => openCode(tag, id)} />
    </div>
  );
}
