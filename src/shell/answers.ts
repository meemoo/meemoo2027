// What the frame may ask for, and what becomes of it. Its messages can come from
// anyone's code: nothing in them is trusted to have the right type.
import type {Asks, Ask, Media} from '../bridge.ts';
import {allowMedia, chooseName, mayReplace, openNew, openText, save} from './apps.ts';
import {isOpen} from './Dialog.tsx';
import {app} from './frame.ts';
import {publish} from './github.ts';
import {upload} from './imgur.ts';
import {setPref} from './prefs.ts';

const text = (value: unknown) => (typeof value === 'string' ? value : '');
/** For a question to a person: one line, not too long. */
const short = (value: unknown) => text(value).replace(/\s+/g, ' ').trim().slice(0, 80);
const isMedia = (value: unknown): value is Media => value === 'camera' || value === 'microphone';

type Answers = {[K in keyof Asks]: (data: any) => Asks[K][1] | Promise<Asks[K][1]>};
const answers: Answers = {
  state: ({title, unsaved}) => void (app.value = {title: short(title), unsaved: Boolean(unsaved)}),
  pref: ({key, value}) => setPref(text(key), text(value)),
  open(data) {
    if (!mayReplace()) return;
    if (text(data.text)) openText(data.text);
    else openNew();
  },
  apps: () => void (isOpen.value = true),
  name: ({name, title, copy}) => chooseName(short(name), short(title), Boolean(copy)),
  save: ({name, html}) => save(text(name), text(html)),
  publish: ({name, title, html}) => publish(short(name), short(title), text(html)),
  upload: ({image}) => (image instanceof Blob ? upload(image) : undefined),
  media: ({media, html, unsaved, lid}) =>
    allowMedia(Array.isArray(media) ? media.filter(isMedia) : [], text(html), Boolean(unsaved), Boolean(lid)),
};

export async function answer(ask: Ask): Promise<unknown> {
  if (!ask || !Object.hasOwn(answers, ask.kind) || !ask.data === (ask.kind !== 'apps')) return null;
  return (await answers[ask.kind](ask.data)) ?? null;
}
