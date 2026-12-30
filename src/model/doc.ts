// The document: plain, immutable data. Everything saved is in here, and
// nothing else is.

export interface Spot {
  x: number;
  y: number;
}
export interface PortRef {
  node: string;
  port: string;
}
/** A wire's end is plugged into a port, or lies loose on the canvas. */
export type End = PortRef | Spot;

export interface NodeDoc {
  id: string;
  tag: string;
  /** The box of the element itself; frames and ports are drawn around it. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Place in the list, among what is in the same group; see order.ts. */
  order: number;
  /** Attributes as in HTML: kebab-case names, string values. */
  attrs: Record<string, string>;
  group?: string;
  /** Shows on the lid of the box it is in: its group, or the app. */
  lid: boolean;
}

export interface WireDoc {
  id: string;
  from: End;
  to: End;
  color: string;
  /** Place among all wires, and so among those of one port; see wires.ts. */
  order: number;
}

/** A wire to put in: it gets its place among the others there. */
export type NewWire = Omit<WireDoc, 'order'>;

/**
 * A port of a node inside that a group has as its own. In a kind, those with the same name
 * are one port outside.
 */
export interface GroupPort extends PortRef {
  side: Side;
  label?: string;
}

export interface GroupDoc {
  id: string;
  label: string;
  collapsed: boolean;
  /** The group this one is in. */
  group?: string;
  /** Place in the list, as for nodes. */
  order: number;
  /** Of a plain group those it has even without a wire; of a kind all there are. */
  ports: GroupPort[];
  /** On the lid of the box around it, as for nodes. */
  lid: boolean;
  /** CSS for its own lid. */
  style?: string;
  /** The tag of the elements this is the definition of; see kinds.ts. */
  kind?: string;
  /** Size of its lid in the wiring; without it, one that fits what is on it. */
  w?: number;
  h?: number;
}

export interface Info {
  title: string;
  description: string;
  author: string;
  url: string;
  parents: string[];
  /** The app's own CSS, for its page. The editor has a theme instead. */
  style: string;
}

export interface Doc {
  info: Info;
  nodes: NodeDoc[];
  wires: WireDoc[];
  groups: GroupDoc[];
  /** Nodes written in this app: tag, such as "my-circle", to its module. */
  sources: Record<string, string>;
}

export type Side = 'in' | 'out';

export const otherSide = (side: Side): Side => (side === 'in' ? 'out' : 'in');

export const isPlugged = (end: End): end is PortRef => 'node' in end;
export const samePort = (end: End, ref: PortRef) =>
  isPlugged(end) && end.node === ref.node && end.port === ref.port;
export const endOf = (wire: Pick<WireDoc, 'from' | 'to'>, side: Side) =>
  side === 'in' ? wire.to : wire.from;

export const emptyDoc = (): Doc => ({
  info: {
    title: 'Untitled',
    description: 'Meemoo app description',
    author: '',
    url: '',
    parents: [],
    style: '',
  },
  nodes: [],
  wires: [],
  groups: [],
  sources: {},
});

// Thanks http://www.madebypi.co.uk/labs/colorutils/examples.html
export const wireColors = ['#FF9292', '#00C2EE', '#DCA761', '#8BB0FF', '#96BD6D', '#E797D7', '#29C6AD'];

export function nextColor(doc: Doc): string {
  const uses = wireColors.map((color) => doc.wires.filter((wire) => wire.color === color).length);
  return wireColors[uses.indexOf(Math.min(...uses))];
}

let randomIds = false;
/**
 * While others edit too, two people may add a node in the same moment. Random
 * numbers keep them from both making "circle-2".
 */
export const useRandomIds = () => (randomIds = true);

/** An id for something new. */
export function freshId(taken: Iterable<string>, name: string): string {
  if (!randomIds) return uniqueId(taken, name);
  const used = new Set(taken);
  for (;;) {
    const id = `${name}-${Math.floor(Math.random() * 9000) + 1000}`;
    if (!used.has(id)) return id;
  }
}

/** The name itself, or with a number if it is taken. */
export function uniqueId(taken: Iterable<string>, name: string): string {
  const used = new Set(taken);
  if (!used.has(name)) return name;
  for (let n = 2; ; n++) if (!used.has(`${name}-${n}`)) return `${name}-${n}`;
}

export const allIds = (doc: Doc) => [...doc.nodes, ...doc.groups].map((item) => item.id);

/** "mm-image-tile" is a "tile", "my-circle" a "circle". */
export const baseName = (tag: string) => tag.replace(/^mm-/, '').replace(/^[a-z]+-(?=.)/, '');

/** Whether a new node starts on the lid: all but what only works for others. */
export const startsOnLid = (tag: string) =>
  !/^mm-(util-|time-|string-|audio-(osc|gain|filter|echo|reverb)$)/.test(tag);

export const nodeId = (doc: Doc, tag: string, scope = '') => freshId(allIds(doc), scope + baseName(tag));
export const groupId = (doc: Doc, scope = '') => freshId(allIds(doc), scope + 'group');
export const wireId = (doc: Doc) =>
  freshId(
    doc.wires.map((wire) => wire.id),
    'wire'
  );

// --- questions about groups

/**
 * Names inside a definition are its own: there may be a "start" in the app and one in
 * every box. In the flat lists it is "my-camera/start"; in markup, CSS and the page, "start".
 */
export const localId = (id: string) => id.slice(id.lastIndexOf('/') + 1);
export const scopeOf = (id: string) => id.slice(0, id.lastIndexOf('/') + 1);

/** Everything in a group, however deep. */
export function membersOf(doc: Doc, group: string): {nodes: string[]; groups: string[]} {
  const groups = [group];
  for (let i = 0; i < groups.length; i++) {
    groups.push(...doc.groups.filter((item) => item.group === groups[i]).map((item) => item.id));
  }
  return {
    groups: groups.slice(1),
    nodes: doc.nodes.filter((node) => node.group && groups.includes(node.group)).map((node) => node.id),
  };
}

/**
 * How an item shows to someone inside the group `root` (or in the app): as itself (null), as
 * part of a closed group (its id, the outermost), or not at all, being elsewhere (undefined).
 */
export function shownIn(doc: Doc, item: {group?: string}, root: string | null): string | null | undefined {
  let closed: string | null = null;
  if ('kind' in item && item.kind) return undefined;
  for (let id = item.group; id !== (root ?? undefined);) {
    const group = doc.groups.find((candidate) => candidate.id === id);
    if (!group) return root === null ? closed : undefined;
    // The definition of a kind is only seen from inside
    if (group.kind) return undefined;
    if (group.collapsed) closed = group.id;
    id = group.group;
  }
  return closed;
}

/** Whether an app has a screw on its lid, wherever it put that. */
export function hasScrew({nodes, groups}: Doc): boolean {
  const isOn = ({lid, group}: {lid: boolean; group?: string}): boolean => {
    if (!lid || !group) return lid;
    const outer = groups.find((item) => item.id === group);
    return Boolean(outer && !outer.kind && isOn(outer));
  };
  return nodes.some((node) => node.tag === 'mm-viewsource' && isOn(node));
}
