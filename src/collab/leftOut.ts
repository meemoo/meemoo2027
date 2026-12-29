// What of a shared object doesn't get into the document, and why. Whoever writes it may be a
// script or an agent, who sees no wire that isn't there.
import {allowedAttributes, isOwnTag, isTag} from '../model/allowed.ts';
import {emptyDoc} from '../model/doc.ts';
import type {Shared} from './state.ts';

/** Key → what is wrong with it. A half-built app is one too: this is for who wants to know. */
export function leftOut(shared: Shared): Record<string, string[]> {
  const found: Record<string, string[]> = {};
  const add = (key: string, message: string) => (found[key] ??= []).push(message);
  const has = (kind: string, id: unknown) => Object.hasOwn(shared, kind + id) && shared[kind + id] !== null;
  const info: object = emptyDoc().info;

  for (const [key, value] of Object.entries(shared)) {
    if (value === null || value === undefined) continue;
    const at = key.indexOf(':');
    const [kind, id] = [key.slice(0, at + 1), key.slice(at + 1)];
    if (!id || !['node:', 'wire:', 'group:', 'code:', 'info:'].includes(kind)) {
      add(key, 'a key starts with node:, wire:, group:, code: or info:, and a name follows');
      continue;
    }
    if (kind === 'info:') {
      if (!Object.hasOwn(info, id)) add(key, `there is no such info: it has ${Object.keys(info).join(', ')}`);
      else if (typeof value !== typeof info[id as keyof typeof info]) add(key, 'this has to be text');
      continue;
    }
    if (kind === 'code:') {
      if (!isOwnTag(id)) add(key, 'the tag of your own node has a dash, and does not start with mm-');
      else if (typeof value !== 'string') add(key, 'this has to be text');
      continue;
    }
    if (kind === 'wire:') {
      for (const side of ['from', 'to']) {
        const end = value[side];
        if (Number.isFinite(end?.x) && Number.isFinite(end?.y) && end.node === undefined) continue;
        if (typeof end?.node !== 'string' || typeof end.port !== 'string')
          add(key, `"${side}" has to be {node, port}, or {x, y} for a loose end`);
        else if (!has('node:', end.node))
          add(
            key,
            has('group:', end.node)
              ? `"${end.node}" is a group: a wire goes to a node in it`
              : `there is no node "${end.node}", so the wire is taken out`
          );
      }
      continue;
    }
    if (value.group !== undefined && value.group !== '' && !has('group:', value.group))
      add(key, `there is no group "${value.group}"`);
    if (kind === 'group:') {
      for (const port of Array.isArray(value.ports) ? value.ports : [])
        if (!has('node:', port?.node)) add(key, `a port is of node "${port?.node}", which is not there`);
      if (value.kind && !isOwnTag(value.kind))
        add(key, 'a kind is a tag with a dash that does not start with mm-');
      continue;
    }
    if (!isTag(value.tag)) add(key, `"${value.tag}" is no tag of a node`);
    const attrs = value.attrs ?? {};
    const allowed = allowedAttributes(attrs);
    for (const name of Object.keys(attrs))
      if (!Object.hasOwn(allowed, name)) add(key, `"${name}" can't be an attribute here`);
  }
  return found;
}
