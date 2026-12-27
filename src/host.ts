// What the page around the editor offers: all of this in the frame of its own shell,
// less when another page embeds it (`embed.ts`, which says so before the editor loads).
import type {Note} from './embed.ts';

export const can = {
  /** Keep, open and publish apps. Without it the document is shared, and always saved. */
  save: true,
  /** Open a second window: pop out, run as page. */
  popUp: true,
  download: true,
  /** Show other pages in nodes. */
  showPages: true,
};

/** Someone outside to write to, from the app menu. */
export const outside: {note: Note | null} = {note: null};

const values = new Map<string, string>();
let keep = (_key: string, _value: string): unknown => undefined;

/** Preferences. The shell keeps them; embedded, they last for the visit. */
export const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem(key: string, value: string) {
    if (values.get(key) === value) return;
    values.set(key, value);
    keep(key, value);
  },
};
export function startPrefs(saved: Record<string, string>, keeper: typeof keep) {
  for (const [key, value] of Object.entries(saved)) values.set(key, value);
  keep = keeper;
}
