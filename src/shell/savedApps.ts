// Apps kept in this browser. New ones are HTML. Those from before 1.0 are JSON,
// read where Backbone kept them; saving one writes an HTML copy beside it.
import {signal} from '@preact/signals';
import {safeDecode} from '../util.ts';

export interface SavedApp {
  key: string;
  /** Kept by the old version, as JSON. */
  legacy?: boolean;
}

const prefix = 'meemoo.app.';
/** Backbone.localStorage: a list of ids here, each app under "LocalApps-<id>". */
const legacyList = 'LocalApps';

const legacyIds = () => (localStorage.getItem(legacyList) ?? '').split(',').filter(Boolean);

function legacyApps(): {id: string; key: string; text: string}[] {
  return legacyIds().flatMap((id) => {
    try {
      const {graph} = JSON.parse(localStorage.getItem(`${legacyList}-${id}`) ?? '');
      return [{id, key: safeDecode(graph.info.url || id), text: JSON.stringify(graph)}];
    } catch {
      // What can't be read stays in storage, unlisted
      return [];
    }
  });
}

function list(): SavedApp[] {
  const own = Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .map((key): SavedApp => ({key: key.slice(prefix.length)}));
  const taken = new Set(own.map((app) => app.key));
  const old = legacyApps()
    .filter(({key}) => !taken.has(key))
    .map(({key}) => ({key, legacy: true}));
  return [...own, ...old].sort((a, b) => a.key.localeCompare(b.key));
}
export const savedApps = signal<SavedApp[]>(list());

export const readApp = (key: string) =>
  localStorage.getItem(prefix + key) ?? legacyApps().findLast((app) => app.key === key)?.text ?? null;

/** Throws when the browser has no room left. */
export function writeApp(key: string, html: string) {
  localStorage.setItem(prefix + key, html);
  savedApps.value = list();
}

export function removeApp(key: string) {
  if (localStorage.getItem(prefix + key) !== null) localStorage.removeItem(prefix + key);
  else {
    const gone = legacyApps()
      .filter((app) => app.key === key)
      .map(({id}) => id);
    for (const id of gone) localStorage.removeItem(`${legacyList}-${id}`);
    localStorage.setItem(
      legacyList,
      legacyIds()
        .filter((id) => !gone.includes(id))
        .join(',')
    );
  }
  savedApps.value = list();
}
