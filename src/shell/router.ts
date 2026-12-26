import {examples} from '../examples/index.ts';
import {isFirst, refuse, requested, settle} from './address.ts';
import {mayReplace, openApp} from './apps.ts';
import {say} from './frame.ts';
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
  openApp({text: ''});
  if (kind === 'local') say(`“${name}” is not saved in this browser`);
}
