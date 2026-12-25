// Reads the module of a node. Node files keep to a small module dialect (see
// docs/elements.md, rule 10), so a few patterns are enough: no parser needed.

const relativeImport = /^import\s*(?:\{([^}]*)\}\s*from\s*)?['"](\.{1,2}\/[^'"]+)['"];?[ \t]*$/gm;
const webImport = /^import\s+([^'"]+?)\s+from\s*['"](https:\/\/[^'"]+)['"];?[ \t]*$/gm;
const exportWord = /^export\s+(?=(?:async\s+)?(?:class|const|let|function)\b)/gm;
const exportName = /^export\s+(?:async\s+)?(?:class|const|let|function)\*?\s+([A-Za-z_$][\w$]*)/gm;

function resolvePath(from: string, specifier: string): string {
  const parts = from.split('/').slice(0, -1);
  for (const part of specifier.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  return parts.join('/');
}

interface Import {
  /** A path in this repository, or an https address. */
  from: string;
  web: boolean;
  /** What is taken from it, ready to follow `const`: "{a, b: c}", or "" for nothing. */
  take: string;
}
interface Unit {
  imports: Import[];
  exports: string[];
  /** The code without import lines (left empty, so line numbers hold) and export words. */
  body: string;
}

/** "{a, b as c}", "thing" or "* as all", as what to destructure from the module. */
function takeFrom(clause: string): string {
  const named = clause.match(/\{([^}]*)\}/)?.[1];
  const rest = clause.replace(/,?\s*\{[^}]*\}/, '').trim();
  if (rest.startsWith('*')) return rest.replace(/^\*\s*as\s+/, '');
  const names = (named ?? '')
    .split(',')
    .map((name) => name.trim().replace(/\s+as\s+/, ': '))
    .filter(Boolean);
  if (rest) names.unshift(`default: ${rest}`);
  return names.length ? `{${names.join(', ')}}` : '';
}

export function readUnit(path: string, source: string): Unit {
  const imports: Import[] = [
    ...[...source.matchAll(relativeImport)].map(([, names, specifier]) => ({
      from: resolvePath(path, specifier),
      web: false,
      take: takeFrom(`{${names ?? ''}}`),
    })),
    ...[...source.matchAll(webImport)].map(([, clause, from]) => ({from, web: true, take: takeFrom(clause)})),
  ];
  return {
    imports,
    exports: [...source.matchAll(exportName)].map((match) => match[1]),
    body: source.replace(relativeImport, '').replace(webImport, '').replace(exportWord, ''),
  };
}

/** Problems that would keep a module from being linked. */
export function lint(source: string): string[] {
  const code = readUnit('', source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')).body;
  const problems: string[] = [];
  if (/^\s*import\s*[\w{*'"]/m.test(code))
    problems.push('an import that is not `import {a} from "./relative.js"`');
  if (/^\s*export\b/m.test(code)) problems.push('an export that is not `export class|const|function`');
  if (/\bimport\s*\(/.test(code)) problems.push('a dynamic import()');
  if (/\bimport\.meta\b/.test(code)) problems.push('import.meta');
  if (/^await\b/m.test(code)) problems.push('a top-level await');
  if (/<\/script/i.test(source)) problems.push('the text "</script"');
  return problems;
}
