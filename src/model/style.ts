// The CSS of an app and of its boxes. Each is for one lid: the app's rules its
// whole page, a box's stays inside that box.

/** In a file: kept to the element that the <style> is in. */
export const inScope = (css: string) => `@scope {\n${css.trim()}\n}`;
export const outOfScope = (text: string) =>
  text.match(/^\s*@scope\s*\{([\s\S]*)\}\s*$/)?.[1].trim() ?? text.trim();

const named = (names: string) => new RegExp(`(^|[\\s,>+~(])(?:${names})(?![\\w-])`, 'g');
const page = named('html\\s*>?\\s*body|html|body|:root');

/** The page of an app is its lid in the editor: what a rule says of that, it says of the scope. */
function pageIsScope(parent: {cssRules: CSSRuleList}) {
  for (const rule of parent.cssRules) {
    if ('selectorText' in rule) {
      const {selectorText: text} = rule as CSSStyleRule;
      const next = text.replace(page, '$1:scope');
      if (next !== text) (rule as CSSStyleRule).selectorText = next;
    }
    if ('cssRules' in rule) pageIsScope(rule as CSSGroupingRule);
  }
}

/**
 * Fills a <style> in the page: the CSS of a lid in the editor, for `root` only, whatever it says.
 * The browser reads it as it was written. Its own text of a rule lacks things, such as what a
 * border with a var() is.
 */
export function fillStyle(element: HTMLStyleElement, css: string, root: string, isPage: boolean) {
  const inRoot = (text: string) => (element.textContent = `@scope (${root}) {\n${text}\n}`);
  inRoot(css);
  if (element.sheet!.cssRules.length !== 1) {
    // A brace too many ended the scope: only what the browser makes of it by itself
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    inRoot([...sheet.cssRules].map((rule) => rule.cssText).join('\n'));
  }
  if (isPage) pageIsScope(element.sheet!);
}

/**
 * An app's CSS for when the app becomes a box in another: its <mm-graph> is that box. There is no
 * page in a box, so what it says of that says nothing.
 */
export const boxed = (css: string) => css.replace(named('mm-graph'), '$1:scope');

/** Follows nodes that got another id. */
export const renameIn = (css: string, rename: (id: string) => string) =>
  css.replace(/#([\p{L}_][\p{L}\p{N}_-]*)/gu, (_, id: string) => '#' + rename(id));
