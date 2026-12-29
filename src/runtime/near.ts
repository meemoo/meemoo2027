/** How many letters differ; two that changed places are one mistake. */
function distance(a: string, b: string): number {
  let above: number[] = [];
  let row = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        next[j] = Math.min(next[j], above[j - 2] + 1);
    }
    [above, row] = [row, next];
  }
  return row[b.length];
}
const plain = (name: string) => name.toLowerCase().replace(/-/g, '');

/** ": did you mean …?" if one of these is close, else nothing. */
export function near(name: string, among: Iterable<string>): string {
  let [best, least] = ['', Math.max(1, Math.floor(name.length / 4)) + 1];
  for (const other of among) {
    if (Math.abs(other.length - name.length) > least + 2) continue;
    const far = distance(plain(name), plain(other));
    if (far < least) [best, least] = [other, far];
  }
  return best && `: did you mean "${best}"?`;
}
