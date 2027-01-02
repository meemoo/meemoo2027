# Writing a node

A node is one file, `elements/nodes/mm-<group>-<name>.js`, that defines one custom
element. It works in the editor, in an exported page, and in any other page with a
single script tag: its own, or that of `mm-graph.js`, which loads all that is in the page. This is a whole one:

```js
import {MmImageElement} from '../lib/image.js';

export class MmImageDot extends MmImageElement {
  static info = {title: 'dot', author: 'you', description: 'draw a dot'};
  static inputs = {
    size: {type: 'int', description: 'width and height', default: 100, min: 1},
    color: {type: 'color', description: 'fill color', default: 'black'},
    send: {type: 'bang', description: 'send the image'}, // MmImageElement handles it
  };

  // Runs on the next frame after an input changed
  update() {
    const {size, color} = this.values;
    this.resizeCanvas(size, size);
    this.clearCanvas();
    this.context.fillStyle = color;
    this.context.beginPath();
    this.context.arc(size / 2, size / 2, size / 2, 0, 2 * Math.PI);
    this.context.fill();
    this.emit('image', this.canvas); // the output of every MmImageElement
  }
}
MmImageDot.define('mm-image-dot');
```

The header of `elements/mm-element.js` is the reference for the life cycle. Then copy
the nearest example: `mm-image-circle` (draws), `mm-image-lumakey` (changes an image),
`mm-seriously-vignette` (WebGL), `mm-ui-checkbox` (a control), `mm-ui-button` (with a
key) or `mm-util-relay` (passes data on).

You can also write a node without this repository: in the app, **library → your own →
new**, or press ⚙ on any node and change its code. The tag is then one of your own,
such as `my-circle`, and you may import from `https:` addresses.

## What is already written

In `elements/lib/`:

| File                         | Gives you                                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| `image.js`                   | `MmImageElement`, `sizeOf`, `copyImage`, `drawCover`, `paintPath`, `compositeInput`, `download` |
| `shader.js`                  | `MmShaderElement` (give it a `fragment` and `uniforms()`), `runShader`                          |
| `layers.js`                  | `MmLayerList`, a sortable layer per wire; `reorderable` lists                                   |
| `slider.js`                  | `MmSliderElement`                                                                               |
| `worker.js`                  | `workerFrom`, and `imageWorker` for one image at a time                                         |
| `media.js`                   | camera and microphone: `deviceOptions`, `stopStream`                                            |
| `sound.js`                   | `MmSoundElement`, a part of a Web Audio patch; `audioContext()`                                 |
| `melody.js`, `harmony.js`    | melodies as text and on wires, piano rolls; four-part harmony                                   |
| `blobs.js`                   | `DownloadList` of generated files, `afterRemoval`                                               |
| `keys.js`                    | `onKeys` shortcuts, `isTyping`                                                                  |
| `expression.js`, `easing.js` | formulas without `eval`, easing curves                                                          |

Members go in this order: `info`, `inputs`, `outputs`, `state`, `css`, `setup`,
`connected`, `disconnected`, input handlers (`onName`), `unplugged` and other wire
hooks, `update`/`tick`, helpers.

## Sound

An `audio` wire carries a handle on the node it comes from, not samples. The audio nodes of an app
are a drawing of a patch; `mm-audio-out` follows the wires back from itself and builds it. A node
says what it builds, once per output that plays it:

```js
import {MmSoundElement} from '../lib/sound.js';

export class MmAudioThing extends MmSoundElement {
  static info = {title: 'thing', description: 'turns a sound down'};
  static inputs = {
    audio: {type: 'audio', description: 'the sound'},
    level: {type: 'float', description: 'how loud', default: 0.5},
  };

  build(context) {
    const gain = context.createGain();
    return {inputs: {audio: gain}, params: {level: gain.gain}, output: gain};
  }
}
MmAudioThing.define('mm-audio-thing');
```

A node with nothing to show but its ports says `static ui = false`, like `mm-audio-reverb`: the
editor then leaves out its content.

`params` follow their inputs without clicks. Other inputs are for `adjust(part)`. A melody or a
voice is made ahead as a `clip`, so that all of them start on the same sample: see
`elements/lib/sound.js`, and `mm-audio-synth` for an example.

## Rules

1. **Ports are the interface.** Names and types stay as they were in 2012 so old
   apps still load. The types are listed in `elements/lib/types.js`. Don't name a
   method like an input.
2. **Declare defaults, ranges and options** (`default`, `min`, `max`, `options`)
   and a short `description`: the editor builds its controls from them. Leave
   `default` out when there is no value.
3. **Values that arrive** are in `this.values`. An input without a handler
   schedules `update()`; with `onName(value)` that handler runs instead (call
   `this.requestUpdate()` yourself if needed). A bang needs one;
   a button in the node that does the same calls it too: `this.onStart()`.
4. **Send with `this.emit(name, value)`**. Mark an output `retain: true` if it is a
   lasting state (a slider's value, a drawn image), so a new wire gets it at once.
   Leave it off for events (a snapshot, a bang).
5. **Images are borrowed.** Copy with `copyImage()` to keep or change one. Read
   sizes with `sizeOf()`: an image may be a canvas, a video or an `<img>`. When an
   image input is unplugged, the base class drops the value and calls `update()`.
6. **Changes made inside the node** (moving a slider) go through
   `this.persist(name, value)` so they are saved.
7. **Clean up in `disconnected()`**, start again in `connected()`: timers,
   listeners on `window`, streams, workers. A node can leave and return (undo).
8. **Light DOM, scoped CSS.** Build it in `setup()` with
   `const {button} = this.render('<button data-ref="button">…')`. Put CSS in
   `static css` with every selector starting with the tag name. No fixed colors for
   chrome: inherit, or use `currentColor`. Themes style plain `button`, `input` and
   `select`. Use `class="mm-info"` for small status text.
9. **Pointer events**, not mouse events, and `this.pointerPosition(event, el)` for
   coordinates: the editor zooms. Set `touch-action: none` on drag surfaces.
10. **Exports inline the source**, so a module in `elements/` may only have static
    `import {a, b} from './relative.js'` lines at the top, and `export class`,
    `export const` or `export function`. No default exports, renames, dynamic
    `import()`, `import.meta` or top-level `await`. Third-party code goes in
    `elements/vendor/` in the same form. A worker is made from a function,
    `workerFrom(run, ...parts)`: `run` sees nothing from its module, so give it
    library functions as `parts`.

`npm run check` tests rule 10 and the port declarations of every node.

## Elements in a repository of their own

Something large, or only for some, can live in a repository of yours and load by its address. It is
written as if it were here:

```
your-repo/elements/nodes/x-thing.js      import {MmSoundElement} from '../lib/sound.js';   ours
your-repo/elements/x/tables.js           import {tables} from '../x/tables.js';            yours
```

- **The base is not in your repository.** What you import from `../lib/`, `../mm-….js` and `./mm-….js`
  is always that of the Meemoo that runs, so a page has one of each. With two of `lib/sound.js`, say,
  a sound of yours would not be heard. All else is beside your file.
- **The rules above hold**, as a saved page has your files inside. A tag can't start with `mm-`, which
  are ours. Name the folder of your other files after your repository: two with a file of the same
  path can't be in one saved page.
- **To use it**, paste its address into the library: `https://cdn.jsdelivr.net/gh/you/your-repo@1.0.0/elements/nodes/x-thing.js`.
  A node keeps the address in `data-module`, so give it a version, which never changes.
- **A page without `mm-graph.js`**, or with one before 2.4, says with an import map where the base is.

[meemoo-chimera](https://github.com/meemoo/meemoo-chimera), a voice and its head, is one. Its
`chimera-singer` is in the library, and is a box of the others: take its lid off to find them.
Its address is in `src/model/chimera.ts`; for a newer version change that and `package.json`, from
which the tests have the files, and the addresses in `src/examples/quartet.html`.

## Elements made of elements

A box from the editor is an element too. “Save my-camera.js” in the source panel makes a
module for any page:

```html
<script type="module" src="my-camera.js"></script>
<my-camera id="camera" width="240"></my-camera>
```

```js
camera.width = 120;
camera.start();
camera.addEventListener('image', ({detail}) => context.drawImage(detail, 0, 0));
```

By hand, `defineBox()` in `elements/mm-box.js` does the same from markup; its head says how. The
camera of the library, `elements/nodes/mm-camera.js`, is one; `elements/nodes/mm-animation.js` is another.
In a repository of your own it can be made of elements beside it, without their addresses: who makes a
variation of it gets those.
