import {tidyView} from './layout/tidy.ts';
import {
  copyText,
  groupSelected,
  nudge,
  pasteText,
  removeSelected,
  selectAll,
  shift,
  ungroupSelected,
} from './state/commands.ts';
import {redo, undo} from './state/document.ts';
import {
  closeFloating,
  inList,
  lidOn,
  path,
  popover,
  within,
  quickAdd,
  select,
  selection,
  setLid,
} from './state/view.ts';
import {saveApp} from './storage/apps.ts';
import {fit, goInto, reveal, showAs} from './view/camera.ts';

/** Typing, or text selected in a panel, keeps its own keys. */
const isEditing = (event: Event) =>
  Boolean(
    (event.target as Element).closest?.(
      'input:not([type=checkbox], [type=radio], [type=range], [type=color]), textarea, select, [contenteditable]'
    )
  );

/** To the box around this one. */
const goOut = () => {
  if (within.peek()) goInto(path.peek().at(-2) ?? {group: null, via: []});
};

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
    else if (lidOn.peek()) return;
    else if (key === 'a') run(selectAll);
    else if (key === 'g') run(event.shiftKey ? ungroupSelected : groupSelected);
    else if (key === 'd') run(() => paste(copyText()));
    return;
  }
  if (event.altKey) return;
  if (key === 'b') return setLid(!lidOn.peek());
  // The other keys are for the wiring
  if (lidOn.peek()) return key === 'escape' ? goOut() : undefined;
  if (inList.peek() && event.key.startsWith('Arrow')) {
    // Without a selection they scroll
    const by = {ArrowUp: -1, ArrowDown: 1}[event.key] as 1 | -1 | undefined;
    if (by && shift(by)) {
      event.preventDefault();
      reveal([...selection.peek()].at(by < 0 ? 0 : -1)!);
    }
    return;
  }
  // What it types differs by keyboard
  if (event.shiftKey && event.code === 'Digit1') return run(fit);
  const step = event.shiftKey ? 10 : 1;
  switch (event.key) {
    case 'Delete':
    case 'Backspace':
      return run(removeSelected);
    case 'Escape':
      if (popover.peek() || quickAdd.peek() || selection.peek().size) {
        closeFloating();
        return select([]);
      }
      return goOut();
    case 'ArrowLeft':
      return run(() => nudge(-step, 0));
    case 'ArrowRight':
      return run(() => nudge(step, 0));
    case 'ArrowUp':
      return run(() => nudge(0, -step));
    case 'ArrowDown':
      return run(() => nudge(0, step));
    case 'l':
      return void tidyView();
    case 'v':
      return showAs(inList.peek() ? 'canvas' : 'list');
    case 'f':
      return fit();
  }
});

window.addEventListener('copy', (event) => copy(event));
window.addEventListener('cut', (event) => copy(event) && removeSelected());
window.addEventListener('paste', (event) => {
  if (lidOn.peek() || isEditing(event)) return;
  if (paste(event.clipboardData?.getData('text/plain') ?? '')) event.preventDefault();
});

/** In the list, what was pasted is at the end: go there. */
function paste(text: string): boolean {
  const pasted = pasteText(text);
  const [first] = selection.peek();
  if (pasted && inList.peek()) reveal(first);
  return pasted;
}

function copy(event: ClipboardEvent): boolean {
  if (isEditing(event) || String(getSelection())) return false;
  const text = copyText();
  if (!text) return false;
  event.clipboardData!.setData('text/plain', text);
  event.preventDefault();
  return true;
}
