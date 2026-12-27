import {useState} from 'preact/hooks';
import {ownTag, template} from '../model/sources.ts';
import type {LibraryItem} from '../runtime/library.data.ts';
import {iconOf, infoOf, library, search} from '../runtime/library.ts';
import {ownNodes} from '../runtime/own.ts';
import {addSource} from '../state/commands.ts';
import {doc} from '../state/document.ts';
import {openCode} from '../state/view.ts';
import {addAt, addInView, addressToNode, attrsOf} from '../view/addNode.ts';
import {isOverCanvas, toCanvas} from '../view/camera.ts';
import {press, type Drag} from '../view/gestures.ts';

export function LibraryPanel() {
  const [query, setQuery] = useState('');
  const results = query ? search(query) : [];
  const submit = () => {
    const made = addressToNode(query);
    if (made) addInView(made.tag, made.attrs);
    else if (results[0]) addInView(results[0].tag, attrsOf(results[0]));
    else return;
    setQuery('');
  };
  return (
    <>
      {/* No <form>: a sandbox may not submit one */}
      <div class="controls">
        <input
          type="text"
          aria-label="search or url"
          placeholder="search or url"
          title="a node's name, or the address of an image, a page, or an element's .js module"
          value={query}
          onInput={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => event.key === 'Enter' && submit()}
        />
        <button class="icon-ok" type="button" onClick={submit}>
          add
        </button>
      </div>
      <div class="listing">
        {query ? (
          <div class="library-items">
            {results.map((item) => (
              <Item key={item.title + item.tag + item.src} item={item} />
            ))}
          </div>
        ) : (
          <>
            <details name="library">
              <summary>your own</summary>
              <div class="library-items">
                {ownNodes.value.map((tag) => (
                  <Item
                    key={tag}
                    item={{tag, title: tag.replace(/^my-/, ''), description: 'written in this app'}}
                  />
                ))}
                {doc.value.groups.flatMap(({kind, label}) =>
                  kind ? (
                    <Item
                      key={kind}
                      item={{tag: kind, title: label || kind, description: infoOf(kind).description}}
                    />
                  ) : (
                    []
                  )
                )}
                <button type="button" class="library-item plain" title="write a node" onClick={newNode}>
                  <span class="module-icon module-icon-own icon-plus" />
                  new
                </button>
              </div>
            </details>
            {Object.entries(library).map(([name, items], i) => (
              <details key={name} open={i === 0} name="library">
                <summary>{name}</summary>
                <div class="library-items">
                  {items.map((item) => (
                    <Item key={item.title + item.tag} item={item} />
                  ))}
                </div>
              </details>
            ))}
          </>
        )}
      </div>
    </>
  );
}

/** Starts a node of one's own from a small example, and opens its code. */
function newNode() {
  const tag = ownTag(doc.peek().sources, 'my-node');
  const source = template(tag);
  addSource(tag, source);
  openCode(tag, addInView(tag));
}

function Item({item}: {item: LibraryItem}) {
  const {tag, title, description, src} = item;
  const icon = src ? 'page' : iconOf(tag);
  const carry = (): Drag => {
    const ghost = document.createElement('div');
    ghost.className = `library-ghost module-icon module-icon-${icon}`;
    document.body.append(ghost);
    return {
      move({clientX, clientY}) {
        ghost.style.transform = `translate(${clientX - 25}px, ${clientY - 25}px)`;
      },
      end(event) {
        ghost.remove();
        if (isOverCanvas(event)) addAt(tag, toCanvas(event), attrsOf(item));
      },
      cancel: () => ghost.remove(),
    };
  };
  return (
    <button
      type="button"
      class="library-item plain"
      title={description}
      onPointerDown={(event) => event.button === 0 && press(event, {drag: carry})}
      onClick={() => addInView(tag, attrsOf(item))}
    >
      <span class={`module-icon module-icon-${icon}`} />
      {title}
    </button>
  );
}
