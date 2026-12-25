import {tidy} from './layout/tidy.ts';
import {
  copyText,
  groupSelected,
  nudge,
  pasteText,
  removeSelected,
  selectAll,
  ungroupSelected,
} from './state/commands.ts';
import {redo, undo} from './state/document.ts';
import {popover, quickAdd, select} from './state/view.ts';
import {saveApp} from './storage/apps.ts';
import {fit} from './view/camera.ts';

/** Typing, or text selected in a panel, keeps its own keys. */
const isEditing = (event: Event) =>
  Boolean(
    (event.target as Element).closest?.(
      'input:not([type=checkbox], [type=radio], [type=range], [type=color]), textarea, select, [contenteditable]'
    )
  );

window.addEventListener('keydown', (event) => {
  // An app's own keys come first: a button may be on "l"
  if (event.defaultPrevented) return;
  const command = event.ctrlKey || event.metaKey;
  if (command && event.key.toLowerCase() === 's') {
    event.preventDefault();
    saveApp();
    return;
  }
  if (isEditing(event)) return;
  const key = event.key.toLowerCase();
  const run = (action: () => void) => {
    event.preventDefault();
    action();
  };
  if (command) {
    if (key === 'z') run(event.shiftKey ? redo : undo);
    else if (key === 'y') run(redo);
    else if (key === 'a') run(selectAll);
    else if (key === 'g') run(event.shiftKey ? ungroupSelected : groupSelected);
    else if (key === 'd') run(() => pasteText(copyText()));
    return;
  }
  if (event.altKey) return;
  const step = event.shiftKey ? 10 : 1;
  switch (event.key) {
    case 'Delete':
    case 'Backspace':
      return run(removeSelected);
    case 'Escape':
      popover.value = null;
      quickAdd.value = null;
      return select([]);
    case 'ArrowLeft':
      return run(() => nudge(-step, 0));
    case 'ArrowRight':
      return run(() => nudge(step, 0));
    case 'ArrowUp':
      return run(() => nudge(0, -step));
    case 'ArrowDown':
      return run(() => nudge(0, step));
    case 'l':
      return void tidy();
    case 'f':
      return fit();
  }
});

window.addEventListener('copy', (event) => copy(event));
window.addEventListener('cut', (event) => copy(event) && removeSelected());
window.addEventListener('paste', (event) => {
  if (isEditing(event)) return;
  if (pasteText(event.clipboardData?.getData('text/plain') ?? '')) event.preventDefault();
});

function copy(event: ClipboardEvent): boolean {
  if (isEditing(event) || String(getSelection())) return false;
  const text = copyText();
  if (!text) return false;
  event.clipboardData!.setData('text/plain', text);
  event.preventDefault();
  return true;
}
