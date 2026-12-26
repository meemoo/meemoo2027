// The way out of the frame: everything the editor can't do itself.
import {ready, type Ask, type Asks, type Media, type Start, type Tell} from './bridge.ts';
import {shellOriginOf} from './origins.ts';

/** Where the shell is; the same place as here when this frame has no origin of its own. */
const {origin, pathname} = new URL(location.href);
const shellOrigin = shellOriginOf(origin) ?? origin;
/** The address of the app, without what is open in it. */
export const shellAddress = shellOrigin + pathname.replace(/[^/]*$/, '');

let port: MessagePort;
let count = 0;
const waiting = new Map<number, (value: any) => void>();
type Heard = Exclude<Tell, {start: Start} | {answer: number}>;
let hear: (message: Heard) => void;
const early: Heard[] = [];

/** Reports to the shell, if that is where this page is, and waits for an app. */
export const connect = () =>
  new Promise<Start>((resolve) => {
    window.addEventListener('message', function first({source, origin, data, ports}: MessageEvent<Tell>) {
      if (source !== window.parent || origin !== shellOrigin || !data || !('start' in data)) return;
      window.removeEventListener('message', first);
      port = ports[0];
      port.onmessage = ({data: message}: MessageEvent<Tell>) => {
        if ('answer' in message) {
          waiting.get(message.answer)?.(message.value);
          waiting.delete(message.answer);
        } else if (!('start' in message)) (hear ?? ((item) => early.push(item)))(message);
      };
      resolve(data.start);
    });
    // Goes nowhere if some other site has put this page in a frame
    window.parent.postMessage(ready, shellOrigin);
  });

export function onTell(handle: (message: Heard) => void) {
  hear = handle;
  early.splice(0).forEach(handle);
}

export const ask = <K extends keyof Asks>(kind: K, data: Asks[K][0]): Promise<Asks[K][1]> =>
  new Promise((resolve) => {
    waiting.set(++count, resolve);
    port.postMessage({id: count, kind, data} as Ask);
  });

/**
 * Nodes ask the browser for the camera, but the browser remembers its yes for all
 * apps. So the first time, the shell asks for this one, and starts it again.
 * On the prototype: Safari forgets what is set on `navigator.mediaDevices` itself.
 */
export function guardMedia(allowed: Media[], request: (media: Media[]) => void) {
  if (!navigator.mediaDevices) return;
  const original = MediaDevices.prototype.getUserMedia;
  MediaDevices.prototype.getUserMedia = async function (constraints = {}) {
    const wanted: Media[] = [];
    if (constraints.video) wanted.push('camera');
    if (constraints.audio) wanted.push('microphone');
    if (wanted.every((item) => allowed.includes(item))) return original.call(this, constraints);
    request(wanted);
    throw new DOMException('waiting for you to allow it', 'NotAllowedError');
  };
}
