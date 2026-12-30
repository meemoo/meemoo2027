import {render} from 'preact';
import {effect} from '@preact/signals';
import '../themes/index.css';
import './keys.ts';
import {App} from './App.tsx';
import {roomKey, type Media, type Start} from './bridge.ts';
import {guardMedia} from './media.ts';
import {ask, onTell} from './shell.ts';
import {doc, isDirty, markUnsaved} from './state/document.ts';
import {hasDrafts} from './state/drafts.ts';
import {panel, say, setLid} from './state/view.ts';
import {insertAsGroup, openApp} from './storage/apps.ts';
import {addInView, addressToNode} from './view/addNode.ts';

/** The camera and the microphone for this app: the shell asks a person, once for all that is wanted at once. */
let wanted: Media[] = [];
let answer: Promise<boolean> | null = null;
async function allow(media: Media[]) {
  wanted.push(...media);
  answer ??= new Promise((resolve) =>
    setTimeout(() => {
      const all = [...new Set(wanted)];
      wanted = [];
      answer = null;
      resolve(ask('media', {media: all}));
    }, 300)
  );
  const isAllowed = await answer;
  return isAllowed ? (window as unknown as Record<typeof roomKey, Window>)[roomKey] : null;
}

export function open({text, parent, unsaved, lid}: Start) {
  guardMedia(allow);
  if (text) openApp(text, parent);
  else panel.value = 'library';
  if (unsaved) markUnsaved();
  if (lid) setLid(true);
  render(<App />, document.getElementById('app')!);

  onTell((message) => {
    if ('say' in message) say(message.say);
    if ('insert' in message) insertAsGroup(message.insert, message.name);
    if ('image' in message) {
      const made = addressToNode(message.image);
      if (made) addInView(made.tag, made.attrs);
    }
  });
  effect(() => {
    const {info, nodes} = doc.value;
    ask('state', {title: info.title, unsaved: (isDirty.value && nodes.length > 0) || hasDrafts.value});
  });
}
