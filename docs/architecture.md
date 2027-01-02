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

**HTML is the file format** (`src/model/html.ts`), and the markup is the lid: what has
`lid` shows, in the order of the markup, which is the list too. `data-at="x,y"` and
`data-size="w,h"` are places in the wiring; what only the editor needs is in `data-*`
attributes. JSON from 2012 is converted on opening (`src/model/json.ts`).

## The order of wires

An app has one order of wires: that of the `<mm-wire>` tags in its markup, and `order` in the
document (`src/model/wires.ts`). A port has the part of it that is about its own wires.

- **From one output** the first wire hears a value first. All that this sets off, however far, is
  done before the second hears it.
- **Into one input** wires don't wait for each other: what arrives last counts. The order decides
  when an app opens and every output that has a value tells it: the last wire has the last word. New
  layers of `mm-image-layers` lie in it too, the first at the bottom, until someone sorts them there.
- **It shows as places at the port**: one row for each wire, in order from the top, so a port with several
  is taller (`slots` in `geometry.ts`). A plug dragged past the others changes the order; further away it comes out.
- **It doesn't depend on what loads or connects first.** `mm-graph.js` goes by the place in the page, so a wire
  that connects late or again is still in its place.
- **It changes** when someone moves a wire, and when a wire is plugged in where others are: it goes behind them.
  Undo, saving and sharing keep it. A move gives a new number to that wire only, if there is one between, and
  takes it no further than it must, for at its other end it may have a place too.
- **Of a box** the ports come first: what is wired to an output of the box hears a value
  before the wires inside. A port that goes to several nodes inside has those in the order of `ports`.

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

## Groups instead of subgraphs

A subgraph was a graph inside a node, with its own view, ids and ports kept in sync
by hand. A group is only a label on nodes in the same graph: collapsing it hides
its nodes and draws one box with the ports that cross its border. Nothing about the
data flow changes, so nothing can break. Collapsed or not is only about the wiring; what
shows in the app is on a lid or not, see [Lids](#lids).

On opening an old app, a subgraph's nodes move into a collapsed group. Its input and
output nodes become relays, ports of the group under their old labels.

## Geometry without measuring

`src/view/geometry.ts` computes every frame, port and wire end from the document and
the theme's metrics. That makes drags cheap, gives ELK true port positions, and
keeps the content of nodes in place when the theme changes.

## A node is one stack

Title, inputs, outputs, content, and a foot with the screw, from top to bottom, in every theme. The document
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
- **An element of another repository** (`src/runtime/elsewhere.ts`) runs the same way: what it imports
  of ours is answered with ours. The linker puts its files in the page.
- **Editing a built-in node** makes a copy for that one node.

## Typed, not applied

What someone types in the source panel waits in `src/state/drafts.ts`, by file, until it is
applied or reverted: not in the document, and never run. With it is the text it began from.

- **HTML** goes in as what was changed since then (`rebase` in `src/model/patch.ts`), so what the
  canvas changed meanwhile stays. Where both changed the same thing, what was typed counts; undo has the other.
- **A built-in node** has a draft for each node it was opened from, for only that one becomes one's own.
- **What it is about may be gone**, by undo or by someone else: the draft stays.
- **Saving** leaves drafts out: the dot at “save local” stays, as there is more.
- **Opening another app** drops them, for whoever opens it; the others keep theirs.
- **Leaving asks**: a draft counts as `unsaved` for the shell, whose words the question has.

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

## Examples as pages

`src/examples/quartet.html` is a page that runs from anywhere: the app, around it a head for links to it
(title, description, picture) and one script tag. The editor opens the first `<mm-graph>` in it, as in any page.

- **Writing one:** a file with the `<mm-graph>` is enough. `npm run pictures` puts the rest around it, runs the page,
  starts its camera, presses its first button and takes `src/examples/quartet.jpg`. A picture is only taken when it is
  missing: delete one for a new one. `npm run check` says what is missing.
- **One script.** In a page with a tag for it, `mm-graph.js` loads what is in the page: built-in nodes
  from `nodes/` beside it, nodes written in the app (their imports get whole addresses), `data-module` (see `elements.md`), and
  last the boxes. It knows by the tag: the editor and saved pages have none, so there it does nothing.
  What is added to the page later, the page has to load.
- **The elements** come from jsDelivr, which serves the tags of this repository: `…/meemoo2027@2.0.0/elements/`
  never changes, so neither does what a page does. `@2` is the newest 2.x. The editor itself loads nothing from there.
- **Here** the dev server shows them at `/examples/`, with the `elements/` you are working on instead.
- **The screw** opens the wiring of the app as it is on that page, by the page's own address: `/view-source?url=…`.
- **The list** is `src/examples/about.ts`: its order, and which are `featured`. Those also have a picture in portrait.
- **Where they are:** `npm run pages -- ../meemoo.github.io` puts the featured ones into `examples/` of the site of
  meemoo.org, and the gallery into `_includes/examples.html`, which its page `/hack-our-apps/` includes. What else is
  there stays. It stops if this version has no tag yet, or if an app or element changed since. The pages run apps with nothing
  around them, so they are neither where the login is nor where strangers' apps run: a camera that someone allows on a
  page is allowed for that whole origin. The build of the editor doesn't have them.
- **The examples of 2012** have none: they are JSON, which only the editor reads.

## A release

`npm version patch` (or `minor`, or `major`) changes the version, and with it the examples, and makes the commit, but
no tag: `.npmrc` says so. Once a push to `main` is green, `.github/workflows/check.yml` tags it, if its version has no
tag yet. So when the checks of a new version fail, the commit that mends them gets the tag.
The tag is what jsDelivr serves, so wait for it before `npm run pages`.

## Themes

`themes/index.css` orders cascade layers: the elements' own styles, the structure, the
theme's controls, the theme's editor, the list. A later layer wins whatever its selectors, so no
theme needs to outbid another rule. A theme is one person's choice for the editor, and never
part of an app. The class `plain` keeps a button or field that has
a look of its own, such as a port, out of the theme's controls.

An element's styles are in the lowest layer, also in exported pages. Any page that uses
the elements can restyle them with a simple selector.

## Lids

Take the lid off an app to see its wiring; take the lid off a node to see its code. What is
under a lid doesn't decide what is on it.

- **What is on it:** `lid` of a node or group, for the lid of the box it is _directly_ in: a
  group, or the app. So a slider shows in the app if it is on the lid of its group, and
  that group on the lid of the app. What is off the lid runs out of sight.
  `<mm-graph layout="lid">` marks a file that says so. In older ones everything was on
  the lid but what sat in a collapsed group.
- **How it looks:** a column in list order, of plain browser controls, until its CSS says
  otherwise. The app has CSS (`doc.info.style`) and so has every group (`style`), written as
  `style.css` in the source panel and saved as a `<style>` in `<mm-graph>` or `<mm-group>`.
  A group's is in an `@scope`, which keeps it to that group; `:scope` is the group itself.
  Rules of an app win from ours, but can't show what is off the lid.

```css
mm-graph {
  display: grid;
  grid-template-columns: auto 1fr;
}
#draw button {
  border-radius: 50%;
}
```

- **The page around it:** `html` and `body` are both the lid in the editor (`src/model/style.ts`), so an
  app says each thing on one of them. `--page-height` is there what `100vh` is in the page, without
  the tabs: `min-height: var(--page-height, 100vh)`.
- **In the order of the list**, also in the markup, so that the keyboard goes the same way. Nodes.tsx
  moves what runs only with `moveBefore()`; without it (before Safari has that) a new order is in the
  markup the next time the app opens. `order` in the CSS shows it at once everywhere.
- **Closed and open:** a closed group (`collapsed`) is a box with its lid on, and that lid
  works. `src/view/Nodes.tsx` lays the `<mm-group>` over the plate that `Groups.tsx` draws, so
  these too are the same elements. The size of the plate is computed from what is on it, or
  is the one someone gave it. Its screw opens the box in place; the empty hole closes it.
  The lid of a node is its content, and what is under it is its code.
- **Inside:** `within` in `src/state/view.ts` is the group someone is in, each person their own.
  `elsewhere` holds what is not in it: the canvas, the list, layout and new nodes all go by
  that.
- **The patch bay:** inside a box its own ports are rows, the ins at the left and the outs at
  the right (in the list, first and last). `src/model/bay.ts` makes two nodes and their wires of
  the group's `ports`, for the views only, and puts what is done to them back into the document.
  - A wire to it is what makes a port; without its last wire a port is gone, and what
    used it outside is cut. Of a kind, ports with the same name are one, so one may go to several
    nodes; `defineBox()` has `{start: 'left.start right.start'}`.
  - In a plain group a port is one port inside, for wires from outside go straight to that. The bay
    has those with such a wire too.
- **Named boxes:** a group with a `kind`, such as `my-camera`, is the definition of an
  element; `src/model/kinds.ts`. It lies in the same flat lists as all else, in no other
  group, and shows nowhere by itself. A node with that tag is one use of it.
  - `elements/mm-box.js` is the element: a graph of its own, whose ports are ports of nodes
    inside. A saved page has the definition as `<template data-box="my-camera">`.
  - In the editor `src/runtime/boxes.ts` makes every running one follow the definition. It
    changes only what changed, so an edit restarts nothing in any of them.
  - Inside one (`via` says which), `src/view/KindInside.tsx` lays its own elements over
    the nodes that are drawn. They never leave it, so its wires hold.
  - What differs between two of a kind is what has a port, and that is kept as an attribute.
- **Boxes of the library** are modules like any node, such as `elements/nodes/mm-camera.js`,
  that call `defineBox()`. An app uses one by its tag and holds nothing of its insides.
  - One may be made of others.
    A variation is made from the outside in.
  - The CSS of an app reaches into the boxes on its lid, so it can dress the camera's buttons or hide
    one: `src/examples/stop-motion.html`. The names inside are thus part of what an app relies on.
  - To look into one the editor needs them all the same: `src/state/scene.ts` has the
    document, and what is in the box someone looks into. Views draw the scene; commands
    change the document.
  - In there `edit()` refuses (`refuseWhen`), and a value goes to that one running element
    only. “Make variation” (`adopt` in `src/model/kinds.ts`) copies the definition into the app,
    as `my-camera`, and makes this one node one of those.
  - What was an element once and is a box now, such as `mm-image-cam` and
    `mm-variable-animation` of 2012, is renewed
    when an app opens: `src/model/old.ts`. Exported pages have what they were made with.
- **Names in a box are its own.** In the flat lists they have its tag in front,
  `my-camera/start`; in markup, CSS and the page it is `start` (`localId`).
- **The screw of an app** is an element, `<mm-viewsource>` (`elements/nodes/mm-viewsource.js`): view
  source, for everyone. In a page it opens the editor at `/view-source?url=` with the address of that page,
  wherever it is, if its server lets others read it. A page on a disk opens the editor beside it
  and hands it the app as it was written. Any page can do that, so `src/shell/fromPage.ts` takes it as a stranger's: text for the frame,
  once, and nothing goes back. In the editor `Canvas.tsx` hears its event `mm-viewsource`, prevents
  that, and takes the lid off; inside its `data-editor` the link is only `#`.
  - An editor that isn't ours gets the address after a `#`, which works in any folder too.
  - An app may have it in its markup like any node, and style it: `src/examples/cam2gif.html`.
  - One without gets it in the corner of the window, beside `<mm-graph>`, in the page and in the
    editor. Its CSS can move or hide that; in the editor it can't be hidden.

In the editor one screw takes the lid off and puts it on (`src/view/Lid.tsx`, `lidOn`). An app opens
as its wiring; an example that has a look of its own opens with its lid on (`src/shell/router.ts`). Both
show the same running elements, so a camera runs on and a recording isn't lost:

- `src/view/Nodes.tsx` nests the elements in the page as the saved file does, with an
  `<mm-group>` for each group. The editor's boxes are drawn around them.
- On the lid those boxes get `display: contents`, so the app's CSS doesn't see them, except
  for `>` and `:nth-child()`. The CSS is applied in an `@scope`, where `body` is the lid.
  The theme's `@scope` ends there.
- An element moves in the page only when it goes into another group, by `moveBefore()`: it
  doesn't stop. Safari doesn't have that yet; there it leaves the page and comes back, which
  starts a camera again and reloads an iframe. `tests/editor/lid.spec.ts` runs in Firefox and
  WebKit too.

## Security

Apps come from anyone and hold code, and someone's browser holds a GitHub token and
their saved apps. So they never meet: apps run on an origin of their own.

```
app.meemoo.org         index.html, src/shell/   login, saved apps, address; never parses an app
  └ iframe             run.html, src/run.ts     the editor, with one app running in it
    run.meemoo.org
```

- **The bridge** (`src/bridge.ts`) lists all that the frame may ask of the shell. It can
  ask to save, but not to read. The shell treats each message as a stranger's
  (`src/shell/answers.ts`) and lets a person confirm what is public, or replaces something.
- **Every app gets a new frame**, so nothing of the one before is left in it.
- **The camera and microphone** are allowed per app. The browser remembers a yes for the
  whole site, so the frame with the app never has the right to ask. After a yes, `admit()` in
  `src/shell/frame.ts` puts a second, empty frame beside it that has, and `src/door.ts` gives
  the app that one. Nothing restarts; with the app, its camera goes.
- **The frame is in a shadow root**, which keeps it out of `window.frames`. Else code in
  one window could open a second one and reach the app in there: same origin.
- **`src/origins.ts`** pairs the two origins. Elsewhere the frame has no origin at all:
  just as safe, but browsers then refuse it the camera.
- **In someone else's page** (`embed.html`, `src/embedPage.ts`, `src/around.ts`) the same holds,
  with that page as the shell. Any page may frame it, and what it sends runs there; it can do no
  more with that than with a link to an app. So the page starts only on an origin where apps
  run, or on none: both names serve the file, and beside the login it says no. It hears only
  the page around it, and never one that opened it.
- **An app from any page**, `/view-source?url=…` (`src/shell/fromUrl.ts`): the shell fetches the page without
  cookies, token or referrer, and passes the text on unread. It is as much a stranger's as an app in a gist,
  and gets the same frame. The editor says which site it is from. Only its first `<mm-graph>` opens, so
  what else the page has, and addresses relative to it, are left behind.
- `src/model/allowed.ts` still filters handlers and forms from markup, for shared
  documents and for whoever reads the HTML.

What this does not stop: an app can use the network, slow the page down, and in "run as
page" ask for the camera under the name of `run.meemoo.org`.

`tests/editor/trust.spec.ts` attacks each of these.

**Hosting:** both origins serve the same `dist/`, from one Netlify site (`netlify.toml`).
They must be different origins to the browser (another host name is enough), and the
second must hold nothing else.

**Addresses** are paths, such as `/gist/<id>`, so the server has to answer them with `index.html`
(`netlify.toml`), built with `--base /`. A plain `npm run build` works in any folder of any server,
and has them after a `#`. Those of before 2027, `#gist/<id>`, open everywhere.

## Decisions still open

- **Gists.** New public apps are saved as `.meemoo.html`. The old editor cannot open
  those; the new one opens both.
