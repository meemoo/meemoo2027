// HTML is the file format. An app is an <mm-graph> with its nodes, groups and
// wires, so the same markup runs as a page and opens in the editor.
//
// The markup is the lid: <mm-graph layout="lid"> shows what has `lid`, in the
// order of the markup, and so does every <mm-group> in it. How that looks is
// the <style> in each. Places in the wiring are data: data-at="x,y"
// data-size="w,h".
import {safeDecode} from '../util.ts';
import {allowedAttributes, isOwnTag, isTag} from './allowed.ts';
import {
  baseName,
  emptyDoc,
  isPlugged,
  localId,
  nextColor,
  uniqueId,
  type Doc,
  type GroupDoc,
  type GroupPort,
  type WireDoc,
  type End,
  type Side,
} from './doc.ts';
import {tidyGroups} from './edits.ts';
import {insideOf, kindsFor, portNames} from './kinds.ts';
import {madeFiles, renew, withExports} from './old.ts';
import {isGroup, listOf} from './order.ts';
import {inScope, outOfScope} from './style.ts';

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

type Attributes = Record<string, string | boolean | undefined>;

function tag(name: string, attributes: Attributes, inner = ''): string {
  const text = Object.entries(attributes)
    .filter(([, value]) => value !== undefined && value !== false)
    .map(([key, value]) =>
      value === true || value === '' ? ` ${key}` : ` ${key}="${escape(String(value))}"`
    )
    .join('');
  return `<${name}${text}>${inner}</${name}>`;
}

/** The type of a script that holds the source of a node. */
const sourceType = 'text/mm-source';

const round = (n: number) => String(Math.round(n * 10) / 10);
const pair = (a: number, b: number) => `${round(a)},${round(b)}`;

/** "<\/" means the same to CSS, and doesn't end the element. */
const styleTag = (css: string, pad: string) =>
  css.trim() && `${pad}<style>\n${css.trim().replace(/<\/(?=style)/gi, '<\\/')}\n</style>\n`;
const styleIn = (parent: Element | DocumentFragment) =>
  [...parent.children]
    .filter((element) => element.localName === 'style')
    .map((element) => element.textContent ?? '');

export function toHtml(doc: Doc): string {
  const inGroup = (group: string | undefined, depth: number): string => {
    const pad = '  '.repeat(depth);
    return listOf(doc, group)
      .map((item) => {
        if (!isGroup(item)) {
          const {id, attrs, lid, x, y, w, h} = item;
          return (
            pad +
            tag(item.tag, {id: localId(id), lid, ...attrs, 'data-at': pair(x, y), 'data-size': pair(w, h)}) +
            '\n'
          );
        }
        return (
          pad +
          tag(
            'mm-group',
            {
              id: localId(item.id),
              lid: item.lid,
              label: item.label || undefined,
              collapsed: item.collapsed,
              'data-size': item.w && item.h ? pair(item.w, item.h) : undefined,
              'data-ports': portsOf(item),
            },
            '\n' +
              (item.style ? styleTag(inScope(item.style), pad + '  ') : '') +
              inGroup(item.id, depth + 1) +
              pad
          ) +
          '\n'
        );
      })
      .join('');
  };
  const portsOf = (group: GroupDoc) =>
    group.ports
      .map(({side, node, port, label}) =>
        [side, localId(node), port, label && encodeURIComponent(label)].filter(Boolean).join(':')
      )
      .join(' ') || undefined;
  const wiresOf = (wires: WireDoc[], pad: string) =>
    wires
      .map((wire) => {
        const ends: Attributes = {};
        if (isPlugged(wire.from)) Object.assign(ends, {from: localId(wire.from.node), out: wire.from.port});
        else ends['data-from'] = pair(wire.from.x, wire.from.y);
        if (isPlugged(wire.to)) Object.assign(ends, {to: localId(wire.to.node), in: wire.to.port});
        else ends['data-to'] = pair(wire.to.x, wire.to.y);
        return pad + tag('mm-wire', {...ends, color: wire.color}) + '\n';
      })
      .join('');
  // What an element is made of, before what uses it
  const kinds = kindsFor(
    doc,
    doc.groups.flatMap(({kind}) => kind ?? [])
  );
  const templates = kinds.map(
    (kind) =>
      '  ' +
      tag(
        'template',
        {
          'data-box': kind.kind,
          id: kind.id === kind.kind ? undefined : kind.id,
          'data-title': kind.label || undefined,
          // By the names they have as attributes and events
          'data-ports': portsOf({
            ...kind,
            ports: portNames(kind.ports).map(({name, ...port}) => ({
              ...port,
              label: name === port.port ? undefined : name,
            })),
          }),
        },
        '\n' +
          (kind.style ? styleTag(inScope(kind.style), '    ') : '') +
          inGroup(kind.id, 2) +
          wiresOf(insideOf(doc, kind).wires, '    ') +
          '  '
      ) +
      '\n'
  );
  // Inert here: the editor runs them, and an exported page has them linked in
  const sources = Object.entries(doc.sources).map(
    ([name, source]) =>
      `  <script type="${sourceType}" data-tag="${escape(name)}">\n${source.trim()}\n</script>\n`
  );
  const {title, description, author, url, parents, style} = doc.info;
  return tag(
    'mm-graph',
    {
      layout: 'lid',
      'data-title': title || undefined,
      'data-description': description || undefined,
      'data-author': author || undefined,
      'data-url': url || undefined,
      'data-parents': parents.join(' ') || undefined,
    },
    '\n' +
      styleTag(style, '  ') +
      sources.join('') +
      templates.join('') +
      inGroup(undefined, 1) +
      wiresOf(insideOf(doc).wires, '  ')
  );
}

/** Two numbers, "12,34". What is missing or makes no sense is undefined. */
const numbers = (text: string | null) =>
  (text ?? '')
    .split(',')
    .map((part) => (part.trim() && Number.isFinite(Number(part)) ? Number(part) : undefined));
const spot = (text: string | null): End => {
  const [x = 0, y = 0] = numbers(text);
  return {x, y};
};

/** Reads a saved page or bare markup. Throws if there is no app in it. */
export function fromHtml(html: string): Doc {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const graph = page.querySelector('mm-graph');
  if (!graph) throw new Error('No <mm-graph> found');
  const doc = emptyDoc();
  const data = (graph as HTMLElement).dataset;
  doc.info = {
    title: data.title ?? page.title ?? '',
    description: data.description ?? '',
    author: data.author ?? '',
    url: data.url ?? '',
    parents: data.parents?.split(' ').filter(Boolean) ?? [],
    style: styleIn(graph)
      .map((css) => css.trim() + '\n')
      .join('\n'),
  };
  // Before there were lids, a collapsed group was hidden and all else showed
  const hasLids = graph.getAttribute('layout') === 'lid';
  const taken = new Set<string>();
  /** Inside a definition: its tag and a slash. */
  let scope = '';
  const claim = (element: Element, fallback: string) => {
    const id = uniqueId(taken, scope + localId(element.id || fallback));
    taken.add(id);
    return id;
  };
  let order = 0;
  const animations: string[] = [];
  const readPorts = (element: Element): GroupPort[] =>
    (element.getAttribute('data-ports') ?? '')
      .split(' ')
      .filter(Boolean)
      .map((text) => {
        const [side, node, port, label] = text.split(':');
        return {side: side as Side, node: scope + node, port, ...(label && {label: safeDecode(label)})};
      });
  const read = (parent: Element | DocumentFragment, group?: string) => {
    for (const element of parent.children) {
      const name = element.localName;
      const own =
        name === 'script' && element.getAttribute('type') === sourceType && element.getAttribute('data-tag');
      if (own && isOwnTag(own)) {
        doc.sources[own] = (element.textContent ?? '').trim() + '\n';
        continue;
      }
      if (name === 'mm-wire') {
        const plug = (node: string, port: string, loose: string): End => {
          const [id, to] = [element.getAttribute(node), element.getAttribute(port)];
          return id && to ? {node: scope + id, port: to} : spot(element.getAttribute(loose));
        };
        doc.wires.push({
          id: `wire-${doc.wires.length + 1}`,
          from: plug('from', 'out', 'data-from'),
          to: plug('to', 'in', 'data-to'),
          color: element.getAttribute('color') || nextColor(doc),
          order: doc.wires.length,
        });
      } else if (name === 'template') {
        const kind = element.getAttribute('data-box') ?? '';
        if (!isOwnTag(kind) || doc.groups.some((group) => group.kind === kind)) continue;
        const id = claim(element, kind);
        scope = `${kind}/`;
        const {content} = element as HTMLTemplateElement;
        const style = styleIn(content).map(outOfScope).join('\n\n');
        doc.groups.push({
          id,
          kind,
          label: element.getAttribute('data-title') ?? '',
          collapsed: false,
          lid: false,
          order: order++,
          ports: readPorts(element),
          ...(style && {style: style + '\n'}),
        });
        read(content, id);
        scope = '';
      } else if (name === 'mm-group') {
        const id = claim(element, 'group');
        const [w, h] = numbers(element.getAttribute('data-size'));
        const style = styleIn(element).map(outOfScope).join('\n\n');
        doc.groups.push({
          id,
          label: element.getAttribute('label') ?? '',
          collapsed: element.hasAttribute('collapsed'),
          lid: hasLids ? element.hasAttribute('lid') : !element.hasAttribute('collapsed'),
          ...(style && {style: style + '\n'}),
          ...(w && h && {w, h}),
          group,
          order: order++,
          ports: readPorts(element),
        });
        read(element, id);
      } else if (isTag(name)) {
        // Early versions kept places in a style
        const {left, top, width, height} = (element as HTMLElement).style;
        const old = [left, top, width, height].map((text) => (text ? parseFloat(text) : undefined));
        const [x = old[0], y = old[1]] = numbers(element.getAttribute('data-at'));
        const [w = old[2], h = old[3]] = numbers(element.getAttribute('data-size'));
        const {tag, attrs} = renew(
          name,
          Object.fromEntries([...element.attributes].map(({name, value}) => [name, value]))
        );
        const at = doc.nodes.length;
        const id = claim(element, baseName(tag));
        if (madeFiles(name)) animations.push(id);
        doc.nodes.push({
          id,
          tag,
          x: x ?? 200 + (at % 4) * 420,
          y: y ?? 80 + Math.floor(at / 4) * 340,
          w: w || 200,
          h: h || 210,
          order: order++,
          attrs: allowedAttributes(attrs),
          lid: !hasLids || element.hasAttribute('lid'),
          group,
        });
      }
    }
  };
  read(graph);
  // A wire to something that isn't there keeps its end, loose
  const known = new Set(doc.nodes.map((node) => node.id));
  doc.wires = doc.wires.map((wire) => ({
    ...wire,
    from: isPlugged(wire.from) && !known.has(wire.from.node) ? {x: 40, y: 40} : wire.from,
    to: isPlugged(wire.to) && !known.has(wire.to.node) ? {x: 80, y: 80} : wire.to,
  }));
  return tidyGroups(withExports(doc, animations));
}
