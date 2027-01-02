// Joins element modules into one script for a stand-alone page: sort, wrap,
// rename nothing. The result reads like the source, because in Meemoo
// view-source matters.
import {readUnit} from '../model/unit.ts';

/**
 * @param entries paths of the modules to run, in order
 * @param read returns the source of a path
 */
export async function link(
  entries: string[],
  read: (path: string, by?: string) => string | Promise<string>
): Promise<string> {
  const chunks: string[] = [];
  const web: string[] = [];
  const names = new Map<string, string>();
  const visit = async (path: string, by?: string) => {
    if (names.has(path)) return;
    const base = path.replace(/^.*\/(?=[^/]+$)/, '').replace(/\.js$/, '');
    const variable = '$' + base.replace(/\W/g, '_');
    const unique = [...names.values()].includes(variable) ? `${variable}_${names.size}` : variable;
    names.set(path, unique);
    const {imports, exports, body} = readUnit(path, await read(path, by));
    for (const {from, web: isWeb} of imports) {
      if (!isWeb) await visit(from, path);
      else if (!names.has(from)) {
        names.set(from, `$web_${web.length + 1}`);
        web.push(`import * as ${names.get(from)} from '${from}';`);
      }
    }
    const header = imports
      .filter(({take}) => take)
      .map(({take, from}) => `const ${take} = ${names.get(from)};\n`)
      .join('');
    chunks.push(
      `// --- ${path}\nconst ${unique} = (() => {\n${header}${body.trim()}\nreturn {${exports.join(', ')}};\n})();`
    );
  };
  for (const entry of entries) await visit(entry);
  return [...(web.length ? [web.join('\n')] : []), ...chunks].join('\n\n') + '\n';
}
