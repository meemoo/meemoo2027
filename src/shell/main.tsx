// The page at app.meemoo.org: the login, the saved apps and the address. The
// editor, and with it every app, runs in a frame on another origin; see
// "Security" in docs/architecture.md.
import {render} from 'preact';
import {effect} from '@preact/signals';
import '../../themes/index.css';
import {answer} from './answers.ts';
import {Dialog, isOpen} from './Dialog.tsx';
import {answerWith, app} from './frame.ts';
import {finishLogin} from './github.ts';
import {applyTheme} from './prefs.ts';
import {route} from './router.ts';

// Whoever opened this window has no business here
window.opener = null;
applyTheme();
isOpen.value = finishLogin();
const root = document.createElement('div');
document.body.append(root);
render(<Dialog />, root);
window.addEventListener('hashchange', route);
window.addEventListener('popstate', route);
answerWith(answer);
route();

// Warn before losing work
effect(() => {
  window.onbeforeunload = app.value.unsaved ? (event) => event.preventDefault() : null;
});
effect(() => {
  const {title} = app.value;
  document.title = title && title !== 'Untitled' ? `Meemoo: ${title}` : 'Meemoo';
});
