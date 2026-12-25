// Where the editor runs. In a sandboxed frame (the Pi Roam widget) it has an
// origin of its own: no storage, camera, downloads, pop-ups or frames, but also
// nothing worth stealing, so code from other people may run right away.
export const isWidget = import.meta.env.MODE === 'widget';

function realStorage(): Storage | null {
  try {
    localStorage.getItem('meemoo');
    return localStorage;
  } catch {
    return null;
  }
}

/** localStorage, or a stand-in for this visit where there is none. */
export const storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & {keys(): string[]} = (() => {
  const real = realStorage();
  if (real) {
    return {
      getItem: (key) => real.getItem(key),
      setItem: (key, value) => real.setItem(key, value),
      removeItem: (key) => real.removeItem(key),
      keys: () => Object.keys(real),
    };
  }
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
    keys: () => [...values.keys()],
  };
})();
