import {examples} from '../examples/index.ts';
import {isFirst, refuse, requested, settle} from './address.ts';
import {mayReplace, openApp, openNew, openText, takeTurn} from './apps.ts';
import {say} from './frame.ts';
import {fromPage} from './fromPage.ts';
import {openUrl} from './fromUrl.ts';
import {openGist} from './github.ts';
import {readApp} from './savedApps.ts';

/** A click on a link to an app opens it here, without loading the page again. */
export function follow(event: MouseEvent) {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element).closest<HTMLAnchorElement>('.apps a');
  if (!link) return;
  event.preventDefault();
  if (link.href !== location.href) history.pushState(null, '', link.href);
  route();
}

/** Opens what the address asks for. */
export async function route() {
  const request = requested();
  if (!request) return;
  if (!isFirst() && !mayReplace()) return refuse();
  settle();
  const isLast = takeTurn();
  const {kind, name} = request;
  if (kind === 'example') {
    const example = examples.find((item) => item.key === name);
    if (example) {
      const text = await example.read();
      if (!isLast()) return;
      // One with a look of its own shows that first; its wiring is under it
      return openApp({text, lid: /^<mm-graph[^>]*>\s*<style>/.test(text)});
    }
  }
  if (kind === 'local') {
    const text = readApp(name);
    if (text !== null) return openApp({text}, {kind: 'local', key: name});
  }
  if (kind === 'gist') return openGist(name, true);
  if (kind === 'view-source') return openUrl(name);
  if (kind === 'page') {
    const text = await fromPage();
    if (!isLast()) return;
    if (text !== null) return openText(text, true);
    openNew();
    return say('The page with this app is gone, or didn’t answer');
  }
  openApp({text: ''});
  if (kind === 'local') say(`“${name}” is not saved in this browser`);
}
