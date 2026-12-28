import type {Media} from './bridge.ts';

/** The window whose devices an app may use for these, or null for a no. */
export type Allow = (media: Media[]) => Promise<Window | null>;

/**
 * Nodes ask the browser for the camera, but the browser remembers its yes for all
 * apps. So `allow` decides for this one. The camera may be in another window: this
 * frame has no right to it itself.
 * On the prototype: Safari forgets what is set on `navigator.mediaDevices` itself.
 */
export function guardMedia(allow: Allow) {
  if (!navigator.mediaDevices) return;
  const {getUserMedia, enumerateDevices} = MediaDevices.prototype;
  let from: Window = window;
  MediaDevices.prototype.getUserMedia = async function (constraints = {}) {
    const wanted: Media[] = [];
    if (constraints.video) wanted.push('camera');
    if (constraints.audio) wanted.push('microphone');
    const allowed = await allow(wanted);
    if (!allowed) throw new DOMException('not allowed for this app', 'NotAllowedError');
    from = allowed;
    if (from === window) return getUserMedia.call(this, constraints);
    const stream = await from.navigator.mediaDevices.getUserMedia(constraints);
    // One of this window, for `instanceof`
    return new MediaStream(stream.getTracks());
  };
  // Names of devices are for who may use them
  MediaDevices.prototype.enumerateDevices = function () {
    return from === window ? enumerateDevices.call(this) : from.navigator.mediaDevices.enumerateDevices();
  };
}
