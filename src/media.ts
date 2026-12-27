import type {Media} from './bridge.ts';

/**
 * Nodes ask the browser for the camera, but the browser remembers its yes for all
 * apps. So the first time, the page around the editor asks for this one, and starts
 * it again.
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
