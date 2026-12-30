import type {ComponentChildren} from 'preact';
import {can} from '../host.ts';
import {tidyView} from '../layout/tidy.ts';
import {hasDrafts} from '../state/drafts.ts';
import {inList, lidOn, message, oldAddress, panel, type PanelName} from '../state/view.ts';
import {showAs} from '../view/camera.ts';
import {AppPanel} from './AppPanel.tsx';
import {ImagesPanel} from './ImagesPanel.tsx';
import {LibraryPanel} from './LibraryPanel.tsx';
import {SharedAppPanel} from './SharedAppPanel.tsx';
import {SourcePanel} from './SourcePanel.tsx';
import {ViewPanel} from './ViewPanel.tsx';

const tabs: [PanelName, string, () => ComponentChildren][] = [
  ['app', 'icon-folder-open', () => (can.save ? <AppPanel /> : <SharedAppPanel />)],
  ['source', 'icon-cog', () => <SourcePanel />],
  ['library', 'icon-plus', () => <LibraryPanel />],
  ['images', 'icon-picture', () => <ImagesPanel />],
  ['view', 'icon-window', () => <ViewPanel />],
];

export function Panels() {
  const open = panel.value;
  return (
    <aside class={`panel ${open ? 'open' : ''}`}>
      <nav class="panel-tabs">
        {tabs.map(([name, icon]) => (
          <button
            key={name}
            type="button"
            class={`${icon} ${open === name ? 'active' : ''}`}
            aria-expanded={open === name}
            onClick={() => (panel.value = open === name ? null : name)}
            // Dragging a picture over the tab opens the shelf to drop it on
            {...(name === 'images' && {'data-drop': 'images'})}
          >
            {name}
            {name === 'source' && hasDrafts.value && (
              <span class="waits" role="img" aria-label="typed, not applied" title="typed, not applied">
                •
              </span>
            )}
          </button>
        ))}
        {!lidOn.value && (
          <>
            <button
              type="button"
              class={`mode-switch ${inList.value ? 'icon-canvas' : 'icon-list'}`}
              aria-label={inList.value ? 'show as canvas' : 'show as list'}
              title={
                inList.value ? 'place the nodes freely, on a canvas (V)' : 'show the nodes as a list (V)'
              }
              onClick={() => showAs(inList.peek() ? 'canvas' : 'list')}
            >
              <span>{inList.value ? 'canvas' : 'list'}</span>
            </button>
            <button
              type="button"
              class="icon-split tidy"
              title={inList.value ? 'order the list along its wires (L)' : 'arrange the nodes (L)'}
              onClick={() => tidyView()}
            >
              tidy
            </button>
          </>
        )}
        {open && (
          <button
            type="button"
            class="icon-cancel"
            title="close menu"
            aria-label="close menu"
            onClick={() => (panel.value = null)}
          />
        )}
      </nav>
      {open && (
        <section class={`menu menu-${open}`} aria-label={open}>
          {tabs.find(([name]) => name === open)![2]()}
        </section>
      )}
    </aside>
  );
}

/** The importer does its best, but only the old version runs an old app just as it was. */
export const OldNote = () =>
  oldAddress.value && (
    <aside class="message old-note" aria-label="an app of 2012">
      <span>
        This app is from the Meemoo of 2012.{' '}
        <a href={oldAddress.value} target="_blank" rel="noreferrer">
          Open it in the old version
        </a>
      </span>
      <button
        type="button"
        class="icon-cancel"
        title="close"
        aria-label="close"
        onClick={() => (oldAddress.value = null)}
      />
    </aside>
  );

export const Message = () =>
  message.value ? (
    <div class="message" role="status">
      {message.value}
    </div>
  ) : (
    <div role="status" />
  );
