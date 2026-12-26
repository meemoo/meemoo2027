// Starts the editor in its frame, once the shell has said with what.
import {startPrefs} from './host.ts';
import {ask, connect} from './shell.ts';

const start = await connect();
startPrefs(start.prefs, (key, value) => ask('pref', {key, value}));
const {open} = await import('./editor.tsx');
open(start);
