import {useEffect, useLayoutEffect, useRef} from 'preact/hooks';
import {tidy} from '../layout/tidy.ts';
import {doc, hidden, markSaved} from '../state/document.ts';
import {inList, opened, openFile, panel, quickAdd, session, viewport} from '../state/view.ts';
import {classes, stop} from '../util.ts';
import {GroupBox, GroupFrames} from './Groups.tsx';
import {LooseEnds} from './LooseEnds.tsx';
import {NodeBox} from './NodeBox.tsx';
import {Pointers} from './People.tsx';
import {PortPopover} from './Popover.tsx';
import {QuickAdd} from './QuickAdd.tsx';
import {LiveWires, WirePreview, Wires} from './Wires.tsx';
import {canvasRef, fit, reveal, toCanvas} from './camera.ts';
import {startImageDrag} from './dragImage.ts';
import {dropFiles} from './dropFiles.ts';
import {list} from './geometry.ts';
import {gesture} from './gestures.ts';
import {between, held, listRoom} from './list.ts';
import {placed} from './moving.ts';
import {marquee, pressCanvas, trackTouch, useWheel} from './navigation.ts';
import {wireDrag} from './wiring.ts';

export function Canvas() {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const canvas = (canvasRef.current = ref.current!);
    const measure = () => (listRoom.value = canvas.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Fit a newly opened app; and again once its nodes know their ports, unless
  // someone started working meanwhile
  const {arrange} = opened.value;
  useEffect(() => {
    fit(true);
    const canvas = ref.current!;
    const before = doc.peek();
    const timer = setTimeout(async () => {
      if (doc.peek() !== before) return;
      if (arrange) {
        await tidy(false);
        markSaved();
      }
      // The list is at its top already, or someone has scrolled it
      if (!inList.peek()) fit(true);
    }, 350);
    const leave = () => clearTimeout(timer);
    canvas.addEventListener('pointerdown', leave, {once: true, capture: true});
    canvas.addEventListener('wheel', leave, {once: true, capture: true});
    return leave;
  }, [opened.value]);

  // Code opens beside its node, not over it
  const beside = panel.value === 'source' ? openFile.value.node : undefined;
  useEffect(() => {
    if (!beside) return;
    // Once the panel has taken its room
    const frame = requestAnimationFrame(() => reveal(beside));
    return () => cancelAnimationFrame(frame);
  }, [beside]);

  useWheel(ref);

  const {x, y, zoom} = viewport.value;
  const {nodes, groups, wires} = doc.value;
  const area = marquee.value;
  return (
    <div
      ref={ref}
      class={classes(
        'canvas',
        inList.value && 'list',
        held.value && 'reordering',
        gesture.value && 'gesturing',
        wireDrag.value && 'wiring'
      )}
      style={{backgroundPosition: `${x}px ${y}px`}}
      onPointerDownCapture={(event) => {
        trackTouch(event);
        startImageDrag(event);
      }}
      onPointerMoveCapture={trackTouch}
      onPointerUpCapture={trackTouch}
      onPointerCancelCapture={trackTouch}
      onPointerDown={pressCanvas}
      onDblClick={(event) => {
        if (inList.peek()) return;
        if ((event.target as Element).closest('.node, .loose, .popover, .quick-add, .group-title')) return;
        quickAdd.value = toCanvas(event);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={dropFiles}
    >
      <div
        class="world"
        style={
          inList.value
            ? {height: `${list.value.height}px`}
            : {transform: `translate(${x}px, ${y}px) scale(${zoom})`}
        }
      >
        <GroupFrames />
        <Wires />
        {/* A new session means new elements, even where ids are the same */}
        <mm-graph key={session.value} class="nodes" data-url={doc.value.info.url || undefined}>
          {nodes.map((node) => (
            <NodeBox key={node.id} node={node} />
          ))}
          <LiveWires wires={wires} />
        </mm-graph>
        {groups
          .filter((group) => group.collapsed && !hidden.value.has(group.id))
          .map((group) => (
            <GroupBox key={group.id} group={group} />
          ))}
        {inList.value && <AddHere />}
        <LooseEnds />
        <Pointers />
        <WirePreview />
        <PortPopover />
        <QuickAdd />
        {area && <div class="marquee" style={placed(area)} />}
      </div>
    </div>
  );
}

/** At the end of the list, where the canvas would take a double click. */
function AddHere() {
  const {left, width, bottom} = list.value;
  const y = doc.value.nodes.length ? bottom + between : bottom;
  return (
    <button
      type="button"
      class="add-here icon-plus"
      style={{left: `${left}px`, top: `${y}px`, width: `${width}px`}}
      onPointerDown={stop}
      onClick={() => (quickAdd.value = {x: left, y})}
    >
      add a node
    </button>
  );
}
