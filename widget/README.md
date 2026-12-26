# Meemoo as a Pi Roam widget

The whole editor in one HTML file, for people and agents to build an app
together. The document lives in the widget's state, so everyone sees every
change as it happens; pointers and selections go through its presence.

It is the same code as the web app (`src/`, `elements/`, `themes/`). Only the
start (`widget/main.tsx`), the build (`scripts/widget.ts`) and a few choices in
`src/host.ts` differ, which is why it is a folder here and not a project of its
own. It is a widget and not a plugin because it needs nothing from Pi but shared
state, and because a widget's sandbox is the right place to run code that
people write into nodes.

```sh
npm run widget                       # dist-widget/meemoo.html, at most 2 MiB
npx playwright test tests/widget     # two people, in Pi Roam's sandbox
```

An agent makes it with `pi__html_widgets__widget__make`, or a person with
**+ New → Widget** by pasting the file.

## What is shared

Everyone runs their own copy of the app; the document is shared, the running
state is not. A slider someone moves is part of the document, so it moves for
all. A button someone presses fires only in their own copy.

Changes merge field by field: one person can drag a node while another changes
its color. Undo takes back only your own steps. The code of a node is one field:
the last one to apply it wins.

The sandbox has no camera, microphone, downloads, second windows or pages in
frames. ELK (tidy) is loaded from jsdelivr.net.

## For agents

Read with `state`, write with `change_state`. One key per thing, at the top level:

| Key                              | Value                                                                     |
| -------------------------------- | ------------------------------------------------------------------------- |
| `node:<id>`                      | `{tag, x, y, w, h, order?, attrs: {name: "text"}, group?}`                |
| `wire:<id>`                      | `{from: {node, port}, to: {node, port}, color?}`; a loose end is `{x, y}` |
| `group:<id>`                     | `{label, collapsed, order?, ports: [{side, node, port, label?}], group?}` |
| `code:<tag>`                     | the module of a node written in this app, for a tag like `my-circle`      |
| `info:title`, `info:description` | text                                                                      |

```js
await tools.pi__html_widgets__widget__change_state({
  widget,
  ops: [
    [
      's',
      ['node:size'],
      {tag: 'mm-ui-hslider', x: 100, y: 200, w: 220, h: 50, attrs: {max: '100', value: '40'}},
    ],
    ['s', ['node:dot'], {tag: 'mm-image-circle', x: 460, y: 260, w: 200, h: 200, attrs: {fill: 'tomato'}}],
    ['s', ['wire:size-dot'], {from: {node: 'size', port: 'value'}, to: {node: 'dot', port: 'r'}}],
  ],
});
// Change one field, not the whole node: someone may be moving it
await tools.pi__html_widgets__widget__change_state({
  widget,
  ops: [['s', ['node:dot', 'attrs', 'fill'], 'gold']],
});
```

- Tags are the file names in `elements/nodes/`; each file declares its ports.
  Attribute names are kebab-case (`translate-x`), port names in wires are not
  (`translateX`).
- `x`, `y` place the content. Inputs stack above it, about 18 px each, outputs below.
- `order` is the place in the list, which some people look at instead of the canvas: any
  number, lowest first. Without one a node goes to the end.
- How to write a node: `docs/elements.md`. A `code:` module imports built-in ones
  as `'./mm-image-circle.js'` or `'../lib/image.js'`.
- A person's request arrives as `<widget-send>` with `{note, selected: [ids]}`.

With `run` in a frame someone has open, `meemoo` tells what is on their screen:
`meemoo.values(id)`, `meemoo.picture(id)` (a data: URL), `meemoo.problems()`,
`meemoo.selected()`, `meemoo.html()`, `await meemoo.page()` (the stand-alone page),
`await meemoo.tidy()`.
