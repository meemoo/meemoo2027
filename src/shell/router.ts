import {examples} from '../examples/index.ts';
import {isFirst, refuse, requested, settle} from './address.ts';
import {mayReplace, openApp, openNew, openText} from './apps.ts';
import {say} from './frame.ts';
import {fromPage} from './fromPage.ts';
import {openGist} from './github.ts';
import {readApp} from './savedApps.ts';

/** Opens what the address asks for. */
export async function route() {
  const request = requested();
  if (!request) return;
  if (!isFirst() && !mayReplace()) return refuse();
  settle();
  const {kind, name} = request;
  if (kind === 'example') {
    const example = examples.find((item) => item.key === name);
    if (example) return openApp({text: await example.read()});
  }
  if (kind === 'local') {
    const text = readApp(name);
    if (text !== null) return openApp({text}, {kind: 'local', key: name});
  }
  if (kind === 'gist') return openGist(name);
  if (kind === 'page') {
    const text = await fromPage();
    if (text !== null) return openText(text, true);
    openNew();
    return say('The page with this app is gone, or didn’t answer');
  }
  openApp({text: ''});
  if (kind === 'local') say(`“${name}” is not saved in this browser`);
}
