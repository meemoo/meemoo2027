// The editor for a page of someone else's that has it in a frame and talks to it by
// messages: docs/embedding.md. That page brings the app, so the code in here is
// anyone's, and may only run where there is nothing to take.
import {around, listen} from './around.ts';
import {runsApps} from './origins.ts';

// Not `location.origin`: that names the address also in a sandbox, where a page has no origin
if (!runsApps(window.origin)) {
  // The login and saved apps may be on this origin
  document.body.textContent = 'Apps do not run at this address.';
} else if (window.parent === window) {
  document.body.textContent = 'This page belongs in a frame of another one.';
} else {
  const {note, media, can} = await listen();
  const {embed} = await import('./embed.ts');
  const editor = await embed({
    state: around.state,
    presence: around.presence,
    media: {allowed: media ?? [], request: around.askMedia},
    ...(note && {note: {...note, send: around.send}}),
    can: {popUp: false, download: true, showPages: false, ...can},
  });
  // For the code that page sends
  Object.assign(globalThis, {meemoo: editor});
  around.runs();
}
