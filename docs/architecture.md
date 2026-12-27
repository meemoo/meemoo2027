# Architecture

```mermaid
flowchart LR
  file["an app<br>.html, or .json from 2012"] -->|open| doc
  doc["document<br>src/model"] -->|signals| view["editor<br>src/view, src/panels"]
  view -->|edit| doc
  view -->|creates, sets attributes| live["live elements<br>elements/"]
  live -->|values, saved state| view
  doc -->|toHtml| file
  doc --> link["export<br>src/export"]
  elements["sources of elements/"] --> link
  link --> page["a page that runs by itself"]
  page -->|open| doc
```

## Where things are

| Folder                                       | Holds                                                                                                              | Rule                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| `elements/`                                  | the runtime: nodes, wires, and what they share                                                                     | no dependencies, never imports from `src/`  |
| `src/model/`                                 | the document, its file formats, and functions over it                                                              | pure: no signals, no page                   |
| `src/state/`                                 | `document.ts` (the document and its history), `view.ts` (what one person looks at), `commands.ts` (what people do) | the only place where the document changes   |
| `src/runtime/`                               | live elements of the open app, their modules, code written in the app, and whose code may run                      | the document never depends on it            |
| `src/view/`                                  | the canvas: a component or a family of gestures per file                                                           | positions come from `geometry.ts`           |
| `src/panels/`                                | the panels beside it                                                                                               |                                             |
| `src/layout/`                                | `elk.ts` (document in, moves out), `tidy.ts` (when, and how it looks)                                              |                                             |
| `src/shell/`                                 | the page around the editor: login, saved apps, GitHub, Imgur, address                                              | never imports the editor, nor parses an app |
| `src/export/`, `src/storage/`, `src/collab/` | saved pages; opening and saving through the shell; editing together                                                |                                             |
| `themes/`                                    | structure in `base/`, one folder per theme                                                                         | cascade layers, see `index.css`             |
| `src/embed.ts`                               | the editor in someone else's page                                                                                  | the only file others import                 |

## One runtime

The editor does not simulate an app; it hosts it. On the canvas are real
`<mm-*>` elements in a real `<mm-graph>`, joined by real `<mm-wire>` elements. A
saved page has the same markup and the same modules. What works while you edit
works when you share it, because there is no second implementation.

- `elements/mm-element.js`: base class. A node declares ports; the class makes
  attributes, properties, methods and events of them.
- `elements/mm-graph.js`: `<mm-graph>`, `<mm-group>`, `<mm-wire>`. A wire finds
  its ends by id, waits for what is missing, and defers when it meets itself (a
  feedback loop).
- `elements/lib/ports.js`: reads the ports of our nodes, of plain HTML controls,
  and of other custom elements with a manifest, such as meemoo-elements.

The wiring contract is that of meemoo-elements v1: `from`/`out`/`to`/`in`; signals,
messages and state; pending wires are valid. Added here: `retain` on outputs, so a
new wire is greeted with the current value, and the wire as an argument to
handlers, so a node can treat its wires separately (layers do).

## The document

`src/model/doc.ts` defines it: nodes, wires, groups, info. It is immutable, so undo
keeps old documents, and a drag is a function from the old document to the new one.
A wire's end is either `{node, port}` or a loose spot `{x, y}`. That small
union is all it takes for wires to be dropped on the canvas.

**HTML is the file format** (`src/model/html.ts`). It holds two arrangements, and
neither is CSS. The order of the markup is the list; `data-at="x,y"` and
`data-size="w,h"` are places on the canvas. What only the editor needs is in `data-*`
attributes too. JSON from 2012 is converted on opening (`src/model/json.ts`).

## List and canvas

One document, two ways to look at it. Which one is each person's own choice (`mode` in
`src/state/view.ts`), so it is never saved or shared; phones start with the list.

- `order` and `x`, `y` are separate fields of a node: rearranging one view leaves the
  other alone. `src/model/order.ts` has the functions. Only the item that moved gets a
  new number, between those of its neighbors, so that simultaneous moves merge.
- `src/view/list.ts` computes the boxes of the list as `geometry.ts` does those of the
  canvas. The page's elements stay where they are; only their coordinates change, so a
  camera runs on while you switch or reorder.
- The list scrolls natively. A finger scrolls from anywhere but a grip or a port's hole.
- Height is shared, width is not. Loose ends have a place on the canvas only; the list
  draws them beside their port.
- A saved page is a canvas where there is room, and a list, in the order of its markup,
  on a phone (`<mm-graph layout="canvas">`).

## Groups instead of subgraphs

A subgraph was a graph inside a node, with its own view, ids and ports kept in sync
by hand. A group is only a label on nodes in the same graph: collapsing it hides
its nodes and draws one box with the ports that cross its border. Nothing about the
data flow changes, so nothing can break. In a saved page a collapsed group is
hidden: show the controls, hide the machinery.

On opening an old app, a subgraph's nodes move into a collapsed group. Its input and
output nodes become relays, published on the group under their old labels.

## Geometry without measuring

`src/view/geometry.ts` computes every frame, port and wire end from the document and
the theme's metrics. That makes drags cheap, gives ELK true port positions, and
keeps the content of nodes in place when the theme changes.

## A node is one stack

Title, inputs, content, outputs, from top to bottom, in every theme. The document
stores where the _content_ is; the rest is stacked around it. In 2012 the ports
stuck out as tabs on both sides. As rows they have room for their values, and
there is one layout to compute instead of two. Apps of 2012 are laid out once
when they open, because their nodes are taller now.

## Changes are patches

`src/model/patch.ts` compares two documents field by field. Undo applies the
difference between two steps, backwards, to whatever the document is now. Drags
and layout do the same. Alone that makes no difference; with others it means that
your undo leaves their work alone.

## Nodes written in an app

`doc.sources` maps a tag, such as `my-circle`, to its module. In a saved app it is an
inert `<script type="text/mm-source" data-tag="my-circle">` inside `<mm-graph>`, so
it travels with every way an app is saved, copied or shared.

- **Imports.** The module counts as `elements/nodes/my-circle.js`, so it imports what a
  built-in node would: `./mm-image-circle.js`, `../lib/image.js`, or another node of
  the app. `https:` modules work too.
- **In the editor** (`src/runtime/own.ts`) the imports are answered with the modules
  that already run. A tag can be defined only once, so each version runs under a
  private name, `my-circle--3`; it replaces the one before only after it loaded.
- **In an exported page** the linker reads the app's sources next to the built-in
  files and follows the imports, so exactly the elements a node builds on come along.
  `https:` imports stay imports, and that page then needs the network.
- **Editing a built-in node** makes a copy for that one node.

## Together

`src/collab/` keeps the document equal to a flat shared object, one key per node,
wire and group. It is written against a small interface (`watch`, `change`), which the
page that embeds the editor provides; see `embedding.md`. Everyone runs their own copy
of the app: what is shared is the document, not the camera picture in it.

## Layout

`src/layout/tidy.ts` gives ELK (in a worker, loaded on first use) the boxes with
fixed ports, and expanded groups as nested graphs. "Tidy" is one undoable step.
"Keep tidy" reacts to changes of _structure_ (wires, nodes, sizes, groups), never
to moving a node, so it does not fight the person.

## Export

`src/export/link.ts` joins the modules an app uses into one readable script. It can be
small because node files keep to a small module dialect, which
`npm run check` enforces. No bundler runs in the browser, and view-source still
shows code someone can learn from.

## Themes

`themes/index.css` orders cascade layers: the elements' own styles, the structure, the
theme's controls, the theme's editor, the list. A later layer wins whatever its selectors, so no
theme needs to outbid another rule. The class `plain` keeps a button or field that has
a look of its own, such as a port, out of the theme's controls.

An element's styles are in the lowest layer, also in exported pages. Any page that uses
the elements can restyle them with a simple selector.

## Security

Apps come from anyone and hold code, and someone's browser holds a GitHub token and
their saved apps. So they never meet: apps run on an origin of their own.

```
app.meemoo.org   index.html, src/shell/     login, saved apps, address; never parses an app
  └ iframe       run.html, src/run.ts       the editor, with one app running in it
    run.meemoo.org
```

- **The bridge** (`src/bridge.ts`) lists all that the frame may ask of the shell. It can
  ask to save, but not to read. The shell treats each message as a stranger's
  (`src/shell/answers.ts`) and lets a person confirm what is public, or replaces something.
- **Every app gets a new frame**, so nothing of the one before is left in it.
- **The camera and microphone** are allowed per app. The browser remembers a yes for the
  whole site, so the frame starts without the right to ask, and is loaded again with it
  after a yes. This loses the undo history.
- **The frame is in a shadow root**, which keeps it out of `window.frames`. Else code in
  one window could open a second one and reach the app in there: same origin.
- **`src/origins.ts`** pairs the two origins. Elsewhere the frame has no origin at all:
  just as safe, but browsers then refuse it the camera.
- `src/model/allowed.ts` still filters handlers and forms from markup, for shared
  documents and for whoever reads the HTML.

What this does not stop: an app can use the network, slow the page down, and in "run as
page" ask for the camera under the name of `run.meemoo.org`.

`tests/editor/trust.spec.ts` attacks each of these.

**Hosting:** both origins serve the same `dist/`. They must be different sites to the
browser (another host name is enough), and the second must hold nothing else.

## Decisions still open

- **Hosting.** The old site was served from the repository root; this one needs
  `npm run build` and `dist/` published, for example by a GitHub action.
- **Gists.** New public apps are saved as `.meemoo.html`. The old editor cannot open
  those; the new one opens both.
