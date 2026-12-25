import type {Doc} from './doc.ts';
import {fromHtml} from './html.ts';
import {fromJson} from './json.ts';

/** JSON is from before 1.0. */
export const isLegacy = (text: string) => text.trimStart().startsWith('{');

/** Opens saved text of either kind: HTML, or JSON from before 1.0. */
export function openText(text: string): Doc {
  return isLegacy(text) ? fromJson(JSON.parse(text)) : fromHtml(text);
}
