// Keyboard shortcuts for nodes: "a", "shift+r", or a sequence "a b c".
// onKeys(combo, run) returns a function that stops listening.
const names = {
  space: ' ',
  esc: 'escape',
  return: 'enter',
  del: 'delete',
  ins: 'insert',
  left: 'arrowleft',
  right: 'arrowright',
  up: 'arrowup',
  down: 'arrowdown',
  option: 'alt',
  command: 'meta',
  plus: '+',
};
const modifiers = ['shift', 'ctrl', 'alt', 'meta'];

function parseStep(step) {
  const parts = step
    .toLowerCase()
    .split('+')
    .map((part) => names[part] ?? part);
  return {key: parts.find((part) => !modifiers.includes(part)), parts};
}

// The keys are meant for a form field, not for a shortcut
export const isTyping = (event) =>
  Boolean(event.target.closest?.('input, textarea, select, [contenteditable="true"]'));

export function onKeys(combo, run) {
  const steps = combo.trim().split(/\s+/).filter(Boolean).map(parseStep);
  if (!steps.length) return () => {};
  let at = 0;
  const listener = (event) => {
    if (event.repeat || isTyping(event)) return;
    const key = event.key.toLowerCase();
    if (modifiers.includes(key) || key === 'control') return;
    const matches = ({key: wanted, parts}) =>
      wanted === key &&
      ['ctrl', 'alt', 'meta'].every((m) => event[m + 'Key'] === parts.includes(m)) &&
      (!parts.includes('shift') || event.shiftKey);
    at = matches(steps[at]) ? at + 1 : matches(steps[0]) ? 1 : 0;
    if (at < steps.length) return;
    at = 0;
    event.preventDefault();
    run(event);
  };
  // Before the editor's own shortcuts, which leave a handled key alone
  window.addEventListener('keydown', listener, {capture: true});
  return () => window.removeEventListener('keydown', listener, {capture: true});
}
