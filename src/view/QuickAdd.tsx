import {useEffect, useMemo, useRef, useState} from 'preact/hooks';
import {isPlugged, type Side} from '../model/doc.ts';
import {loadElement, type Port} from '../runtime/elements.ts';
import {iconOf, items, search} from '../runtime/library.ts';
import {builtInTags} from '../runtime/modules.ts';
import {doc} from '../state/document.ts';
import {inList, quickAdd} from '../state/view.ts';
import {stop} from '../util.ts';
import {addAt, addressToNode, attrsOf, type Attrs} from './addNode.ts';
import {listRoom} from './list.ts';
import {bestFit, typeAt} from './wiring.ts';

/** Search at a spot on the canvas. From a loose wire it offers what fits. */
export function QuickAdd() {
  const open = quickAdd.value;
  return open ? <Search key={`${open.x} ${open.y} ${open.wire}`} {...open} /> : null;
}

/** The end of this wire that hangs loose: the side it looks for, and the type at its other end. */
function looseEndOf(id: string | undefined) {
  const wire = doc.peek().wires.find((item) => item.id === id);
  if (!wire) return null;
  const side: Side = isPlugged(wire.to) ? 'out' : 'in';
  return {wire, side, type: side === 'in' ? typeAt(wire.from, 'out') : typeAt(wire.to, 'in')};
}

/** The port of a built-in node for a wire like this. Its module must have been loaded. */
function fitOf(tag: string, {side, type}: {side: Side; type: string}) {
  const node = customElements.get(tag) as
    Partial<Record<'inputs' | 'outputs', Record<string, Port>>> | undefined;
  const ports = Object.entries((side === 'in' ? node?.inputs : node?.outputs) ?? {});
  return bestFit(
    ports.map(([name, port]) => ({name, type: port.type})),
    side,
    type
  );
}

function Search({x, y, wire: id}: {x: number; y: number; wire?: string}) {
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const [ready, setReady] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const loose = useMemo(() => looseEndOf(id), [id]);

  useEffect(() => {
    input.current?.focus({preventScroll: true});
    // Ports are only known once a node's module is there
    if (loose) Promise.all(builtInTags.map((tag) => loadElement(tag))).then(() => setReady(true));
  }, []);

  const offered = useMemo(() => {
    if (!loose || !ready) return items;
    return items
      .filter((item) => !item.src)
      .map((item) => ({item, score: fitOf(item.tag, loose)?.score ?? -1}))
      .filter(({score}) => score >= 0)
      .sort((a, b) => b.score - a.score)
      .map(({item}) => item);
  }, [ready]);
  const results = search(query, offered).slice(0, 8);

  const add = async (tag: string, attrs: Attrs) => {
    quickAdd.value = null;
    await loadElement(tag, attrs['data-module']);
    const port = loose && fitOf(tag, loose);
    // To the right of the search box's corner, so that a wire has room to arrive
    const plug = port ? {wire: loose.wire, side: loose.side, port: port.name} : undefined;
    addAt(tag, {x: x + 170, y}, attrs, plug);
  };
  const submit = () => {
    const item = results[at];
    if (item) return add(item.tag, attrsOf(item));
    const node = addressToNode(query);
    if (node) add(node.tag, node.attrs);
  };

  const left = inList.value ? Math.max(8, Math.min(x, listRoom.value - 300)) : x;
  return (
    <div class="quick-add" style={{left: `${left}px`, top: `${y}px`}} onPointerDown={stop}>
      <input
        ref={input}
        type="text"
        aria-label="add a node"
        placeholder={loose ? `plug ${loose.type} into…` : 'add a node, or paste a url'}
        value={query}
        onInput={(event) => {
          setQuery(event.currentTarget.value);
          setAt(0);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Escape') quickAdd.value = null;
          if (event.key === 'Enter') submit();
          const step = {ArrowDown: 1, ArrowUp: -1}[event.key];
          if (step) {
            event.preventDefault();
            setAt((at + step + results.length) % Math.max(1, results.length));
          }
        }}
      />
      <ul role="listbox">
        {results.map((item, i) => (
          <li
            key={item.tag + item.title}
            role="option"
            aria-selected={i === at}
            onPointerEnter={() => setAt(i)}
            onClick={() => add(item.tag, attrsOf(item))}
          >
            <span class={`module-icon module-icon-${iconOf(item.tag)}`} />
            <b>{item.title}</b> <small>{item.description}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
