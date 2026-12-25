import {setTheme, theme, themes} from '../../themes/index.ts';
import {autoLayout, tidy} from '../layout/tidy.ts';
import {groupSelected, ungroupSelected} from '../state/commands.ts';
import {canRedo, canUndo, groupById, nodeById, redo, undo} from '../state/document.ts';
import {viewport, selection} from '../state/view.ts';
import {fit, zoomBy} from '../view/camera.ts';

export function ViewPanel() {
  const chosen = [...selection.value];
  const hasNodes = chosen.some((id) => nodeById.value.has(id) || groupById.value.has(id));
  const hasGroup = chosen.some((id) => groupById.value.has(id));
  return (
    <div class="listing">
      <h2>Theme</h2>
      <div class="themes" role="radiogroup" aria-label="theme">
        {themes.map(({id, name, about}) => (
          <label key={id} class={`theme-choice theme-${id}`}>
            <input
              type="radio"
              name="theme"
              value={id}
              checked={theme.value.id === id}
              onChange={() => setTheme(id)}
            />
            <span>
              <b>{name}</b>
              <small>{about}</small>
            </span>
          </label>
        ))}
      </div>
      <h2>Layout</h2>
      <div class="buttons">
        <button type="button" class="icon-split" onClick={() => tidy()}>
          tidy once
        </button>
        <label>
          <input
            type="checkbox"
            checked={autoLayout.value}
            onChange={(event) => (autoLayout.value = event.currentTarget.checked)}
          />
          keep tidy
        </label>
      </div>
      <h2>Zoom</h2>
      <div class="buttons">
        <button type="button" aria-label="zoom out" onClick={() => zoomBy(1 / 1.25)}>
          −
        </button>
        <button type="button" onClick={() => zoomBy(1 / viewport.peek().zoom)}>
          {Math.round(viewport.value.zoom * 100)}%
        </button>
        <button type="button" aria-label="zoom in" onClick={() => zoomBy(1.25)}>
          +
        </button>
        <button type="button" onClick={() => fit()}>
          show all
        </button>
      </div>
      <h2>Edit</h2>
      <div class="buttons">
        <button type="button" disabled={!canUndo.value} onClick={undo}>
          undo
        </button>
        <button type="button" disabled={!canRedo.value} onClick={redo}>
          redo
        </button>
        <button type="button" disabled={!hasNodes} onClick={groupSelected}>
          group
        </button>
        <button type="button" disabled={!hasGroup} onClick={ungroupSelected}>
          ungroup
        </button>
      </div>
      <details class="shortcuts">
        <summary>Keys and gestures</summary>
        <dl>
          <dt>double-click the canvas</dt>
          <dd>add a node</dd>
          <dt>drag a port</dt>
          <dd>new wire; drop it anywhere</dd>
          <dt>click a loose end</dt>
          <dd>add a node that fits</dd>
          <dt>⌘/Ctrl Z, Shift Z</dt>
          <dd>undo, redo</dd>
          <dt>⌘/Ctrl C, X, V, A, D</dt>
          <dd>copy, cut, paste, all, duplicate</dd>
          <dt>⌘/Ctrl G, Shift G</dt>
          <dd>group, ungroup</dd>
          <dt>Delete</dt>
          <dd>remove nodes or wires</dd>
          <dt>arrows, with Shift</dt>
          <dd>move by 1 or 10</dd>
          <dt>L, F</dt>
          <dd>tidy, show all</dd>
          <dt>wheel, ⌘/Ctrl wheel</dt>
          <dd>move, zoom</dd>
          <dt>Space drag</dt>
          <dd>move the canvas</dd>
        </dl>
      </details>
    </div>
  );
}
