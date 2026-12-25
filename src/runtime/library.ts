// The library menu, and what a node is called.
import {isWidget} from '../host.ts';
import type {NodeInfo} from './elements.ts';
import {everything, type LibraryItem} from './library.data.ts';

// A widget may not show other pages, nor use the camera or microphone
export const library = isWidget
  ? Object.fromEntries(
      Object.entries(everything)
        .filter(([name]) => name !== 'pages')
        .map(([name, items]) => [
          name,
          items.filter((item) => !['mm-image-cam', 'mm-audio-mic'].includes(item.tag)),
        ])
    )
  : everything;

export const items = Object.values(library).flat();
const byTag = new Map(items.map((item) => [item.tag, item]));

/** What to call a kind of node, also before its module has loaded. */
export function infoOf(tag: string): NodeInfo {
  if (tag === 'mm-iframe') return {title: 'iframe', description: 'a page as a node'};
  return byTag.get(tag) ?? {title: iconOf(tag), description: `<${tag}>`};
}

/** Items matching every word, best matches first. */
export function search(query: string, among: LibraryItem[] = items): LibraryItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return among;
  const rank = (item: LibraryItem) => {
    const title = item.title.toLowerCase();
    if (title === words[0]) return 0;
    if (title.startsWith(words[0])) return 1;
    return title.includes(words[0]) ? 2 : 3;
  };
  return among
    .filter((item) => {
      const text = `${item.title} ${item.description} ${item.tag}`.toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => rank(a) - rank(b));
}

/** Class suffix of a node's icon: "image-circle". */
export const iconOf = (tag: string) => tag.replace(/^mm-/, '');
