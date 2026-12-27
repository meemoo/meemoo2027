// The library menu, and what a node is called.
import {can} from '../host.ts';
import {kindOf} from '../model/kinds.ts';
import {doc} from '../state/document.ts';
import type {NodeInfo} from './elements.ts';
import {everything, type LibraryItem} from './library.data.ts';

export const library = Object.fromEntries(
  Object.entries(everything).filter(([name]) => can.showPages || name !== 'pages')
);

export const items = Object.values(library).flat();
const byTag = new Map(
  Object.values(everything)
    .flat()
    .map((item) => [item.tag, item])
);

/** What to call a kind of node, also before its module has loaded. */
export function infoOf(tag: string): NodeInfo {
  if (tag === 'mm-iframe') return {title: 'iframe', description: 'a page as a node'};
  const kind = kindOf(doc.value, tag);
  if (kind) return {title: kind.label || tag, description: `<${tag}>, a box made in this app`};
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
export const iconOf = (tag: string) =>
  kindOf(doc.peek(), tag) ? 'subgraph-subgraph' : tag.replace(/^mm-/, '');
