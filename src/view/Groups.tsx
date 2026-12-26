// Groups: open, an area around their nodes; collapsed, a box like a node's.
import type {GroupDoc} from '../model/doc.ts';
import {setGroupLabel, toggleGroup} from '../state/commands.ts';
import {doc, groupById, hidden} from '../state/document.ts';
import {inList, raise, selection, stack} from '../state/view.ts';
import {classes, stop} from '../util.ts';
import {Grip} from './Grip.tsx';
import {PortRows} from './Ports.tsx';
import {boxes, groupFrames} from './geometry.ts';
import {placed, pressItem} from './moving.ts';
import {carried} from './reorder.ts';

/** Expanded groups: a labeled area behind their nodes. */
export function GroupFrames() {
  const order = [...groupFrames.value].sort(([, a], [, b]) => b.w * b.h - a.w * a.h);
  return (
    <>
      {order.map(([id, frame]) => {
        const group = groupById.value.get(id);
        if (!group) return null;
        return (
          <div
            key={id}
            class={classes(
              'group-frame',
              selection.value.has(id) && 'selected',
              carried.value.has(id) && 'carried'
            )}
            data-group={id}
            style={placed(frame)}
          >
            <header class="group-title" onPointerDown={(event) => pressItem(event, id, true)}>
              {inList.value && <Grip id={id} name={group.label || 'group'} />}
              <button
                type="button"
                class="collapse icon-down-open"
                title="collapse group"
                aria-label={`collapse ${group.label || 'group'}`}
                onPointerDown={stop}
                onClick={() => toggleGroup(id)}
              />
              <input
                class="group-label plain"
                aria-label="group name"
                value={group.label}
                placeholder="group"
                size={Math.max(6, group.label.length + 1)}
                onPointerDown={(event) =>
                  document.activeElement === event.currentTarget && event.stopPropagation()
                }
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
                }}
                onChange={(event) => setGroupLabel(id, event.currentTarget.value)}
              />
            </header>
          </div>
        );
      })}
    </>
  );
}

/** A collapsed group looks like a node; its ports belong to nodes inside. */
export function GroupBox({group}: {group: GroupDoc}) {
  const box = boxes.value.get(group.id);
  if (!box) return null;
  const count = doc.value.nodes.filter((node) => hidden.value.get(node.id) === group.id).length;
  return (
    <div
      class={classes(
        'node group-box',
        selection.value.has(group.id) && 'selected',
        carried.value.has(group.id) && 'carried'
      )}
      data-group={group.id}
      style={{
        ...placed(box.frame),
        zIndex: stack.value[group.id] ?? 1,
      }}
      onPointerDownCapture={() => raise(group.id)}
      onPointerDown={(event) => pressItem(event, group.id, true)}
    >
      <header class="node-title">
        {inList.value && <Grip id={group.id} name={group.label || 'group'} />}
        <span class="module-icon module-icon-subgraph-subgraph" />
        <span class="node-name">{group.label || 'group'}</span>
      </header>
      <div class="node-content" style={placed(box.content)}>
        <button type="button" class="expand" onPointerDown={stop} onClick={() => toggleGroup(group.id)}>
          open {count} {count === 1 ? 'node' : 'nodes'}
        </button>
      </div>
      <PortRows box={box} />
    </div>
  );
}
