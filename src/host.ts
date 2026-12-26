// Where the editor runs: in the frame of its own shell, or as a Pi Roam widget,
// which has no camera, downloads, pop-ups or frames. Neither has storage.
export const isWidget = import.meta.env.MODE === 'widget';

const values = new Map<string, string>();
let keep = (_key: string, _value: string): unknown => undefined;

/** Preferences. The shell keeps them; a widget has them for the visit. */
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
