// What people do: each command changes the document in one undoable step, and
// what is selected along with it.
import {batch} from '@preact/signals';
import {
  emptyDoc,
  localId,
  scopeOf,
  membersOf,
  type Doc,
  type Info,
  type NewWire,
  type NodeDoc,
  type Side,
  type WireDoc,
} from '../model/doc.ts';
import {isOfBay, nameRow, placeInBay, plugBay, unplugBay, type BayRow} from '../model/bay.ts';
import {
  addNode,
  makeGroup,
  moveBy,
  remove,
  renameNode,
  setAttr,
  ungroup,
  updateGroup,
  updateNode,
} from '../model/edits.ts';
import {ancestorIn, itemById, listOf, orderByFlow, placeAt} from '../model/order.ts';
import {toHtml} from '../model/html.ts';
import {isLegacy, openText} from '../model/open.ts';
import {adopt, kindOf, makeKind, mayHold} from '../model/kinds.ts';
import {merge, pick} from '../model/parts.ts';
import {placeWire, putWire} from '../model/wires.ts';
import {lidSize} from '../view/geometry.ts';
import {doc, edit, isRefused, replaceDoc, shared} from './document.ts';
import {drafts, followName} from './drafts.ts';
import {elementOf} from '../runtime/elements.ts';
import {builtInBox, groupById, lookingInto, nodeById} from './scene.ts';
import {
  allWires,
  enter,
  opened,
  openFile,
  closeFloating,
  raise,
  select,
  selection,
  session,
  styleFile,
  within,
  path,
  say,
} from './view.ts';

/** Opens an app. `arrange` lays it out first: nodes of 2012 were smaller. */
export function load(next: Doc, arrange = false) {
  batch(() => {
    // Whoever opens another app has agreed to leave this one, and what they typed for it
    drafts.value = {};
    openFile.value = {tag: null};
    // With others it is a step like any other, so that anyone can take it back
    if (shared.peek()) edit(() => next, '', true);
    else {
      replaceDoc(next);
      enter(null);
      select([]);
      closeFloating();
      session.value++;
    }
    opened.value = {arrange};
  });
}

export const setInfo = (change: Partial<Info>) =>
  edit((current) => ({...current, info: {...current.info, ...change}}), 'info', true);

/** The CSS of a lid: the app's, or a group's. */
export const setStyle = (style: string, group?: string) =>
  edit(
    (current) =>
      group ? updateGroup(current, group, {style}) : {...current, info: {...current.info, style}},
    '',
    true
  );

/** Puts a node or group on the lid of the box it is in, or takes it off. */
export const setOnLid = (id: string, lid: boolean) =>
  edit((current) => updateGroup(updateNode(current, id, {lid}), id, {lid}));

/** Nodes that a move of the selection moves. */
export const movingNodes = (ids: Iterable<string>) => {
  const all = new Set<string>();
  for (const id of ids) {
    all.add(id);
    for (const node of membersOf(doc.peek(), id).nodes) all.add(node);
  }
  return all;
};

/** Adds a node, and plugs a loose wire into it if one is given. */
export function addNodeAt(
  tag: string,
  at: Partial<NodeDoc>,
  plug?: {wire: WireDoc; side: Side; port: string},
  /** Where in the list; without it, at the end. */
  index?: number
): string {
  let id = '';
  if (isRefused()) return id;
  const home = groupById
    .peek()
    .get(path.peek().findLast((step) => groupById.peek().get(step.group!)?.kind)?.group ?? '');
  if (home && kindOf(doc.peek(), tag) && !mayHold(doc.peek(), home, tag)) {
    say('A box can’t be made of itself');
    return '';
  }
  edit((current) => {
    const added = addNode(current, tag, {group: within.peek() ?? undefined, ...at});
    id = added.id;
    if (index !== undefined) added.doc = placeAt(added.doc, id, index);
    if (!plug) return added.doc;
    const end = {node: id, port: plug.port};
    return putWire(added.doc, {...plug.wire, ...(plug.side === 'in' ? {to: end} : {from: end})});
  });
  select([id]);
  raise(id);
  return id;
}

/**
 * Keeps a value of a node. In a box of the library it only goes to the one that
 * is looked into: to try, not to keep.
 */
export function setValue(id: string, attribute: string, value: string | null) {
  if (doc.peek().nodes.some((node) => node.id === id))
    return edit((current) => setAttr(current, id, attribute, value), `${id}.${attribute}`, true);
  const element = elementOf(id);
  if (!element || element.getAttribute(attribute) === value) return;
  if (value === null) element.removeAttribute(attribute);
  else element.setAttribute(attribute, value);
}

/** Turns the box of the library someone is in into one of the app, to be changed. */
export function makeVariation() {
  const box = lookingInto.peek();
  const place = path.peek().findLast((step) => step.group === box?.id);
  const node = place?.via.at(-1);
  if (!box || !node) return;
  if (!doc.peek().nodes.some((item) => item.id === node))
    return say('This one is in another box of the library: make a variation of that first');
  let tag = '';
  batch(() => {
    edit(
      (current) => {
        const made = adopt(current, node, builtInBox(box.kind!)!);
        tag = made.tag;
        return made.doc;
      },
      '',
      true
    );
    enter({group: kindOf(doc.peek(), tag)!.id, via: place!.via});
  });
  say(`This is your own now, <${tag}>. The others stay as they were.`);
}

export function removeItems(ids: Iterable<string>) {
  const gone = new Set(ids);
  const plugs = allWires.peek().filter((wire) => gone.has(wire.id) && isOfBay(wire));
  edit((current) =>
    remove(
      plugs.reduce((next, wire) => unplugBay(next, within.peek()!, wire), current),
      gone
    )
  );
}
/** Puts a wire in, or one that is there somewhere else. The patch bay of a box takes them too. */
export const plug = (wire: NewWire) =>
  edit((current) => {
    const before = allWires.peek().find((item) => item.id === wire.id);
    return isOfBay(wire) || (before && isOfBay(before))
      ? plugBay(current, within.peek()!, wire, before)
      : putWire(current, wire);
  });
/** Moves a wire to the place of another one at the same port. */
export function moveWire(current: Doc, id: string, side: Side, other: string): Doc {
  const [wire, there] = [id, other].map((one) => allWires.peek().find((item) => item.id === one));
  return wire && there && isOfBay(wire) && isOfBay(there)
    ? placeInBay(current, within.peek()!, wire, there)
    : placeWire(current, id, side, other);
}
export const removeSelected = () => removeItems(selection.peek());

export function groupSelected() {
  const ids = [...selection.peek()].filter((id) => nodeById.peek().has(id) || groupById.peek().has(id));
  if (!ids.length) return;
  let group = '';
  edit((current) => {
    const made = makeGroup(current, ids);
    group = made.id;
    return made.doc;
  });
  select([group]);
}

export function ungroupSelected() {
  const groups = [...selection.peek()].filter((id) => groupById.peek().has(id));
  if (!groups.length) return;
  const inside = groups.flatMap((id) => membersOf(doc.peek(), id).nodes);
  edit((current) => groups.reduce(ungroup, current));
  select(inside);
}

export function toggleGroup(id: string) {
  edit((current) =>
    updateGroup(current, id, {
      collapsed: !current.groups.find((group) => group.id === id)?.collapsed,
    })
  );
}

/** Returns what is wrong with the name, or nothing. */
export function rename(id: string, name: string): string | undefined {
  const next = scopeOf(id) + name.trim().replace(/\s+/g, '-');
  if (next === scopeOf(id) || next === id || isRefused()) return;
  if (!/^[\p{L}_][\p{L}\p{N}_-]*$/u.test(localId(next)))
    return 'Names use letters, digits, - and _, and start with a letter';
  const taken = [...doc.peek().nodes, ...doc.peek().groups, ...doc.peek().wires].some(
    (item) => item.id === next
  );
  if (taken) return `There is already a “${localId(next)}”`;
  const {tag} = nodeById.peek().get(id)!;
  edit((current) => renameNode(current, id, next));
  followName(tag, id, next);
  select([next]);
}

export const nudge = (dx: number, dy: number) =>
  edit((current) => moveBy(current, movingNodes(selection.peek()), dx, dy), 'nudge');

/** Moves what is selected up (-1) or down (1) in the list. False if there is nothing to move. */
export function shift(step: 1 | -1): boolean {
  const chosen = [...selection.peek()].filter((id) => itemById(doc.peek(), id));
  if (!chosen.length) return false;
  edit((current) => {
    const inOrder = [...new Set(chosen.map((id) => itemById(current, id)!.group))]
      .flatMap((group) => listOf(current, group).map((item) => item.id))
      .filter((id) => chosen.includes(id));
    return (step > 0 ? inOrder.reverse() : inOrder).reduce((next, id) => {
      const list = listOf(next, itemById(next, id)!.group).map((item) => item.id);
      const to = list.indexOf(id) + step;
      // At the end, or behind another that is
      return !list[to] || chosen.includes(list[to]) ? next : placeAt(next, id, to);
    }, current);
  }, 'shift');
  return true;
}

export const sortByFlow = () => edit(orderByFlow);

/** Index in the list just after the item that is, or holds, this node; undefined if there is none. */
export function indexAfter(id: string | undefined): number | undefined {
  const here = within.peek() ?? undefined;
  const item = id && ancestorIn(doc.peek(), id, here);
  return item ? listOf(doc.peek(), here).indexOf(item) + 1 : undefined;
}

export const selectAll = () => select(listOf(doc.peek(), within.peek() ?? undefined).map((item) => item.id));

/** Copied parts are HTML, so they also paste into a text editor or a page. */
export const copyText = () => {
  const part = pick(doc.peek(), selection.peek());
  return part.nodes.length ? toHtml({...part, info: emptyDoc().info}) : '';
};

export function insert(part: Doc, dx = 0, dy = 0) {
  if (isRefused()) return;
  let ids: string[] = [];
  edit((current) => {
    const merged = merge(current, part, dx, dy, within.peek() ?? undefined);
    ids = merged.ids;
    return merged.doc;
  });
  select(ids);
  ids.forEach(raise);
}

let pasted = {text: '', times: 0};
export function pasteText(text: string): boolean {
  if (!/<mm-graph[\s>]/.test(text) && !isLegacy(text)) return false;
  let part: Doc;
  try {
    part = openText(text);
  } catch {
    return false;
  }
  if (!part.nodes.length) return false;
  pasted = {text, times: pasted.text === text ? pasted.times + 1 : 1};
  insert(part, 50 * pasted.times, 50 * pasted.times);
  return true;
}

export function setGroupLabel(id: string, label: string) {
  edit((current) => updateGroup(current, id, {label}));
}

/** Makes a kind of element of a group, with one of it in the same place. */
export function nameBox(id: string) {
  const group = groupById.peek().get(id);
  if (!group) return;
  const made = makeKind(doc.peek(), id, lidSize(doc.peek(), group));
  if (!made) return;
  edit(() => made.doc);
  followName(styleFile, id, kindOf(doc.peek(), made.tag)!.id);
  select([made.node]);
  say(`This box is an element now, <${made.tag}>. Add more of it from the library.`);
}

/** Names a port of the box someone is in. */
export const setRowName = (row: BayRow, name: string) =>
  edit((current) => nameRow(current, within.peek()!, row, name));

/** Adds the code of a new kind of node to the app. */
export function addSource(tag: string, source: string) {
  edit((current) => ({...current, sources: {...current.sources, [tag]: source}}), '', true);
}
