// What is wrong with an app, for who can't see it: a script, an agent. Someone at the editor sees
// a node without its picture or a wire with a plug in nothing, and may well be halfway.
import '../../elements/mm-graph.js';
import {portsOf} from '../../elements/lib/ports.js';
import {isPlugged, type Doc, type NodeDoc} from '../model/doc.ts';
import {kindOf, portNames} from '../model/kinds.ts';
import {doc} from '../state/document.ts';
import {checkCss} from './checkCss.ts';
import {baseType, elementOf, kebab, loadElement} from './elements.ts';
import {everything} from './library.data.ts';
import {near} from './near.ts';
import {loadOwn, problems} from './own.ts';

/** What a kind of node has. Without a list we can't tell. */
interface Has {
  inputs?: string[];
  outputs?: string[];
  attributes?: string[];
  /** Inputs that are no attributes. */
  bangs?: string[];
}
type PortList = Record<string, {type: string}>;
interface NodeClass {
  inputs?: PortList;
  outputs?: PortList;
  state?: object;
  /** Of a box: its ports, by name. */
  ends?: {ins: object; outs: object};
}

/** Those any element may have. */
const isGeneral = (name: string) =>
  /^(aria|data)-|^(title|hidden|tabindex|lang|dir|role|autofocus|draggable|translate|spellcheck|inert|accesskey|contenteditable|enterkeyhint|inputmode|popover|part|slot|is|nonce)$/i.test(
    name
  );

async function classOf(current: Doc, {tag, attrs}: NodeDoc): Promise<NodeClass | undefined> {
  if (Object.hasOwn(current.sources, tag)) {
    const loaded = await loadOwn(current.sources, tag).catch(() => null);
    return loaded ? (customElements.get(loaded.tag) as NodeClass) : undefined;
  }
  await loadElement(tag, attrs['data-module']);
  return customElements.get(tag) as NodeClass | undefined;
}

async function whatItHas(current: Doc, node: NodeDoc): Promise<Has | null> {
  const kind = kindOf(current, node.tag);
  if (kind) {
    const names = (side: string) =>
      portNames(kind.ports).flatMap((port) => (port.side === side ? [port.name] : []));
    return {inputs: names('in'), outputs: names('out'), attributes: names('in').map(kebab)};
  }
  const Node = await classOf(current, node);
  if (node.tag.includes('-') && !Node) return null;
  if (Node?.ends) {
    const inputs = Object.keys(Node.ends.ins);
    return {inputs, outputs: Object.keys(Node.ends.outs), attributes: inputs.map(kebab)};
  }
  const live = elementOf(node.id);
  if (!Node?.inputs) {
    // A plain control, or another library's element
    const ports = await portsOf(live ?? document.createElement(node.tag));
    return {inputs: Object.keys(ports.inputs), outputs: Object.keys(ports.outputs)};
  }
  const isBang = ([, port]: [string, {type: string}]) => baseType(port.type) === 'bang';
  const inputs = Object.entries(Node.inputs);
  const attributes = [
    ...inputs.filter((port) => !isBang(port)).map(([name]) => name),
    ...Object.keys(Node.state ?? {}),
  ].map(kebab);
  const bangs = inputs.filter(isBang).map(([name]) => kebab(name));
  // A page in a node says later what it has
  if (live?.hasAttribute('late-ports')) return {attributes, bangs};
  const now = live as unknown as NodeClass | undefined;
  return {
    inputs: Object.keys({...Node.inputs, ...now?.inputs}),
    outputs: Object.keys({...Node.outputs, ...now?.outputs}),
    attributes,
    bangs,
  };
}

/** By the key it has in a shared document (docs/embedding.md): what is wrong with it. */
export async function check(
  others: Record<string, string[]> = {}
): Promise<Record<string, {message: string; line?: number}>> {
  const current = doc.peek();
  const found = new Map<string, string[]>(Object.entries(others));
  const add = (key: string, message: string) => found.set(key, [...(found.get(key) ?? []), message]);

  const code: Record<string, {message: string; line?: number}> = {};
  for (const tag of Object.keys(current.sources)) {
    const failure = await loadOwn(current.sources, tag).then(
      () => null,
      (error: unknown) => ({message: String(error)})
    );
    const known = problems.peek()[tag] ?? failure;
    if (known) code[`code:${tag}`] = known;
  }

  const tags = new Set([
    ...Object.values(everything).flatMap((items) => items.map((item) => item.tag)),
    ...Object.keys(current.sources),
    ...current.groups.flatMap((group) => group.kind ?? []),
  ]);
  const has = new Map<string, Has>();
  await Promise.all(
    current.nodes.map(async (node) => {
      const {id, tag, attrs} = node;
      const it = await whatItHas(current, node);
      if (!it) {
        // If its code is wrong, that says so
        if (!Object.hasOwn(current.sources, tag)) add(`node:${id}`, `there is no <${tag}>${near(tag, tags)}`);
        return;
      }
      has.set(id, it);
      const {attributes, bangs = []} = it;
      if (!attributes) return;
      for (const name of Object.keys(attrs)) {
        if (attributes.includes(name) || isGeneral(name)) continue;
        if (bangs.includes(name))
          add(`node:${id}`, `"${name}" is a bang: a wire or a press sets it off, no attribute`);
        else add(`node:${id}`, `<${tag}> has no attribute "${name}"${near(name, attributes)}`);
      }
    })
  );
  const checkPort = (key: string, node: string, port: string, side: 'inputs' | 'outputs') => {
    const names = has.get(node)?.[side];
    if (!names || names.includes(port)) return;
    const list = names.length ? `. It has ${names.join(', ')}` : '. It has none';
    add(key, `#${node} has no ${side.slice(0, -1)} "${port}"${near(port, names) || list}`);
  };
  for (const {id, from, to} of current.wires) {
    if (isPlugged(from)) checkPort(`wire:${id}`, from.node, from.port, 'outputs');
    if (isPlugged(to)) checkPort(`wire:${id}`, to.node, to.port, 'inputs');
  }
  for (const {id, ports, style} of current.groups) {
    for (const {side, node, port} of ports)
      checkPort(`group:${id}`, node, port, side === 'in' ? 'inputs' : 'outputs');
    for (const message of await checkCss(style ?? '')) add(`group:${id}`, `its style, ${message}`);
  }
  for (const message of await checkCss(current.info.style)) add('info:style', message);

  return {
    ...Object.fromEntries([...found].map(([key, messages]) => [key, {message: messages.join('; ')}])),
    ...code,
  };
}
