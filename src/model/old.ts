// What was an element of its own once and is a box of the library now. Apps that
// have the old one get the new one when they open.

type Attributes = Record<string, string>;
interface Element {
  tag: string;
  attrs: Attributes;
}
const renewed: Record<string, (attrs: Attributes) => Element> = {
  // Its size is a choice in the menu now. A wire to its width or height still sets that, from
  // the first value that comes after the menu's own
  'mm-image-cam': ({width = '500', height = '500', ...attrs}) => ({
    tag: 'mm-camera',
    attrs: {resolution: `${width}x${height}`, ...attrs},
  }),
  'mm-variable-animation': (attrs) => ({tag: 'mm-animation', attrs}),
};
export const renew = (tag: string, attrs: Attributes): Element => renewed[tag]?.(attrs) ?? {tag, attrs};
