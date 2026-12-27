import {useState} from 'preact/hooks';
import {can} from '../host.ts';
import {baseName, localId, type NodeDoc} from '../model/doc.ts';
import {fileOf} from '../model/sources.ts';
import {kindHere} from '../state/scene.ts';
import {classInfo, elementOf, type LiveNode, type NodeInfo} from '../runtime/elements.ts';
import {iconOf, infoOf} from '../runtime/library.ts';
import {hasFile} from '../runtime/modules.ts';
import {isOwn} from '../runtime/own.ts';
import {removeItems, rename} from '../state/commands.ts';
import {inList, openCode, say} from '../state/view.ts';
import {stop} from '../util.ts';
import {Grip} from './Grip.tsx';
import {OnLid} from './Lid.tsx';
import {hasContent} from './geometry.ts';

/** About this node: what its page says, what its class says if it isn't ours, or what the library says. */
const describe = (tag: string, element: LiveNode | undefined): NodeInfo => ({
  ...infoOf(tag),
  ...(!tag.startsWith('mm-') && !kindHere(tag) && classInfo(element)),
  ...element?.instanceInfo,
});

/** What a node is called: its own name if it was given one, else its kind. */
const titleOf = ({id, tag}: NodeDoc, info: NodeInfo) =>
  new RegExp(`^${baseName(tag)}(-\\d+)?$`).test(localId(id)) ? info.title : localId(id);

export function TitleBar({node}: {node: NodeDoc}) {
  const [editing, setEditing] = useState(false);
  const element = elementOf(node.id);
  const info = describe(node.tag, element);
  return (
    <header class="node-title" title={`${localId(node.id)}: ${info.description}`}>
      {inList.value && <Grip id={node.id} name={localId(node.id)} />}
      <span class={`module-icon module-icon-${iconOf(node.tag)}`} />
      {editing ? (
        <NameField id={node.id} done={() => setEditing(false)} />
      ) : (
        <span
          class="node-name"
          title={`${localId(node.id)}: ${info.description}\ndouble-click to rename`}
          onDblClick={(event) => {
            event.stopPropagation();
            setEditing(true);
          }}
        >
          {titleOf(node, info)}
        </span>
      )}
      {hasContent(node) && <OnLid id={node.id} lid={node.lid} />}
      <Controls node={node} element={element} />
    </header>
  );
}

function NameField({id, done}: {id: string; done: () => void}) {
  return (
    <input
      class="node-rename"
      aria-label="node name"
      ref={(input) => input?.select()}
      defaultValue={localId(id)}
      onPointerDown={stop}
      onBlur={(event) => {
        done();
        const problem = rename(id, event.currentTarget.value);
        if (problem) say(problem);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') event.currentTarget.value = localId(id);
        if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
      }}
    />
  );
}

/** Behind the ‹ button: what this node can do besides its ports. */
function Controls({node, element}: {node: NodeDoc; element: LiveNode | undefined}) {
  const [open, setOpen] = useState(false);
  const {id, tag} = node;
  const actions: [icon: string, label: string, run: () => void][] = [];
  if (can.download && element?.saveImage)
    actions.push(['install', 'save image', () => element.saveImage?.()]);
  if (can.popUp && element?.popout) actions.push(['popup', 'pop out', () => element.popout?.()]);
  if (element?.reload) actions.push(['cw', 'reload the page', () => element.reload?.()]);
  if (isOwn(tag) || (hasFile(fileOf(tag)) && !kindHere(tag)))
    actions.push(['cog', `code of ${localId(id)}`, () => openCode(tag, id)]);
  actions.push(['trash', `remove ${localId(id)}`, () => removeItems([id])]);
  return (
    <span class="node-controls" onPointerDown={stop}>
      {open &&
        actions.map(([icon, label, run]) => (
          <button
            key={icon}
            type="button"
            class={`icon-${icon}`}
            title={label}
            aria-label={label}
            onClick={run}
          />
        ))}
      <button
        type="button"
        class={open ? 'icon-right-open' : 'icon-left-open'}
        title={open ? 'hide controls' : 'show controls'}
        aria-label={`controls of ${localId(id)}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      />
    </span>
  );
}
