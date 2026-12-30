// The editor in another page; `embed.ts` loads this once it has said what that page can do.
import {render} from 'preact';
import '../themes/index.css';
import './keys.ts';
import {App} from './App.tsx';
import {sharePresence, type Presence} from './collab/people.ts';
import {notShown, share, type SharedState} from './collab/share.ts';
import {examples} from './examples/index.ts';
import {standalone} from './export/standalone.ts';
import {tidy} from './layout/tidy.ts';
import {toHtml} from './model/html.ts';
import {openText} from './model/open.ts';
import {elementOf} from './runtime/elements.ts';
import {check} from './runtime/check.ts';
import {doc, edit} from './state/document.ts';
import {hasDrafts} from './state/drafts.ts';
import {panel, selection, setLid} from './state/view.ts';
import {mayReplace, openApp} from './storage/apps.ts';

export function start(state: SharedState, presence?: Presence) {
  // The themes know it by this name
  const root = document.createElement('div');
  root.id = 'app';
  document.body.append(root);
  render(<App />, root);
  share(state);
  if (presence) sharePresence(presence);
  // The document is shared and always saved; what waits in the source panel is only here
  window.addEventListener('beforeunload', (event) => hasDrafts.peek() && event.preventDefault());
  window.addEventListener('hashchange', async () => {
    const example = examples.find(({key}) => location.hash === `#example/${key}`);
    if (example && mayReplace()) openApp(await example.read());
  });
  // Room for the canvas first: it may be a narrow part of a page
  panel.value = null;

  return {
    /** The app as markup, or as a whole page that runs by itself. */
    html: () => toHtml(doc.peek()),
    page: () => standalone(doc.peek()),
    /** Replaces the app, for everyone. */
    open: (html: string) => edit(() => openText(html)),
    tidy: () => tidy(),
    /** Shows the app as it looks, or how it is wired. */
    lid: (on: boolean) => setLid(on),
    selected: () => [...selection.peek()],
    /** The values a node has now, as this person sees them; images as their size. */
    values: (id: string) =>
      Object.fromEntries(
        Object.entries(elementOf(id)?.values ?? {}).map(([name, value]) => [
          name,
          value instanceof HTMLElement ? `<${value.localName}>` : value,
        ])
      ),
    /** What a node draws, as a data: URL. */
    picture: (id: string) => elementOf(id)?.canvas?.toDataURL('image/png'),
    /** What is wrong, by the key it has in the document: code, tags, attributes, ports, CSS. */
    problems: () => check(notShown()),
  };
}
