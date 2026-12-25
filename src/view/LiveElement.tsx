import {useEffect, useLayoutEffect, useRef} from 'preact/hooks';
import type {NodeDoc} from '../model/doc.ts';
import {loadElement, register, type LiveNode} from '../runtime/elements.ts';
import {clearProblem, isOwn, loadOwn, problems, report, revisionOf} from '../runtime/own.ts';
import {isTrusted, trustNode} from '../runtime/trust.ts';
import {setValue} from '../state/commands.ts';
import {doc} from '../state/document.ts';
import {openCode} from '../state/view.ts';

/** The real element. Attributes follow the document; its inside is its own. */
export function LiveElement({node}: {node: NodeDoc}) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef<{element: LiveNode; unregister: () => void} | null>(null);
  /** Names of the attributes the document gave the element. */
  const applied = useRef<string[]>([]);
  const latest = useRef(node);
  latest.current = node;
  const {id, tag} = node;
  const own = isOwn(tag);
  const revision = own ? revisionOf(tag) : '';
  const waits = own && !isTrusted(doc.value.sources, tag);

  useLayoutEffect(() => {
    if (waits) return;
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
  }, [id, tag, revision, waits]);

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
    for (const [name, value] of Object.entries(node.attrs)) {
      if (target.getAttribute(name) !== value) target.setAttribute(name, value);
    }
    // Only what was set here before: an element may have set others itself
    for (const name of applied.current) if (!(name in node.attrs)) target.removeAttribute(name);
    applied.current = Object.keys(node.attrs);
  }, [node.attrs]);

  const problem = own && problems.value[tag];
  return (
    <>
      <div class="node-host" ref={host} />
      {waits && (
        <div class="node-notice">
          <p>The maker of this app wrote this node.</p>
          <button type="button" onClick={() => openCode(tag, id)}>
            read it
          </button>
          <button type="button" onClick={() => trustNode(doc.peek().sources, tag)}>
            run it
          </button>
        </div>
      )}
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
