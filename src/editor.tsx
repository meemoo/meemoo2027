import {render} from 'preact';
import {effect} from '@preact/signals';
import '../themes/index.css';
import './keys.ts';
import {App} from './App.tsx';
import type {Media, Start} from './bridge.ts';
import {embedImages} from './export/embed.ts';
import {toHtml} from './model/html.ts';
import {guardMedia} from './media.ts';
import {ask, onTell} from './shell.ts';
import {doc, isDirty, markUnsaved} from './state/document.ts';
import {isArranging, lidOn, panel, say, setLid} from './state/view.ts';
import {insertAsGroup, openApp} from './storage/apps.ts';
import {addInView, addressToNode} from './view/addNode.ts';

/** Everything that is asked for at once is one question. */
let wanted: Media[] = [];
function requestMedia(media: Media[]) {
  if (!wanted.length)
    setTimeout(async () => {
      // The app opens again as it is then, and is not arranged a second time
      while (isArranging.peek()) await new Promise((done) => setTimeout(done, 50));
      const html = toHtml(await embedImages(doc.peek()));
      const media = [...new Set(wanted)];
      wanted = [];
      ask('media', {media, html, unsaved: isDirty.peek(), lid: lidOn.peek()});
    }, 300);
  wanted.push(...media);
}

export function open({text, parent, unsaved, lid, media}: Start) {
  guardMedia(media, requestMedia);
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
    ask('state', {title: info.title, unsaved: isDirty.value && nodes.length > 0});
  });
}
