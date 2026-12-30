// The page at app.meemoo.org: the login, the saved apps and the address. The
// editor, and with it every app, runs in a frame on another origin; see
// "Security" in docs/architecture.md.
import {render} from 'preact';
import {effect} from '@preact/signals';
import '../../themes/index.css';
import {answer} from './answers.ts';
import {Dialog, isOpen} from './Dialog.tsx';
import {answerWith, app, said, say} from './frame.ts';
import {finishLogin} from './github.ts';
import {applyTheme} from './prefs.ts';
import {route} from './router.ts';

applyTheme();
const login = finishLogin();
isOpen.value = login === 'done';
const root = document.createElement('div');
document.body.append(root);
render(<Dialog />, root);
window.addEventListener('hashchange', route);
window.addEventListener('popstate', route);
answerWith(answer);
route().finally(() => {
  if (login !== 'refused') return;
  // Not instead of why the app did not open
  say([said, 'A login was refused: it was not asked for in this window'].filter(Boolean).join('. '));
});

// Warn before losing work
effect(() => {
  window.onbeforeunload = app.value.unsaved ? (event) => event.preventDefault() : null;
});
effect(() => {
  const {title} = app.value;
  document.title = title && title !== 'Untitled' ? `Meemoo: ${title}` : 'Meemoo';
});
