import {render} from 'preact';
import {effect} from '@preact/signals';
import '../themes/index.css';
import './keys.ts';
import {App} from './App.tsx';
import {route} from './router.ts';
import {doc, isDirty} from './state/document.ts';
import {panel} from './state/view.ts';
import {finishLogin} from './storage/github.ts';

render(<App />, document.getElementById('app')!);

if (finishLogin()) panel.value = 'app';
else if (!location.hash || location.hash === '#new') panel.value = 'library';
window.addEventListener('hashchange', route);
window.addEventListener('popstate', route);
route();

// Warn before losing work
effect(() => {
  const unsaved = isDirty.value && doc.value.nodes.length > 0;
  window.onbeforeunload = unsaved ? (event) => event.preventDefault() : null;
});

effect(() => {
  const {title} = doc.value.info;
  document.title = title && title !== 'Untitled' ? `Meemoo: ${title}` : 'Meemoo';
});
