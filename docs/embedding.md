# Embedding the editor

`src/embed.ts` puts the editor in a page of yours, for people who edit one app
together. You bring the shared document; nothing of Meemoo's shell is needed.

```ts
import {embed} from 'meemoo2027/src/embed.ts';

const editor = await embed({
  state, // the document: watch() and change()
  presence, // the others: watch() and set()
  media: {allowed: [], request: (media) => askSomeone(media)},
  note: {title: 'Ask for changes', hint: 'Add a slider…', send: async ({note, selected}) => {}},
  can: {popUp: false, download: true, showPages: false},
});
```

Only `state` is required. The types in `src/embed.ts` say the rest, and
`tests/embed/page.ts` is a small page that does it.

- **An app holds code.** Give the page an origin of its own, with nothing else on it, and
  put it in a frame. Say in `can` what the frame's sandbox allows.
- **The camera and microphone:** a browser remembers a yes for your whole origin. With
  `media`, an app that wants them calls `request`; ask someone, then load the page again
  with the answer in `allowed`.
- **It fills the page**, and there is one editor per page.
- **The build:** Meemoo's `vite.config.mjs` with an input of your own, and `public/` as the
  `publicDir`. Nodes, the code editor and the layout load when first used.

## What is shared

Everyone runs their own copy of the app; the document is shared, the running
state is not. A slider someone moves is part of the document, so it moves for
all. A button someone presses fires only in their own copy.

Changes merge field by field: one person can drag a node while another changes
its color. Undo takes back only your own steps. The code of a node is one field:
the last one to apply it wins.

## The document

A flat object, one key per thing, so that people who change different things
never meet. Anything that keeps such an object equal for everyone will do.

| Key                              | Value                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `node:<id>`                      | `{tag, x, y, w, h, lid?, order?, attrs: {name: "text"}, group?}`                                       |
| `wire:<id>`                      | `{from: {node, port}, to: {node, port}, color?}`; a loose end is `{x, y}`                              |
| `group:<id>`                     | `{label, collapsed, lid?, style?, w?, h?, kind?, order?, ports: [{side, node, port, label?}], group?}` |
| `code:<tag>`                     | the module of a node written in this app, for a tag like `my-circle`                                   |
| `info:title`, `info:description` | text                                                                                                   |
| `info:style`                     | the app's own CSS, for its lid                                                                         |

- `lid: false` keeps something off the lid of its group or the app: it runs out of sight. A
  `style` is CSS for the lid of that group.
- A group with a `kind`, a tag like `my-camera`, defines that element and doesn't show itself. Nodes
  with that tag are uses of it; its `ports`, by `label` or `port`, are theirs. Ids of what is in it
  start with the tag: `node:my-camera/start`.
- Tags are the file names in `elements/nodes/`; each file declares its ports.
  Attribute names are kebab-case (`translate-x`), port names in wires are not
  (`translateX`).
- `x`, `y` place the content. Inputs and outputs stack above it, about 18 px each; below is room for the screw, 28 px.
- `order` is the place in the list, which some people look at instead of the canvas: any
  number, lowest first. Without one a node goes to the end.
- How to write a node: `elements.md`. A `code:` module imports built-in ones
  as `'./mm-image-circle.js'` or `'../lib/image.js'`.

## For scripts

What `embed` answers tells what is on this person's screen: `values(id)`,
`picture(id)` (a data: URL), `problems()`, `selected()`, `html()`, `await page()` (the
stand-alone page), `await tidy()` and `open(html)`, both for everyone.
