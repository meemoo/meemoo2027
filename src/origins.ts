// Apps run on an origin of their own, where there is nothing to steal: the shell,
// with the login and the saved apps, is on another. Both serve the same files.
// Hosts listed here have such a pair. Elsewhere the frame gets no origin at all,
// which is as safe, but browsers then refuse it the camera and microphone.
const pairs: Record<string, string> = {
  'https://2027.meemoo.org': 'https://run2027.meemoo.org',
  // One dev server, two names for it
  [`http://localhost:${location.port}`]: `http://127.0.0.1:${location.port}`,
};
// Your own pair, for a build you host yourself: set both in `.env.local`
const {VITE_SHELL_ORIGIN, VITE_RUN_ORIGIN} = import.meta.env;
if (VITE_SHELL_ORIGIN && VITE_RUN_ORIGIN) pairs[VITE_SHELL_ORIGIN] = VITE_RUN_ORIGIN;

/** Where apps run, for a shell at `shell`. */
export const runOriginOf = (shell: string): string | undefined => pairs[shell];
/**
 * Whether code of an app may run at an origin: one that is there for that, or none at all.
 * Anywhere else the shell may be, with the login and the saved apps.
 */
export const runsApps = (origin: string): boolean =>
  origin === 'null' || Object.values(pairs).includes(origin);
/** The shell that belongs to an origin where apps run. */
export const shellOriginOf = (run: string): string | undefined =>
  Object.keys(pairs).find((shell) => pairs[shell] === run);
