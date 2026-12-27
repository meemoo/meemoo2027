// Groups are boxes. Open, an area around their nodes; closed, like a node, with
// its lid for content.
import type {GroupDoc} from '../model/doc.ts';
import {updateGroup} from '../model/edits.ts';
import {freeTag} from '../model/kinds.ts';
import {nameBox, setGroupLabel, toggleGroup} from '../state/commands.ts';
import {doc} from '../state/document.ts';
import {groupById} from '../state/scene.ts';
import {inList, raise, selection, stack, via} from '../state/view.ts';
import {classes, stop} from '../util.ts';
import {Grip} from './Grip.tsx';
import {OnLid} from './Lid.tsx';
import {PortRows} from './Ports.tsx';
import {goInto} from './camera.ts';
import {boxes, groupFrames, lidSize} from './geometry.ts';
import {ResizeHandle} from './Resize.tsx';
import {Hole, Screw} from './Screw.tsx';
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
              <MakeKind id={id} label={group.label} />
              <GoIn id={id} label={group.label} />
              <OnLid id={id} lid={group.lid} />
            </header>
            <Hole label={`put the lid on ${group.label || 'group'}`} onClick={() => toggleGroup(id)} />
          </div>
        );
      })}
    </>
  );
}

/** Makes an element of this box, to be used again. */
const MakeKind = ({id, label}: {id: string; label: string}) => (
  <button
    type="button"
    class="go-in plain"
    title={`make an element of this box: <${freeTag(doc.value, label || 'box')}>`}
    aria-label={`make an element of ${label || 'group'}`}
    onPointerDown={stop}
    onClick={() => nameBox(id)}
  >
    <svg viewBox="0 0 18 14" aria-hidden="true">
      <path d="M5 2L1 7L5 12M13 2L17 7L13 12M10.5 1L7.5 13" />
    </svg>
  </button>
);

/** The window becomes this box. */
const GoIn = ({id, label}: {id: string; label: string}) => (
  <button
    type="button"
    class="go-in plain"
    title="go into this box (double-click)"
    aria-label={`go into ${label || 'group'}`}
    onPointerDown={stop}
    onClick={() => goInto({group: id, via: via.peek()})}
  >
    <svg viewBox="0 0 14 14" aria-hidden="true">
      <path d="M1 5V1H5M9 1H13V5M13 9V13H9M5 13H1V9" />
    </svg>
  </button>
);

/**
 * A closed group. Its ports belong to nodes inside. What is on its lid are those
 * nodes themselves; Nodes.tsx lays them over the plate that is drawn here.
 */
export function GroupBox({group}: {group: GroupDoc}) {
  const box = boxes.value.get(group.id);
  if (!box) return null;
  const {id} = group;
  const label = group.label || 'group';
  return (
    <div
      class={classes(
        'node group-box',
        selection.value.has(id) && 'selected',
        carried.value.has(id) && 'carried'
      )}
      data-group={id}
      style={{
        ...placed(box.frame),
        zIndex: stack.value[id] ?? 1,
      }}
      onPointerDownCapture={() => raise(id)}
      onPointerDown={(event) => pressItem(event, id, true)}
    >
      <header class="node-title" onDblClick={() => goInto({group: id, via: via.peek()})}>
        {inList.value && <Grip id={id} name={label} />}
        <span class="module-icon module-icon-subgraph-subgraph" />
        <span class="node-name">{label}</span>
        <MakeKind id={id} label={group.label} />
        <GoIn id={id} label={group.label} />
        <OnLid id={id} lid={group.lid} />
      </header>
      {/* From the lid down to the screw: Nodes.tsx lays the lid on it */}
      <div class="plate" style={placed({...box.content, h: box.content.h + box.foot.h - 4})} />
      <div class="foot" style={placed(box.foot)}>
        <Screw label={`take the lid off ${label}`} inside="wiring" onClick={() => toggleGroup(id)} />
      </div>
      <PortRows box={box} />
      <ResizeHandle
        box={box}
        name={label}
        resize={(before, size) => updateGroup(before, id, {...lidSize(before, group), ...size})}
      />
    </div>
  );
}
