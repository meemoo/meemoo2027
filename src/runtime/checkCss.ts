// What a browser would skip in CSS without a word: it can't be read, or this browser doesn't know it.
import {near} from './near.ts';

/** Their insides are not properties of an element. */
const described =
  /^@(font-face|property|counter-style|font-palette-values|font-feature-values|page|view-transition)\b/;
/** For some browsers only, and meant to be. */
const vendor = /(^|[^\w-])-(webkit|moz|ms|o)-/;

export async function checkCss(css: string): Promise<string[]> {
  if (!css.trim()) return [];
  // That of the code editor, loaded when first used
  const {cssLanguage} = await import('@codemirror/lang-css');
  const found: string[] = [];
  const lineOf = (at: number) => css.slice(0, at).split('\n').length;
  const add = (at: number, message: string) => {
    const text = `line ${lineOf(at)}: ${message}`;
    if (!found.includes(text)) found.push(text);
  };
  const quote = (text: string) => `"${text.trim().replace(/\s+/g, ' ').slice(0, 60)}"`;
  const style = document.documentElement.style;
  const anywhere = document.createDocumentFragment();

  cssLanguage.parser.parse(css).iterate({
    enter(node) {
      const text = css.slice(node.from, node.to);
      if (node.type.isError) {
        const line = css.slice(css.lastIndexOf('\n', node.from - 1) + 1).split('\n')[0];
        add(node.from, `can't be read, near ${quote(text.trim() ? text : line)}`);
        return;
      }
      if (described.test(text)) return false;
      if (node.name === 'KeySelector') return false;
      if (node.name === 'RuleSet') {
        const selector = css.slice(node.from, node.node.getChild('Block')?.from ?? node.to).trim();
        if (vendor.test(selector) || /:-(webkit|moz|ms)-/.test(selector)) return;
        try {
          // In another rule it may start with a combinator
          anywhere.querySelector(selector.replace(/(^|,)\s*(?=[>+~])/g, '$1 & '));
        } catch {
          add(node.from, `${quote(selector)} is no selector this browser knows`);
        }
      }
      if (node.name !== 'Declaration') return;
      const colon = text.indexOf(':');
      const name = text.slice(0, colon).trim();
      const value = text
        .slice(colon + 1)
        .replace(/\/\*[^]*?\*\//g, ' ')
        .replace(/!\s*important\s*;?\s*$/i, '')
        .replace(/;\s*$/, '')
        .trim();
      if (colon < 0 || name.startsWith('-') || vendor.test(value)) return;
      if (CSS.supports(name, value)) return;
      if (name.toLowerCase() in style) add(node.from, `${quote(value)} is no value for ${name}`);
      else add(node.from, `there is no property ${quote(name)}${near(name, propertyNames())}`);
    },
  });
  return found;
}

const propertyNames = () => {
  const names: string[] = [];
  for (const name in document.documentElement.style)
    if (!/^(webkit|moz|css)/i.test(name))
      names.push(name.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()));
  return names;
};
