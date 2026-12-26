// The editor as a Pi Roam widget: the same app, with the document in
// `pi.state` and people's pointers in `pi.presence`. See widget/README.md.
import {render} from 'preact';
import '../themes/index.css';
import '../src/keys.ts';
import {App} from '../src/App.tsx';
import {sharePresence} from '../src/collab/people.ts';
import {share} from '../src/collab/share.ts';
import {standalone} from '../src/export/standalone.ts';
import {tidy} from '../src/layout/tidy.ts';
import {toHtml} from '../src/model/html.ts';
import {openText} from '../src/model/open.ts';
import {examples} from '../src/examples/index.ts';
import {mayReplace, openApp} from '../src/storage/apps.ts';
import {elementOf} from '../src/runtime/elements.ts';
import {problems} from '../src/runtime/own.ts';
import {doc, edit} from '../src/state/document.ts';
import {panel, selection} from '../src/state/view.ts';

const root = document.createElement('div');
root.id = 'app';
document.body.append(root);
render(<App />, root);
share(pi.state);
sharePresence(pi.presence);
window.addEventListener('hashchange', async () => {
  const example = examples.find(({key}) => location.hash === `#example/${key}`);
  if (example && mayReplace()) openApp(await example.read());
});
// Room for the canvas first: a widget often opens in a narrow pane
panel.value = null;

/** For agents, through the widget's `run` tool: what one person has on screen. */
Object.assign(globalThis, {
  meemoo: {
    /** The app as markup, or as a whole page that runs by itself. */
    html: () => toHtml(doc.peek()),
    page: () => standalone(doc.peek()),
    /** Replaces the app, for everyone. */
    open: (html: string) => edit(() => openText(html)),
    tidy: () => tidy(),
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
    problems: () => problems.peek(),
  },
});
