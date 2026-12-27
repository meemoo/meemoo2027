import {heldBy} from '../collab/people.ts';
import {localId, type NodeDoc} from '../model/doc.ts';
import {updateNode} from '../model/edits.ts';
import {kindHere} from '../state/scene.ts';
import {
  around,
  via,
  elsewhere,
  hidden,
  lidOn,
  openCode,
  openFile,
  panel,
  raise,
  selection,
  stack,
} from '../state/view.ts';
import {classes} from '../util.ts';
import {LiveElement} from './LiveElement.tsx';
import {PortRows} from './Ports.tsx';
import {goInto} from './camera.ts';
import {TitleBar} from './TitleBar.tsx';
import {boxes, hasContent, type Rect} from './geometry.ts';
import {placed, pressItem} from './moving.ts';
import {carried} from './reorder.ts';
import {ResizeHandle} from './Resize.tsx';
import {Hole, Screw} from './Screw.tsx';

/** One node: title, inputs, its live element, and outputs. */
/** `isDrawnOnly`: what runs in it is somewhere else, and laid over it. */
export function NodeBox({node, isDrawnOnly = false}: {node: NodeDoc; isDrawnOnly?: boolean}) {
  const box = boxes.value.get(node.id);
  const {id} = node;
  const content = hasContent(node);
  // On the lid of the app, or of a closed box, nothing is drawn around it
  const isAround = around.value.has(id);
  const lid = lidOn.value || hidden.value.has(id) || isAround;
  const kind = kindHere(node.tag);
  return (
    <div
      class={classes(
        'node',
        lid && 'bare',
        kind && 'of-kind',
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
      {!lid && kind && box && (
        <div class="plate" style={placed({...box.content, h: box.content.h + box.foot.h - 4})} />
      )}
      <div
        class="node-content"
        style={{...(box && placed(box.content)), display: content ? undefined : 'none'}}
        onPointerDown={(event) => lid || pressItem(event, id, false)}
      >
        {!isDrawnOnly && <LiveElement node={node} lid={lid} />}
      </div>
      {!lid && box && <PortRows box={box} />}
      {!lid && box && <CodeScrew id={id} tag={node.tag} foot={box.foot} />}
      {!lid && box && content && (
        <ResizeHandle box={box} name={localId(id)} resize={(before, size) => updateNode(before, id, size)} />
      )}
    </div>
  );
}

/** The lid of a node is its content; under it is code. That opens beside it. */
function CodeScrew({id, tag, foot}: {id: string; tag: string; foot: Rect}) {
  if (!foot.h) return null;
  const kind = kindHere(tag);
  if (kind)
    return (
      <div class="foot" style={placed(foot)}>
        <Screw
          label={`take the lid off ${localId(id)}`}
          title={
            tag.startsWith('mm-')
              ? 'take the lid off: wiring inside, to look at'
              : `take the lid off: wiring inside, of every <${tag}>`
          }
          inside="wiring"
          onClick={() => goInto({group: kind.id, via: [...via.peek(), id]})}
        />
      </div>
    );
  if (panel.value === 'source' && openFile.value.node === id && openFile.value.tag === tag)
    return <Hole label={`put the lid on ${localId(id)}`} onClick={() => (panel.value = null)} />;
  return (
    <div class="foot" style={placed(foot)}>
      <Screw label={`take the lid off ${localId(id)}`} inside="code" onClick={() => openCode(tag, id)} />
    </div>
  );
}
