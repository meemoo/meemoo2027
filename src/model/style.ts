// The CSS of an app and of its boxes. Each is for one lid: the app's rules its
// whole page, a box's stays inside that box.

/** In a file: kept to the element that the <style> is in. */
export const inScope = (css: string) => `@scope {\n${css.trim()}\n}`;
export const outOfScope = (text: string) =>
  text.match(/^\s*@scope\s*\{([\s\S]*)\}\s*$/)?.[1].trim() ?? text.trim();

/** Every selector in a sheet, however deep, as `change` has it; null leaves the rule out. */
function withSelectors(css: string, change: (selector: string) => string | null): string {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  const visit = (parent: {cssRules: CSSRuleList; deleteRule(index: number): void}) => {
    for (let i = parent.cssRules.length - 1; i >= 0; i--) {
      const rule = parent.cssRules[i];
      if ('selectorText' in rule) {
        const next = change((rule as CSSStyleRule).selectorText);
        if (next === null) parent.deleteRule(i);
        else (rule as CSSStyleRule).selectorText = next;
      } else if ('cssRules' in rule) visit(rule as CSSGroupingRule);
    }
  };
  visit(sheet);
  return [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
}

const named = (names: string) => new RegExp(`(^|[\\s,>+~(])(?:${names})(?![\\w-])`, 'g');

/** For a lid in the editor, `root`: only that, whatever the CSS says. An app's page is its lid there. */
export const cssFor = (css: string, root: string) =>
  `@scope (${root}) {\n${withSelectors(css, (selector) =>
    selector.replace(named('html\\s*>?\\s*body|html|body|:root'), '$1:scope')
  )}\n}`;

/** An app's CSS for when the app becomes a box in another: its <mm-graph> is that box, and there is no page. */
export const boxed = (css: string) =>
  css.trim() &&
  withSelectors(css, (selector) =>
    named('html|body|:root').test(selector) ? null : selector.replace(named('mm-graph'), '$1:scope')
  ) + '\n';

/** Follows nodes that got another id. */
export const renameIn = (css: string, rename: (id: string) => string) =>
  css.replace(/#([\p{L}_][\p{L}\p{N}_-]*)/gu, (_, id: string) => '#' + rename(id));
