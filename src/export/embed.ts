import type {Doc} from '../model/doc.ts';
import {readAs} from '../util.ts';

/** Files that only live in this tab (blob: addresses) become data in the page. */
export async function embedImages(doc: Doc): Promise<Doc> {
  const nodes = await Promise.all(
    doc.nodes.map(async (node) => {
      const blobs = Object.entries(node.attrs).filter(([, value]) => value.startsWith('blob:'));
      if (!blobs.length) return node;
      const attrs = {...node.attrs};
      for (const [name, value] of blobs) {
        try {
          attrs[name] = await readAs(await (await fetch(value)).blob(), 'readAsDataURL');
        } catch {
          delete attrs[name];
        }
      }
      return {...node, attrs};
    })
  );
  return nodes.every((node, i) => node === doc.nodes[i]) ? doc : {...doc, nodes};
}
