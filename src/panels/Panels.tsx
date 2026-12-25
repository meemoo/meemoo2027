import type {ComponentChildren} from 'preact';
import {isWidget} from '../host.ts';
import {tidy} from '../layout/tidy.ts';
import {message, panel, type PanelName} from '../state/view.ts';
import {AppPanel} from './AppPanel.tsx';
import {ImagesPanel} from './ImagesPanel.tsx';
import {LibraryPanel} from './LibraryPanel.tsx';
import {SharedAppPanel} from './SharedAppPanel.tsx';
import {SourcePanel} from './SourcePanel.tsx';
import {ViewPanel} from './ViewPanel.tsx';

const tabs: [PanelName, string, () => ComponentChildren][] = [
  ['app', 'icon-folder-open', () => (isWidget ? <SharedAppPanel /> : <AppPanel />)],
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
          </button>
        ))}
        <button type="button" class="icon-split" title="arrange the nodes (L)" onClick={() => tidy()}>
          tidy
        </button>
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

export const Message = () =>
  message.value ? (
    <div class="message" role="status">
      {message.value}
    </div>
  ) : (
    <div role="status" />
  );
