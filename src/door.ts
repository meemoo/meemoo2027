// Lets an app that runs already use the camera. A frame's rights are fixed when it
// loads, so the camera is in a second one, the room, and this page shows the app the
// way in. It is on the origin of both, and finds them by names that only the shell knows.
//
// It is gone right after: it is not in a sandbox, for in one it could not find them,
// and so an app may never get hold of it. The room is this page too, in a sandbox.
import {roomKey, type Meeting} from './bridge.ts';
import {shellOriginOf} from './origins.ts';

/** A frame beside this one, by its name. */
function beside(name: string): Window | null {
  const found = window.open('', name);
  if (!found || found.parent === window.parent) return found;
  // An app that gave itself another name: this is a new window
  found.opener = null;
  found.close();
  return null;
}

window.addEventListener('message', ({source, origin, data, ports}: MessageEvent<Meeting>) => {
  if (source !== window.parent || origin !== shellOriginOf(location.origin)) return;
  const [app, room] = [beside(data.app), beside(data.room)];
  if (app && room) Object.assign(app, {[roomKey]: room});
  ports[0].postMessage(Boolean(app && room));
});
