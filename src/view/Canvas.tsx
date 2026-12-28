import {useEffect, useLayoutEffect, useRef} from 'preact/hooks';
import {insideOf} from '../model/kinds.ts';
import {tidy} from '../layout/tidy.ts';
import {doc, markSaved} from '../state/document.ts';
import {
  elsewhere,
  hidden,
  inList,
  lidOn,
  opened,
  openFile,
  panel,
  quickAdd,
  session,
  setLid,
  viewport,
  within,
} from '../state/view.ts';
import {classes, stop} from '../util.ts';
import {PatchBay} from './PatchBay.tsx';
import {GroupBox, GroupFrames} from './Groups.tsx';
import {LooseEnds} from './LooseEnds.tsx';
import {KindInside, KindNodes} from './KindInside.tsx';
import {LidScrew, LidStyles} from './Lid.tsx';
import {Nodes} from './Nodes.tsx';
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
  const graph = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const canvas = (canvasRef.current = ref.current!);
    const measure = () => (listRoom.value = canvas.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Fit an app the first time its wiring shows: when it opens, or when its lid comes off
  const lid = lidOn.value;
  const seen = useRef<object | null>(null);
  useEffect(() => {
    if (lid || seen.current === opened.value) return;
    seen.current = opened.value;
    fit(true);
  }, [lid, opened.value]);

  // And again once its nodes know their ports, unless someone started working meanwhile
  const {arrange} = opened.value;
  useEffect(() => {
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

  // The screw of an app, wherever it has it
  useEffect(() => {
    const canvas = ref.current!;
    const takeOff = (event: Event) => {
      event.preventDefault();
      setLid(false);
    };
    canvas.addEventListener('mm-viewsource', takeOff);
    return () => canvas.removeEventListener('mm-viewsource', takeOff);
  }, []);

  useWheel(ref);

  const {x, y, zoom} = viewport.value;
  const {groups} = doc.value;
  const {wires} = insideOf(doc.value);
  const area = marquee.value;
  return (
    <div
      ref={ref}
      class={classes(
        'canvas',
        lid ? 'lid' : inList.value && 'list',
        within.value && 'inside',
        held.value && 'reordering',
        gesture.value && 'gesturing',
        wireDrag.value && 'wiring'
      )}
      style={lid ? undefined : {backgroundPosition: `${x}px ${y}px`}}
      onPointerDownCapture={(event) => {
        if (lid) return;
        trackTouch(event);
        startImageDrag(event);
      }}
      onPointerMoveCapture={trackTouch}
      onPointerUpCapture={trackTouch}
      onPointerCancelCapture={trackTouch}
      onPointerDown={(event) => lid || pressCanvas(event)}
      onDblClick={(event) => {
        if (lid || inList.peek()) return;
        if ((event.target as Element).closest('.node, .loose, .popover, .quick-add, .group-title')) return;
        quickAdd.value = toCanvas(event);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={dropFiles}
    >
      <div
        class="world"
        style={
          lid
            ? undefined
            : inList.value
              ? {height: `${list.value.height}px`}
              : {transform: `translate(${x}px, ${y}px) scale(${zoom})`}
        }
      >
        {!lid && <GroupFrames />}
        {!lid && <Wires />}
        {!lid && <PatchBay />}
        {/* Before the nodes: the lid of a closed box is among those, and lies on it */}
        {!lid &&
          groups
            .filter(({id, collapsed}) => collapsed && !hidden.value.has(id) && !elsewhere.value.has(id))
            .map((group) => <GroupBox key={group.id} group={group} />)}
        <KindNodes />
        {/* A new session means new elements, even where ids are the same */}
        <mm-graph
          key={session.value}
          ref={graph}
          class="nodes"
          layout={lid ? 'lid' : undefined}
          data-url={doc.value.info.url || undefined}
        >
          <Nodes root={graph} />
          {/* The nodes are put in beside these, not by Preact */}
          <div hidden>
            <LiveWires wires={wires} />
          </div>
        </mm-graph>
        <KindInside />
        <LidStyles />
        {lid && <LidScrew />}
        {!lid && (
          <>
            {inList.value && <AddHere />}
            <LooseEnds />
            <Pointers />
            <WirePreview />
            <PortPopover />
            <QuickAdd />
            {area && <div class="marquee" style={placed(area)} />}
          </>
        )}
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
