import {useEffect, useLayoutEffect, useRef} from 'preact/hooks';
import type {NodeDoc} from '../model/doc.ts';
import {elementOf, loadElement, register, type LiveNode} from '../runtime/elements.ts';
import {clearProblem, isOwn, loadOwn, problems, report, revisionOf} from '../runtime/own.ts';
import {setValue} from '../state/commands.ts';
import {doc} from '../state/document.ts';
import {nodeById} from '../state/scene.ts';
import {openCode} from '../state/view.ts';

/** The real element. Attributes follow the document; its inside is its own. */
export function LiveElement({node, lid}: {node: NodeDoc; lid: boolean}) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef<{element: LiveNode; unregister: () => void} | null>(null);
  /** Names of the attributes the document gave the element. */
  const applied = useRef<string[]>([]);
  const latest = useRef(node);
  latest.current = node;
  const {id, tag} = node;
  const own = isOwn(tag);
  const revision = own ? revisionOf(tag) : '';

  useLayoutEffect(() => {
    let stopped = false;
    const start = (runtimeTag: string) => {
      if (stopped) return;
      const {attrs} = latest.current;
      const element = document.createElement(runtimeTag);
      element.id = id;
      for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
      applied.current = Object.keys(attrs);
      const before = current.current;
      const unregister = register(id, element, {
        persist: (attribute, text) => setValue(id, attribute, text),
        error: (error) => own && report(tag, error),
      });
      current.current = {element, unregister};
      // Never both at once: wires find a node by its id
      before?.element.remove();
      host.current!.append(element);
      before?.unregister();
    };
    if (own) {
      loadOwn(doc.peek().sources, tag).then(
        (loaded) => {
          clearProblem(tag);
          start(loaded.tag);
        },
        // The version before keeps running
        (error) => report(tag, error)
      );
    } else {
      start(tag);
      loadElement(tag, latest.current.attrs['data-module']);
    }
    return () => {
      stopped = true;
    };
  }, [id, tag, revision]);

  useEffect(
    () => () => {
      current.current?.element.remove();
      current.current?.unregister();
    },
    []
  );

  useEffect(() => {
    const target = current.current?.element;
    if (!target) return;
    // As they are by now: someone typing in the node may be ahead of what was rendered
    const attrs = nodeById.peek().get(id)?.attrs ?? node.attrs;
    for (const [name, value] of Object.entries(attrs)) {
      if (target.getAttribute(name) !== value) target.setAttribute(name, value);
    }
    // Only what was set here before: an element may have set others itself
    for (const name of applied.current) if (!(name in attrs)) target.removeAttribute(name);
    applied.current = Object.keys(attrs);
  }, [node.attrs]);

  // The app's CSS may use what the saved page has in its markup
  const live = elementOf(id);
  useLayoutEffect(() => {
    if (!lid || !live) return;
    live.setAttribute('data-at', `${node.x},${node.y}`);
    live.setAttribute('data-size', `${node.w},${node.h}`);
    return () => {
      live.removeAttribute('data-at');
      live.removeAttribute('data-size');
    };
  }, [lid, live, node.x, node.y, node.w, node.h]);

  const problem = own && problems.value[tag];
  return (
    <>
      <div class="node-host" ref={host} />
      {problem && (
        <button
          type="button"
          class="node-problem plain"
          title={problem.message}
          onClick={() => openCode(tag, id)}
        >
          {problem.message}
        </button>
      )}
    </>
  );
}
