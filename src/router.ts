import {isFirst, refuse, requested, settle} from './address.ts';
import {examples} from './examples/index.ts';
import {emptyDoc} from './model/doc.ts';
import {say} from './state/view.ts';
import {mayReplace, openApp, openDoc} from './storage/apps.ts';
import {openGist} from './storage/github.ts';
import {readApp} from './storage/savedApps.ts';

/** Opens what the address asks for. */
export async function route() {
  const request = requested();
  if (!request) return;
  if (!isFirst() && !mayReplace()) return refuse();
  settle();
  const {kind, name} = request;
  if (kind === 'example') {
    const example = examples.find((item) => item.key === name);
    if (example) return void openApp(await example.read());
  }
  if (kind === 'local') {
    const text = readApp(name);
    if (text !== null) return void openApp(text, {kind: 'local', key: name});
    say(`“${name}” is not saved in this browser`);
  }
  if (kind === 'gist') return openGist(name);
  openDoc(emptyDoc());
}
