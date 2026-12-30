// Code that someone typed in the source panel and has not applied: it waits here, by file, while
// they look elsewhere. Nothing of it runs, and nothing of it is in the document.
import {computed, signal} from '@preact/signals';
import {isOwnTag} from '../model/allowed.ts';
import {openFile, type SourceFile} from './view.ts';

export interface Draft {
  text: string;
  /** What the app had in this file when the typing began. */
  from: string;
}
export const drafts = signal<Record<string, Draft>>({});
export const hasDrafts = computed(() => Object.keys(drafts.value).length > 0);

/**
 * The name of a file here, and in the panel's menu: "" is the app itself. A built-in node is a file
 * for each node it is opened from, for that one will be of one's own kind.
 */
export const keyOf = ({tag, node}: SourceFile) =>
  tag && isOwnTag(tag) ? tag : [tag, tag && node].filter(Boolean).join(' ');
export function fileOfKey(key: string): SourceFile {
  const [tag, ...node] = key.split(' ');
  return {tag: tag || null, node: node.join(' ') || undefined};
}

export function dropDraft(key: string) {
  const {[key]: _, ...rest} = drafts.peek();
  drafts.value = rest;
}

/** Someone typed. Back at what the app has, or had when they began, there is nothing to keep. */
export function type(key: string, text: string, saved: string) {
  const from = drafts.peek()[key]?.from ?? saved;
  if (text === saved || text === from) dropDraft(key);
  else drafts.value = {...drafts.peek(), [key]: {text, from}};
}

/** This text is in the app now. What was typed since, while its code loaded, goes on waiting. */
export function applied(key: string, text: string) {
  const draft = drafts.peek()[key];
  if (!draft || draft.text === text) dropDraft(key);
  else drafts.value = {...drafts.peek(), [key]: {...draft, from: text}};
}

/** What a file is about has another name: what waits goes along, and so does the open panel. */
export function followName(tag: string, from: string, to: string) {
  const file = openFile.peek();
  if (file.tag === tag && file.node === from) openFile.value = {tag, node: to};
  const [before, after] = [keyOf({tag, node: from}), keyOf({tag, node: to})];
  const draft = drafts.peek()[before];
  if (!draft || before === after) return;
  dropDraft(before);
  drafts.value = {...drafts.peek(), [after]: draft};
}
