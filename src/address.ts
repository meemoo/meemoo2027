// The address of the open app: #example/…, #local/…, #gist/… or #new.
import {isWidget} from './host.ts';
import {safeDecode} from './util.ts';

let shown = '';

/** Changes the address without opening anything. */
export function go(hash: string) {
  shown = `#${hash}`;
  if (isWidget) return;
  if (location.hash !== shown) history.pushState(null, '', shown);
}

/** What the address asks for, if that is not what is open. */
export function requested(): {kind: string; name: string} | null {
  if (location.hash === shown) return null;
  const [, kind = '', name = ''] = location.hash.match(/^#(\w+)(?:\/(.*))?$/) ?? [];
  return {kind, name: safeDecode(name)};
}
/** The request is dealt with: opened, or refused. */
export const settle = () => (shown = location.hash);
export const refuse = () => history.replaceState(null, '', shown);
export const isFirst = () => shown === '';
