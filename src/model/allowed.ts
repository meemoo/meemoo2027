// What an app may put into the page. Apps come from anyone, by HTML, by JSON of
// 2012 and from the shared state of a widget; all three go through here.

const controls = ['button', 'input', 'select', 'textarea'];

/** Custom elements, and the plain controls that can be wired. */
export const isTag = (tag: unknown): tag is string =>
  typeof tag === 'string' && (controls.includes(tag) || /^[a-z]\w*(-\w+)+$/.test(tag));

/** Tags a node written in an app may have. */
export const isOwnTag = (tag: string) => isTag(tag) && tag.includes('-') && !tag.startsWith('mm-');

/** No inline handlers, no form that leads elsewhere, and nothing the editor sets itself. */
const isAttribute = (name: string) =>
  /^[a-z][\w.-]*$/i.test(name) && !/^(on|form)|^(id|style|class|srcdoc|data-at|data-size)$/i.test(name);

export const allowedAttributes = (attrs: Record<string, string>) =>
  Object.fromEntries(Object.entries(attrs).filter(([name]) => isAttribute(name)));
