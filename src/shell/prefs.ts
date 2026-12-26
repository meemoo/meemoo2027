// How someone likes the editor. The frame may set these, so they are few and short.
const names = ['meemoo.theme', 'meemoo.mode', 'meemoo.autolayout'];

export const readPrefs = () =>
  Object.fromEntries(
    names.flatMap((name) => [[name, localStorage.getItem(name)]]).filter(([, v]) => v)
  ) as Record<string, string>;

export function setPref(name: string, value: string) {
  if (!names.includes(name) || !/^[\w-]{1,40}$/.test(value)) return;
  localStorage.setItem(name, value);
  applyTheme();
}
/** The shell's own dialog looks like the editor. */
export const applyTheme = () =>
  (document.documentElement.dataset.theme = localStorage.getItem('meemoo.theme') ?? 'meemoo-2012');
