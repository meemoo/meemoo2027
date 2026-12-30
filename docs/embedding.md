# Embedding the editor

The editor in a page of yours, for people who edit one app together. You bring the
shared document; nothing of Meemoo's shell is needed. There are two ways:

- **In a frame:** `https://run.meemoo.org/embed.html`, or that file of a build you host. Your
  page talks to it by messages. Nothing to build.
- **In a build of your own:** `src/embed.ts`, which that page uses too.

## In a frame

Give the frame the rights you want apps to have, and no more. Put it in a shadow root if there
may be two on a page: all of them are on one origin, and can reach each other through
`window.frames`.

```html
<iframe
  src="https://run.meemoo.org/embed.html"
  sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-downloads"
  allow="fullscreen; clipboard-write; autoplay"
></iframe>
```

Every message, both ways, is an object with `meemoo: 'embed'` and a `kind`. The types are in
`src/around.ts`, and `tests/embed/host.ts` is a small page that does all of it.

| The frame says | With                 | Your page                                                                           |
| -------------- | -------------------- | ----------------------------------------------------------------------------------- |
| `ready`        | `version` (now 1)    | answers with `start`, `state` and `people`. It comes again if the frame loads again |
| `change`       | `id`, `ops`          | applies all `ops` or none, and answers with `done`                                  |
| `presence`     | `value`              | passes it to the others, in `people`                                                |
| `note`         | `id, note, selected` | takes it to whoever that is for, and answers with `done`                            |
| `media`        | `media`              | asks the person, see below                                                          |
| `answer`       | `id, value, error`   | has what `run` came to                                                              |

| Your page says | With                    |                                                                                                                                                      |
| -------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start`        | `media`, `note`, `can`  | once, all optional: what the app may use already; `{title, hint}` of a box to write to you; `{popUp, download, showPages}`, what your sandbox allows |
| `state`        | `value`, `revision`     | the whole document, now and after every change. `revision` goes up with each                                                                         |
| `done`         | `id, revision`, `error` | of a change, the first `revision` that has it. With an `error` it is taken back                                                                      |
| `people`       | `people`                | everyone here: `{frame, name, me, visible, value}`                                                                                                   |
| `run`          | `id`, `code`            | the body of an async function that runs in there, with `meemoo` as [below](#for-scripts)                                                             |

An op is `{path: ['node:dot', 'attrs', 'fill'], value: 'gold'}`, or without a `value` removes what is
there. If something on the way to it is gone, refuse the change.

- **Take every message as a stranger's.** The code of an app runs in there, and can send all of
  these. Check `event.source` and `event.origin`, check what is in it, and give your messages that
  origin as their target: an app can lead its frame elsewhere.
- **The camera and microphone:** a browser remembers a yes for a whole site, so ask for each app
  yourself. After a yes load the frame again with `allow="camera"` and say so in `start`.
- **Typed code that is not applied** is only in the frame. Leaving your page or loading the frame
  again then asks, if its sandbox has `allow-modals`; taking the frame away does not.
- **It may not load.** No `ready` means that there is no editor.
- **Hosting it yourself:** it only runs on an origin where apps run, those in `src/origins.ts` (for
  yours: `VITE_SHELL_ORIGIN` and `VITE_RUN_ORIGIN` in `.env.local`), or in a sandbox without
  `allow-same-origin`, and then without a camera.

## In a build of your own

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

Only `state` is required. The types in `src/embed.ts` say the rest.

- **An app holds code.** Give the page an origin of its own, with nothing else on it, and
  put it in a frame. Say in `can` what the frame's sandbox allows.
- **The camera and microphone:** with `media`, an app that wants them calls `request`; ask
  someone, then load the page again with the answer in `allowed`.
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
| `wire:<id>`                      | `{from: {node, port}, to: {node, port}, color?, order?}`; a loose end is `{x, y}`                      |
| `group:<id>`                     | `{label, collapsed, lid?, style?, w?, h?, kind?, order?, ports: [{side, node, port, label?}], group?}` |
| `code:<tag>`                     | the module of a node written in this app, for a tag like `my-circle`                                   |
| `info:title`, `info:description` | text                                                                                                   |
| `info:style`                     | the app's own CSS, for its lid                                                                         |

- `lid: false` keeps something off the lid of its group or the app: it runs out of sight. A
  `style` is CSS for the lid of that group.
- On the lid things are a column in list order until that CSS says otherwise: "Lids" in
  `architecture.md`. `src/examples/quartet.html` and `stop-motion.html` have one.
- An app shows a screw at a corner of its lid, which takes that off. With a node `mm-viewsource`
  on the lid it is there instead, for your CSS to place.
- A group with a `kind`, a tag like `my-camera`, defines that element and doesn't show itself. Nodes
  with that tag are uses of it; its `ports`, by `label` or `port`, are theirs. Ids of what is in it
  start with the tag: `node:my-camera/start`.
- Tags are the file names in `elements/nodes/`; each file declares its ports.
  Attribute names are kebab-case (`translate-x`), port names in wires are not
  (`translateX`).
- `x`, `y` place the content. Inputs and outputs stack above it, about 18 px each; below is room for the screw, 28 px.
- `order` is the place in the list, which some people look at instead of the canvas: any
  number, lowest first. Without one a node goes to the end.
- The `order` of a wire is about its port: of several wires from one output the lowest hears a value
  first, and of several into one input the highest has the last word when the app opens. Without
  one they go by name, `wire:2` before `wire:10`, behind those that have one.
- How to write a node: `elements.md`. A `code:` module imports built-in ones
  as `'./mm-image-circle.js'` or `'../lib/image.js'`.

## For scripts

What `embed` answers tells what is on this person's screen: `values(id)`,
`lid(true)` (the app as it looks; `false` for its wiring), `picture(id)` (a data: URL), `await problems()`, `selected()`, `html()`, `await page()` (the
stand-alone page), `await tidy()` and `open(html)`, both for everyone.

`problems()` is for who can't see it. It has, by key of the document, a `message` about what leads
nowhere: a tag, attribute, node or port that isn't there, code that doesn't load, CSS that this browser
skips. Nothing is refused for it, as a half-built app has some of that too.
