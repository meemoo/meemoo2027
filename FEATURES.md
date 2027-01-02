<!-- Generated from features.json by scripts/features.ts. Do not edit. -->
# Features

This is the map of Meemoo and its to-do list, for people and agents. To change it, edit [features.json](features.json) and run `npm run features` (`npm run check` verifies it against the code and the test titles).

| Area | ✅ done | 🟡 partial | ⬜ todo | ➖ dropped |
| --- | ---: | ---: | ---: | ---: |
| [Nodes](#nodes) | 76 | 6 | 0 | 1 |
| [Runtime and export](#runtime-and-export) | 10 | 0 | 0 | 0 |
| [Wires](#wires) | 8 | 0 | 0 | 0 |
| [Ports and values](#ports-and-values) | 2 | 1 | 0 | 0 |
| [Groups](#groups) | 10 | 0 | 0 | 1 |
| [Layout](#layout) | 2 | 0 | 0 | 0 |
| [List](#list) | 5 | 0 | 0 | 0 |
| [Canvas and editing](#canvas-and-editing) | 18 | 0 | 0 | 0 |
| [Apps](#apps) | 11 | 1 | 0 | 5 |
| [Images](#images) | 4 | 1 | 0 | 1 |
| [Themes](#themes) | 5 | 0 | 0 | 0 |
| [Quality and release](#quality-and-release) | 0 | 2 | 2 | 0 |
| [Together](#together) | 5 | 0 | 0 | 0 |
| **all** | **156** | **11** | **2** | **8** |

## How the parts relate

```mermaid
flowchart LR
  storage["Saved apps<br/>local, gist, 2012 JSON"] <--> doc["Document<br/>src/model/doc.ts"]
  doc <--> html["HTML format<br/>src/model/html.ts"]
  panels["Panels<br/>src/panels"] --> store
  canvas["Canvas and wires<br/>src/view"] --> store["Commands and undo<br/>src/state"]
  store --> doc
  doc --> canvas
  layout["ELK layout<br/>src/layout"] --> store
  themes["Themes<br/>themes/"] --> canvas
  canvas --> graph["Runtime<br/>mm-graph, mm-wire"]
  graph <--> nodes["Node elements<br/>elements/nodes"]
  html --> page["Exported page<br/>src/export"]
  graph --> page
  nodes --> page
  themes --> page
```

## To do

### Nodes

- [ ] `iframe` Tell modules about wires ({connect} and {disconnect} messages), as 2012 did
- [ ] `image-in` Offer to show an image from a site without CORS headers anyway (other nodes could not read it)
- [ ] `image-particles` Decide: sprites are drawn offset by half their size, as in 2012 (x and y are not their center). Fix it, with a way to keep old apps looking the same, or document it on the x and y ports
- [ ] `image-particles` spawn = N creates N−1
- [ ] `image-transform` The composite options "normal" and "darker" of 2012 are not canvas modes: choosing them does nothing. Drop them, but keep old apps loading
- [ ] `ui-leap` Try with a Leap Motion controller and its current service: only a fake socket has been tested
- [ ] `util-gate` "one", pressed while the gate is open, stays armed and lets a value through after it closes

### Ports and values

- [ ] `port-edit` Color picker: a control for transparency (picking keeps an existing alpha, but only typing rgba(…) sets one)

### Apps

- [ ] `trust` Try a real camera in the frame in Firefox and Safari

### Images

- [ ] `images-imgur` Try upload and delete against the real Imgur API and its old client id (never done on this branch)
- [ ] `images-imgur` Animated images: add the gifv link of 2012

### Quality and release

- [ ] `mobile` Try on real Android and iOS phones: reordering, wiring, scrubbing, panels, camera, motion permission
- [ ] `browsers` Try the editor and an exported page in real Firefox and Safari, desktop and mobile
- [ ] `accessibility` Keyboard-only wiring: start a wire from a focused port, pick a target, confirm or cancel
- [ ] `accessibility` Check focus order, contrast in each theme and screen reader names
- [ ] `deployment` Connect the repository to a Netlify site with both names, and run trust.spec.ts against them

Status: ✅ done, 🟡 partial, ⬜ todo, ➖ dropped. *(new)* means since 2.0; the rest was in the 2012 app.

## Nodes

One element per node, grouped as in the library.

### image

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | camera<br>`camera` | A box of small nodes. It takes the place of the cam of 2012, in old apps too. | [mm-camera.js](elements/nodes/mm-camera.js) [old.ts](src/model/old.ts) | [camera.spec.ts](tests/editor/camera.spec.ts) [media.spec.ts](tests/editor/media.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) [embed.spec.ts](tests/embed/embed.spec.ts) |
| ✅ | paint<br>`image-paint` | paint on, trace, or cut out an image | [mm-image-paint.js](elements/nodes/mm-image-paint.js) | [media.spec.ts](tests/elements/media.spec.ts) |
| 🟡 | transform<br>`image-transform` | scale, translate, and/or rotate image | [mm-image-transform.js](elements/nodes/mm-image-transform.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | fit<br>`image-fit` | scale and crop an image to fit the given size | [mm-image-fit.js](elements/nodes/mm-image-fit.js) | [camera.spec.ts](tests/elements/camera.spec.ts) [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | blend<br>`image-blend` *(new)* | one picture over another, as an onion skin does | [mm-image-blend.js](elements/nodes/mm-image-blend.js) | [camera.spec.ts](tests/elements/camera.spec.ts) |
| ✅ | crop<br>`image-crop` | crop an image to x, y, width, height | [mm-image-crop.js](elements/nodes/mm-image-crop.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | rectangle<br>`image-rectangle` | draw a rectangle | [mm-image-rectangle.js](elements/nodes/mm-image-rectangle.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | circle<br>`image-circle` | draw a circle | [mm-image-circle.js](elements/nodes/mm-image-circle.js) | untested: no tagged test of its own; runtime tests draw with it |
| ✅ | triangle<br>`image-triangle` | draw a triangle | [mm-image-triangle.js](elements/nodes/mm-image-triangle.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | text<br>`image-text` | draw text to a canvas | [mm-image-text.js](elements/nodes/mm-image-text.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | video<br>`video-player` | HTML5 video player | [mm-video-player.js](elements/nodes/mm-video-player.js) | [media.spec.ts](tests/elements/media.spec.ts) |
| ✅ | camera source<br>`video-camera` *(new)* | the picture of a camera, and which cameras there are | [mm-video-camera.js](elements/nodes/mm-video-camera.js) | [camera.spec.ts](tests/elements/camera.spec.ts) |
| ✅ | choose image<br>`image-file` *(new)* | an image from this device | [mm-image-file.js](elements/nodes/mm-image-file.js) | [camera.spec.ts](tests/elements/camera.spec.ts) |
| 🟡 | image<br>`image-in` | hold a canvas or get image from url | [mm-image-in.js](elements/nodes/mm-image-in.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | layers<br>`image-layers` | make a stack of canvases | [mm-image-layers.js](elements/nodes/mm-image-layers.js) [layers.js](elements/lib/layers.js) | [kernel.spec.ts](tests/elements/kernel.spec.ts) [media.spec.ts](tests/elements/media.spec.ts) |
| ✅ | mapper<br>`image-mapper` | projection mapping: warp images by their corners | [mm-image-mapper.js](elements/nodes/mm-image-mapper.js) [layers.js](elements/lib/layers.js) | [media.spec.ts](tests/elements/media.spec.ts) |
| ✅ | animation<br>`animation` | A box of small nodes: frames, a player, buttons. It takes the place of the animation of 2012, in old apps too, where another box makes the files. | [mm-animation.js](elements/nodes/mm-animation.js) [old.ts](src/model/old.ts) | [animation.spec.ts](tests/editor/animation.spec.ts) [animation.spec.ts](tests/elements/animation.spec.ts) |
| ✅ | frames<br>`animation-frames` *(new)* | keeps a copy of each picture it gets, as the frames of an animation | [mm-animation-frames.js](elements/nodes/mm-animation-frames.js) | [animation.spec.ts](tests/elements/animation.spec.ts) |
| ✅ | player<br>`animation-player` *(new)* | plays an animation, or shows one frame of it | [mm-animation-player.js](elements/nodes/mm-animation-player.js) | [animation.spec.ts](tests/elements/animation.spec.ts) |
| ✅ | animation export<br>`animation-export` *(new)* | A box of its own, for any animation: a bang each to encode a GIF and a spritesheet, a button for each, and what was made to download. | [mm-animation-export.js](elements/nodes/mm-animation-export.js) | [animation.spec.ts](tests/editor/animation.spec.ts) [animation.spec.ts](tests/elements/animation.spec.ts) |
| ✅ | gif<br>`animation-gif` *(new)* | makes a GIF of an animation | [mm-animation-gif.js](elements/nodes/mm-animation-gif.js) [gif.js](elements/vendor/gif.js) | [look.spec.ts](tests/editor/look.spec.ts) [animation.spec.ts](tests/elements/animation.spec.ts) |
| ✅ | spritesheet<br>`animation-sheet` *(new)* | puts all frames of an animation in one picture, side by side | [mm-animation-sheet.js](elements/nodes/mm-animation-sheet.js) | [animation.spec.ts](tests/elements/animation.spec.ts) |
| ✅ | view layers<br>`view-layers` | Stacks the canvases of other nodes. Deprecated since 2012 in favour of image-layers. | [mm-view-layers.js](elements/nodes/mm-view-layers.js) [layers.js](elements/lib/layers.js) | [media.spec.ts](tests/elements/media.spec.ts) |

### effects

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | chromakey<br>`image-chromakey` | alpha key based on hue | [mm-image-chromakey.js](elements/nodes/mm-image-chromakey.js) | [effects.spec.ts](tests/elements/effects.spec.ts) |
| ✅ | lumakey<br>`image-lumakey` | alpha key based on luma | [mm-image-lumakey.js](elements/nodes/mm-image-lumakey.js) | [effects.spec.ts](tests/elements/effects.spec.ts) |
| ✅ | grid<br>`image-grid` | grid of images | [mm-image-grid.js](elements/nodes/mm-image-grid.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | interlace<br>`image-interlace` | interlace images together | [mm-image-interlace.js](elements/nodes/mm-image-interlace.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | slitscan<br>`image-slitscan` | slitscan in different directions | [mm-image-slitscan.js](elements/nodes/mm-image-slitscan.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | tile<br>`image-tile` | tile to fill canvas, reflect mirror tile for seamless | [mm-image-tile.js](elements/nodes/mm-image-tile.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| 🟡 | particles<br>`image-particles` | make a stream of particles from an image or spritesheet | [mm-image-particles.js](elements/nodes/mm-image-particles.js) | [effects.spec.ts](tests/elements/effects.spec.ts) |
| ✅ | trails<br>`image-trails` | draws image without clearing, leaving motion trails | [mm-image-trails.js](elements/nodes/mm-image-trails.js) | [draw.spec.ts](tests/elements/draw.spec.ts) |
| ✅ | monochrome<br>`image-monochrome` | monochrome by atkinson, bayer, floydsteinberg, or no dither | [mm-image-monochrome.js](elements/nodes/mm-image-monochrome.js) [worker.js](elements/lib/worker.js) | [look.spec.ts](tests/editor/look.spec.ts) [effects.spec.ts](tests/elements/effects.spec.ts) |
| ✅ | ascii<br>`image-ascii` | ascii text or emoji art | [mm-image-ascii.js](elements/nodes/mm-image-ascii.js) | [effects.spec.ts](tests/elements/effects.spec.ts) |
| ✅ | exposure<br>`seriously-exposure` | image exposure (WebGL) | [mm-seriously-exposure.js](elements/nodes/mm-seriously-exposure.js) [shader.js](elements/lib/shader.js) | [effects.spec.ts](tests/elements/effects.spec.ts) |
| ✅ | noise<br>`seriously-noise` | image noise (WebGL) | [mm-seriously-noise.js](elements/nodes/mm-seriously-noise.js) [shader.js](elements/lib/shader.js) | [effects.spec.ts](tests/elements/effects.spec.ts) |
| ✅ | vignette<br>`seriously-vignette` | darken the corners of an image (WebGL) | [mm-seriously-vignette.js](elements/nodes/mm-seriously-vignette.js) [shader.js](elements/lib/shader.js) | [effects.spec.ts](tests/elements/effects.spec.ts) |
| ✅ | sphere<br>`webgl-sphere` | an image wrapped around a sphere; drag to turn it | [mm-webgl-sphere.js](elements/nodes/mm-webgl-sphere.js) | [effects.spec.ts](tests/elements/effects.spec.ts) |

### util

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | stats.js<br>`util-stats` | fps stats graph | [mm-util-stats.js](elements/nodes/mm-util-stats.js) | [time.spec.ts](tests/elements/time.spec.ts) |
| ✅ | palette<br>`image-palette` | get color palette from image color quantize | [mm-image-palette.js](elements/nodes/mm-image-palette.js) [quantize.js](elements/vendor/quantize.js) [worker.js](elements/lib/worker.js) | [look.spec.ts](tests/editor/look.spec.ts) [effects.spec.ts](tests/elements/effects.spec.ts) |
| ✅ | color-hsla<br>`util-color-hsla` | make hsla() css color (hue, saturation, lightness, alpha) | [mm-util-color-hsla.js](elements/nodes/mm-util-color-hsla.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | math<br>`util-math` | math equation evaluator | [mm-util-math.js](elements/nodes/mm-util-math.js) [expression.js](elements/lib/expression.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | logic<br>`util-logic` | greater than (>) less than (&lt;) equal (==) not equal (!=) logic | [mm-util-logic.js](elements/nodes/mm-util-logic.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | download<br>`file-download` *(new)* | lists what it gets, each with a link to download it, or is a button that downloads the latest | [mm-file-download.js](elements/nodes/mm-file-download.js) | [animation.spec.ts](tests/elements/animation.spec.ts) |
| ✅ | webm<br>`file-webm` | encode canvas stream to WebM video | [mm-file-webm.js](elements/nodes/mm-file-webm.js) | [time.spec.ts](tests/elements/time.spec.ts) |
| ✅ | markov<br>`string-markov` | makes a markov chain based on seed text, useful for gibberish, a kind of cutup method. | [mm-string-markov.js](elements/nodes/mm-string-markov.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | lottie<br>`file-lottie` | encode animation to lottie.json file | [mm-file-lottie.js](elements/nodes/mm-file-lottie.js) | [time.spec.ts](tests/elements/time.spec.ts) |

### flow

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| 🟡 | gate<br>`util-gate` | stop the data flow and let one through | [mm-util-gate.js](elements/nodes/mm-util-gate.js) | [camera.spec.ts](tests/elements/camera.spec.ts) [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | throttle<br>`time-throttle` | too many fps? use throttle to limit data rate passing through flow. | [mm-time-throttle.js](elements/nodes/mm-time-throttle.js) | [time.spec.ts](tests/elements/time.spec.ts) |
| ✅ | delay<br>`time-delay` | holds x values until the next one comes | [mm-time-delay.js](elements/nodes/mm-time-delay.js) | [time.spec.ts](tests/elements/time.spec.ts) |
| ✅ | count<br>`util-count` | count the times that the data input is hit | [mm-util-count.js](elements/nodes/mm-util-count.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | relay<br>`util-relay` *(new)* | passes data on: a joint for wires, and a named port for a group | [mm-util-relay.js](elements/nodes/mm-util-relay.js) | untested: no test of its own yet; the importer of 2012 subgraphs turns their input and output nodes into relays |

### time

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | tween<br>`time-tween` | interpolate between two values over time | [mm-time-tween.js](elements/nodes/mm-time-tween.js) [easing.js](elements/lib/easing.js) | [time.spec.ts](tests/elements/time.spec.ts) |
| ✅ | countdown<br>`time-countdown` | countdown to bang | [mm-time-countdown.js](elements/nodes/mm-time-countdown.js) | [time.spec.ts](tests/elements/time.spec.ts) |
| ✅ | metronome<br>`time-metronome` | metronome tick tock | [mm-time-metronome.js](elements/nodes/mm-time-metronome.js) | [time.spec.ts](tests/elements/time.spec.ts) |
| ✅ | smooth<br>`time-smooth` | smooth changes in numbers | [mm-time-smooth.js](elements/nodes/mm-time-smooth.js) | [time.spec.ts](tests/elements/time.spec.ts) |

### ui

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | button<br>`ui-button` | a button sends a bang, and you can attach a keyboard key | [mm-ui-button.js](elements/nodes/mm-ui-button.js) [keys.js](elements/lib/keys.js) | [kernel.spec.ts](tests/elements/kernel.spec.ts) |
| ✅ | View source, anywhere<br>`viewsource` *(new)* | &lt;mm-viewsource> is the screw of an app. In the editor it takes the lid off; in a page of its own, wherever that is, it opens the app in the editor. An app has it anywhere in its markup, or gets one in the corner. Pointing at it shows the logo of Meemoo and what the screw does. | [mm-viewsource.js](elements/nodes/mm-viewsource.js) [fromPage.ts](src/shell/fromPage.ts) | [lid.spec.ts](tests/editor/lid.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) [pages.spec.ts](tests/pages/pages.spec.ts) |
| ✅ | hslider<br>`ui-hslider` | horizontal slider | [mm-ui-hslider.js](elements/nodes/mm-ui-hslider.js) | [animation.spec.ts](tests/elements/animation.spec.ts) |
| ✅ | vslider<br>`ui-vslider` | vertical slider | [mm-ui-vslider.js](elements/nodes/mm-ui-vslider.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | number<br>`ui-number` | a number box to save and send int/float | [mm-ui-number.js](elements/nodes/mm-ui-number.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | text<br>`ui-text` | a text box to save and send text | [mm-ui-text.js](elements/nodes/mm-ui-text.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | textarea<br>`ui-textarea` | a multiline text box to save and send text | [mm-ui-textarea.js](elements/nodes/mm-ui-textarea.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | checkbox<br>`ui-checkbox` | a checkbox to send boolean on/off | [mm-ui-checkbox.js](elements/nodes/mm-ui-checkbox.js) | [camera.spec.ts](tests/elements/camera.spec.ts) [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | select<br>`ui-select` *(new)* | a menu to choose one of several | [mm-ui-select.js](elements/nodes/mm-ui-select.js) | [camera.spec.ts](tests/elements/camera.spec.ts) |
| ✅ | xy pad<br>`ui-xy` | sends coordinates as percentage | [mm-ui-xy.js](elements/nodes/mm-ui-xy.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | mouse<br>`ui-mouse` | sends mouse coordinates as percentage | [mm-ui-mouse.js](elements/nodes/mm-ui-mouse.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | motion<br>`ui-motion` | sends device motion (accelerometer) data as percentage | [mm-ui-motion.js](elements/nodes/mm-ui-motion.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| 🟡 | leap<br>`ui-leap` | leap motion hand tracker | [mm-ui-leap.js](elements/nodes/mm-ui-leap.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | facetracker<br>`ui-facetracker` | checks image for face, sends coordinates | [mm-ui-facetracker.js](elements/nodes/mm-ui-facetracker.js) [headtrackr.js](elements/vendor/headtrackr.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | makeymakey<br>`ui-makeymakey` | MaKey MaKey board: keys and clicks become bangs. Drawn with buttons instead of the 2012 photo. | [mm-ui-makeymakey.js](elements/nodes/mm-ui-makeymakey.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |
| ✅ | mic<br>`audio-mic` | microphone to web audio | [mm-audio-mic.js](elements/nodes/mm-audio-mic.js) | [ui.spec.ts](tests/elements/ui.spec.ts) |

### sound

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | audio out<br>`audio-out` *(new)* | Builds the Web Audio patch drawn by the wires that lead to it, and keeps it up to date while it plays. | [mm-audio-out.js](elements/nodes/mm-audio-out.js) [patch.js](elements/lib/patch.js) [sound.js](elements/lib/sound.js) | [sound.spec.ts](tests/elements/sound.spec.ts) |
| ✅ | melody<br>`melody-notes` *(new)* | a melody, written as notes; drag a note up or down to change it | [mm-melody-notes.js](elements/nodes/mm-melody-notes.js) [melody.js](elements/lib/melody.js) | [sound.spec.ts](tests/elements/sound.spec.ts) |
| ✅ | harmony<br>`melody-harmony` *(new)* | writes three voices under a melody, for four to sing together | [mm-melody-harmony.js](elements/nodes/mm-melody-harmony.js) [harmony.js](elements/lib/harmony.js) | [sound.spec.ts](tests/elements/sound.spec.ts) |
| ✅ | synth<br>`audio-synth` *(new)* | plays a melody with a simple tone | [mm-audio-synth.js](elements/nodes/mm-audio-synth.js) | [sound.spec.ts](tests/elements/sound.spec.ts) |
| ✅ | oscillator<br>`audio-osc` *(new)* | a steady tone | [mm-audio-osc.js](elements/nodes/mm-audio-osc.js) | [sound.spec.ts](tests/elements/sound.spec.ts) |
| ✅ | mixer<br>`audio-gain` *(new)* | adds up all sounds wired to it, and sets how loud and from which side they come | [mm-audio-gain.js](elements/nodes/mm-audio-gain.js) | [sound.spec.ts](tests/elements/sound.spec.ts) |
| ✅ | filter<br>`audio-filter` *(new)* | lets some of a sound through | [mm-audio-filter.js](elements/nodes/mm-audio-filter.js) | [sound.spec.ts](tests/elements/sound.spec.ts) |
| ✅ | echo<br>`audio-echo` *(new)* | repeats a sound, fainter each time | [mm-audio-echo.js](elements/nodes/mm-audio-echo.js) | [sound.spec.ts](tests/elements/sound.spec.ts) |
| ✅ | reverb<br>`audio-reverb` *(new)* | puts a sound in a room, or a great hall | [mm-audio-reverb.js](elements/nodes/mm-audio-reverb.js) | [sound.spec.ts](tests/elements/sound.spec.ts) |

### pages

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| 🟡 | iframe (pages)<br>`iframe` | Runs a 2012 iframe module, a web page that declares ports and talks with postMessage. | [mm-iframe.js](elements/nodes/mm-iframe.js) | [trust.spec.ts](tests/editor/trust.spec.ts) [ui.spec.ts](tests/elements/ui.spec.ts) |

### not in the library

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | singer<br>`chimera-singer` *(new)* | A head that sings lyrics to a melody, in 3D or as a section from the side: a box of lyrics, a voice and a head. It comes from a repository of its own, meemoo-chimera, and is a port of CHIMERA. | [chimera.ts](src/model/chimera.ts) [elsewhere.ts](src/runtime/elsewhere.ts) | [singer.spec.ts](tests/editor/singer.spec.ts) [sound.spec.ts](tests/elements/sound.spec.ts) |
| ➖ | smartphone<br>`ui-smartphone` | A phone as gamepad through muzzley.com. The service is gone. |  |  |

## Runtime and export

Elements, the graph runtime, and pages that run without the editor.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | Elements with typed ports<br>`element-ports` *(new)* | Every node is a custom element: attributes, properties, events, one script tag to use it anywhere. | [mm-element.js](elements/mm-element.js) [ports.js](elements/lib/ports.js) [elements.md](docs/elements.md) | [kernel.spec.ts](tests/elements/kernel.spec.ts) |
| ✅ | Equations on number inputs<br>`equation` | "=x*100" changes incoming values; without x it is just a value. | [mm-element.js](elements/mm-element.js) [expression.js](elements/lib/expression.js) | [kernel.spec.ts](tests/elements/kernel.spec.ts) |
| ✅ | Wire runtime<br>`wire-runtime` *(new)* | &lt;mm-wire> connects ports, breaks feedback loops and reports its status. | [mm-graph.js](elements/mm-graph.js) [ports.js](elements/lib/ports.js) | [kernel.spec.ts](tests/elements/kernel.spec.ts) |
| ✅ | Wiring plain HTML and foreign elements<br>`wire-html` *(new)* | Buttons, inputs, selects and elements with an mmManifest() have ports too. | [ports.js](elements/lib/ports.js) | [kernel.spec.ts](tests/elements/kernel.spec.ts) |
| ✅ | Elements from a module address<br>`element-from-url` *(new)* | Add a custom element by its .js address; the editor asks once per site before running it. One in elements/nodes/ of another repository may build on the elements of Meemoo, and goes into a saved page. | [elements.ts](src/runtime/elements.ts) [elsewhere.ts](src/runtime/elsewhere.ts) [addNode.ts](src/view/addNode.ts) [mm-graph.js](elements/mm-graph.js) | [nodes.spec.ts](tests/editor/nodes.spec.ts) [pages.spec.ts](tests/pages/pages.spec.ts) |
| ✅ | Save as one HTML page<br>`export-html` *(new)* | The page runs by itself, and shows what is on the lid. "Run as page" previews it. | [standalone.ts](src/export/standalone.ts) [link.ts](src/export/link.ts) [embed.ts](src/export/embed.ts) [download.ts](src/export/download.ts) [html.ts](src/model/html.ts) | [animation.spec.ts](tests/editor/animation.spec.ts) [code.spec.ts](tests/editor/code.spec.ts) [files.spec.ts](tests/editor/files.spec.ts) [kinds.spec.ts](tests/editor/kinds.spec.ts) [lid.spec.ts](tests/editor/lid.spec.ts) [list.spec.ts](tests/editor/list.spec.ts) [nodes.spec.ts](tests/editor/nodes.spec.ts) [singer.spec.ts](tests/editor/singer.spec.ts) |
| ✅ | An app has its own look<br>`app-style` *(new)* | CSS written in the source panel and saved in the app. The page has no style but that; the editor's theme stays in the editor. | [SourcePanel.tsx](src/panels/SourcePanel.tsx) [standalone.ts](src/export/standalone.ts) [html.ts](src/model/html.ts) | [animation.spec.ts](tests/editor/animation.spec.ts) [files.spec.ts](tests/editor/files.spec.ts) [lid.spec.ts](tests/editor/lid.spec.ts) |
| ✅ | One script tag<br>`page-loader` *(new)* | In a page of one's own, mm-graph.js loads the elements that are in it, with the nodes and boxes written there. | [mm-graph.js](elements/mm-graph.js) | [pages.spec.ts](tests/pages/pages.spec.ts) |
| ✅ | Saved pages open again<br>`export-reopen` *(new)* | By "open file" or by dropping the file on the canvas. | [html.ts](src/model/html.ts) [open.ts](src/model/open.ts) [AppPanel.tsx](src/panels/AppPanel.tsx) | [files.spec.ts](tests/editor/files.spec.ts) [lid.spec.ts](tests/editor/lid.spec.ts) [list.spec.ts](tests/editor/list.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) |
| ✅ | Apps of 2012 open<br>`import-json` | The JSON format of 2012, from files, gists, paste and browser storage. | [json.ts](src/model/json.ts) [open.ts](src/model/open.ts) | [animation.spec.ts](tests/editor/animation.spec.ts) [camera.spec.ts](tests/editor/camera.spec.ts) [files.spec.ts](tests/editor/files.spec.ts) [groups.spec.ts](tests/editor/groups.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) |

## Wires

Connecting, moving and reading wires.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | Drag to connect<br>`wire-connect` | From either end; dropping on a node picks the best port. | [wiring.ts](src/view/wiring.ts) [Ports.tsx](src/view/Ports.tsx) | [order.spec.ts](tests/editor/order.spec.ts) [wires.spec.ts](tests/editor/wires.spec.ts) |
| ✅ | Only fitting ports accept<br>`wire-types` | Others fade while dragging. | [elements.ts](src/runtime/elements.ts) [wiring.ts](src/view/wiring.ts) | [wires.spec.ts](tests/editor/wires.spec.ts) |
| ✅ | Loose ends<br>`wire-loose` *(new)* | A wire dropped on the canvas stays there and can be plugged in later. | [LooseEnds.tsx](src/view/LooseEnds.tsx) [wiring.ts](src/view/wiring.ts) | [wires.spec.ts](tests/editor/wires.spec.ts) [kernel.spec.ts](tests/elements/kernel.spec.ts) |
| ✅ | Loose end as probe<br>`wire-probe` *(new)* | A loose end shows the values that arrive. | [LooseEnds.tsx](src/view/LooseEnds.tsx) | [wires.spec.ts](tests/editor/wires.spec.ts) |
| ✅ | Add a node from a loose end<br>`wire-quick-add` *(new)* | Click the plug; only nodes that fit are offered. | [QuickAdd.tsx](src/view/QuickAdd.tsx) [Wires.tsx](src/view/Wires.tsx) | [wires.spec.ts](tests/editor/wires.spec.ts) |
| ✅ | Pull a plug<br>`wire-unplug` | Move the wire elsewhere, or leave it loose (2012 removed it). | [Ports.tsx](src/view/Ports.tsx) [wiring.ts](src/view/wiring.ts) | [order.spec.ts](tests/editor/order.spec.ts) [wires.spec.ts](tests/editor/wires.spec.ts) |
| ✅ | Remove a wire<br>`wire-remove` | Double-click, Delete, or the scissors in the port popover. Clicking a wire selects it and brings it to the front. | [Wires.tsx](src/view/Wires.tsx) [Popover.tsx](src/view/Popover.tsx) [keys.ts](src/keys.ts) | [wires.spec.ts](tests/editor/wires.spec.ts) |
| ✅ | The order of wires<br>`wire-order` *(new)* | Which wire of an output hears first, and which into an input has the last word. Each has a place at the port: drag a plug past the others, or use the arrow keys. Kept by saving, undo and sharing. | [wires.ts](src/model/wires.ts) [mm-graph.js](elements/mm-graph.js) [Ports.tsx](src/view/Ports.tsx) [wiring.ts](src/view/wiring.ts) | [order.spec.ts](tests/editor/order.spec.ts) [kernel.spec.ts](tests/elements/kernel.spec.ts) [embed.spec.ts](tests/embed/embed.spec.ts) |

## Ports and values

Seeing and editing what goes into a node.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | Every value in view<br>`port-values` *(new)* | Inputs show their current value, live. | [PortValue.tsx](src/view/PortValue.tsx) [elements.ts](src/runtime/elements.ts) | [wires.spec.ts](tests/editor/wires.spec.ts) |
| 🟡 | Edit values in place<br>`port-edit` | Text of one or more lines, scrubbing numbers, colors, choices, checkboxes and bangs. | [PortValue.tsx](src/view/PortValue.tsx) [TextField.tsx](src/view/TextField.tsx) | [values.spec.ts](tests/editor/values.spec.ts) [wires.spec.ts](tests/editor/wires.spec.ts) [values.spec.ts](tests/elements/values.spec.ts) |
| ✅ | Port popover<br>`port-popover` | Name, type, description, value and wires of one port; connects without dragging. | [Popover.tsx](src/view/Popover.tsx) | [list.spec.ts](tests/editor/list.spec.ts) [wires.spec.ts](tests/editor/wires.spec.ts) |

## Groups

Nesting nodes; the subgraphs of 2012.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | A box is an element<br>`box-kind` *(new)* | Make an element of a group, such as &lt;my-camera>, and use it as often as you like. Its ports are attributes, methods and events. | [kinds.ts](src/model/kinds.ts) [mm-box.js](elements/mm-box.js) [boxes.ts](src/runtime/boxes.ts) | [kinds.spec.ts](tests/editor/kinds.spec.ts) [pages.spec.ts](tests/pages/pages.spec.ts) |
| ✅ | Change all of a kind<br>`box-kind-edit` *(new)* | Go into one of them and change its wiring: the others follow, and nothing in them restarts. | [boxes.ts](src/runtime/boxes.ts) [KindInside.tsx](src/view/KindInside.tsx) | [camera.spec.ts](tests/editor/camera.spec.ts) [kinds.spec.ts](tests/editor/kinds.spec.ts) [order.spec.ts](tests/editor/order.spec.ts) |
| ✅ | Save a box as a module<br>`box-module` *(new)* | my-camera.js makes &lt;my-camera> an element in any page. | [standalone.ts](src/export/standalone.ts) [download.ts](src/export/download.ts) | [kinds.spec.ts](tests/editor/kinds.spec.ts) |
| ✅ | Boxes of the library<br>`box-library` *(new)* | The camera of the library is a box, and so is the singer. An app only uses it, by its tag. Take the lid off to look and to try; make variation turns this one into a box of the app, to be changed. | [scene.ts](src/state/scene.ts) [commands.ts](src/state/commands.ts) [mm-camera.js](elements/nodes/mm-camera.js) | [animation.spec.ts](tests/editor/animation.spec.ts) [bay.spec.ts](tests/editor/bay.spec.ts) [camera.spec.ts](tests/editor/camera.spec.ts) [drafts.spec.ts](tests/editor/drafts.spec.ts) [singer.spec.ts](tests/editor/singer.spec.ts) |
| ✅ | The patch bay of a box<br>`box-ports` *(new)* | Inside a box its ports are rows, the ins at the left and the outs at the right, wired like any other. A wire to it makes a port, one port may go to several nodes, and its name is edited there. | [bay.ts](src/model/bay.ts) [PatchBay.tsx](src/view/PatchBay.tsx) [geometry.ts](src/view/geometry.ts) | [bay.spec.ts](tests/editor/bay.spec.ts) [values.spec.ts](tests/editor/values.spec.ts) |
| ✅ | Group and ungroup<br>`group-make` *(new)* | Nested too. Replaces building subgraphs by hand. | [commands.ts](src/state/commands.ts) [edits.ts](src/model/edits.ts) [keys.ts](src/keys.ts) [ViewPanel.tsx](src/panels/ViewPanel.tsx) | [groups.spec.ts](tests/editor/groups.spec.ts) [lid.spec.ts](tests/editor/lid.spec.ts) [list.spec.ts](tests/editor/list.spec.ts) |
| ✅ | Collapse a group<br>`group-collapse` | A box with the ports that matter; the nodes keep running. | [Groups.tsx](src/view/Groups.tsx) [geometry.ts](src/view/geometry.ts) | [groups.spec.ts](tests/editor/groups.spec.ts) [lid.spec.ts](tests/editor/lid.spec.ts) |
| ✅ | Publish a port<br>`group-publish` | Give a group a port without a wire from outside, by wiring it to the patch bay inside: the input and output nodes of 2012. | [bay.ts](src/model/bay.ts) [PatchBay.tsx](src/view/PatchBay.tsx) | [bay.spec.ts](tests/editor/bay.spec.ts) |
| ✅ | Name a group<br>`group-label` | Edited on the frame of the open group. | [Groups.tsx](src/view/Groups.tsx) | [groups.spec.ts](tests/editor/groups.spec.ts) [values.spec.ts](tests/editor/values.spec.ts) |
| ✅ | Subgraphs of 2012<br>`group-import` | They become collapsed groups. A wire into a subgraph’s "label" input is not carried over. | [json.ts](src/model/json.ts) | [groups.spec.ts](tests/editor/groups.spec.ts) |
| ➖ | View subgraph / back to parent<br>`subgraph-navigation` | Dropped: groups open in place, so there is one canvas. The subgraph, input and output library nodes are replaced by grouping and published ports. |  |  |

## Layout

Arranging the graph automatically.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | Tidy<br>`layout-once` *(new)* | ELK layout with real port positions, as one undoable step (L). | [tidy.ts](src/layout/tidy.ts) [elk.ts](src/layout/elk.ts) | [files.spec.ts](tests/editor/files.spec.ts) [groups.spec.ts](tests/editor/groups.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) |
| ✅ | Keep tidy<br>`layout-continuous` *(new)* | Lays the canvas out again after every change of structure. | [tidy.ts](src/layout/tidy.ts) [ViewPanel.tsx](src/panels/ViewPanel.tsx) | [groups.spec.ts](tests/editor/groups.spec.ts) |

## List

The same document as one column, for phones and for reading along.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | List or canvas<br>`list` *(new)* | One button (V) changes between them; phones start with the list. Each person's own choice: the document holds both, and nodes keep running. | [list.ts](src/view/list.ts) [geometry.ts](src/view/geometry.ts) [camera.ts](src/view/camera.ts) [list.css](themes/base/list.css) | [bay.spec.ts](tests/editor/bay.spec.ts) [lid.spec.ts](tests/editor/lid.spec.ts) [list.spec.ts](tests/editor/list.spec.ts) |
| ✅ | Reorder the list<br>`list-reorder` *(new)* | By the grip or arrow keys. The order is that of the markup, and separate from the places on the canvas. | [reorder.ts](src/view/reorder.ts) [Grip.tsx](src/view/Grip.tsx) [order.ts](src/model/order.ts) | [list.spec.ts](tests/editor/list.spec.ts) [embed.spec.ts](tests/embed/embed.spec.ts) |
| ✅ | Tidy the list<br>`list-tidy` *(new)* | Orders it along the wires, as one undoable step (L). | [order.ts](src/model/order.ts) [tidy.ts](src/layout/tidy.ts) | [list.spec.ts](tests/editor/list.spec.ts) |
| ✅ | Add to the list<br>`list-add` *(new)* | After the selected node, where it is dropped, or beside a loose wire's other end; on the canvas it gets a free spot. | [addNode.ts](src/view/addNode.ts) [QuickAdd.tsx](src/view/QuickAdd.tsx) | [list.spec.ts](tests/editor/list.spec.ts) |
| ✅ | Wires in the list<br>`list-wires` *(new)* | Drawn beside the nodes, short ones inside. | [list.ts](src/view/list.ts) [paths.ts](src/view/paths.ts) | [list.spec.ts](tests/editor/list.spec.ts) [order.spec.ts](tests/editor/order.spec.ts) |

## Canvas and editing

Adding, moving, selecting and undoing.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | Lid on, lid off<br>`lid` *(new)* | One screw changes between the app as a page and its wiring. Both show the same running elements. Every node and group is on the lid of its box or not, and every box has a style of its own. | [Lid.tsx](src/view/Lid.tsx) [Nodes.tsx](src/view/Nodes.tsx) [style.ts](src/model/style.ts) [mm-graph.js](elements/mm-graph.js) [lid.css](themes/base/lid.css) | [animation.spec.ts](tests/editor/animation.spec.ts) [lid.spec.ts](tests/editor/lid.spec.ts) [list.spec.ts](tests/editor/list.spec.ts) [embed.spec.ts](tests/embed/embed.spec.ts) |
| ✅ | Take the lid off a box<br>`box-open` *(new)* | Closed, a group shows its lid, working. Its screw opens it where it stands; the empty hole closes it. The mark beside a screw says what is inside: wiring, or code. | [Screw.tsx](src/view/Screw.tsx) [Groups.tsx](src/view/Groups.tsx) [Nodes.tsx](src/view/Nodes.tsx) [NodeBox.tsx](src/view/NodeBox.tsx) | [lid.spec.ts](tests/editor/lid.spec.ts) |
| ✅ | Go into a box<br>`box-inside` *(new)* | The window becomes that box, with its ports at the sides. A path and Escape lead back. | [view.ts](src/state/view.ts) [camera.ts](src/view/camera.ts) [Lid.tsx](src/view/Lid.tsx) [PatchBay.tsx](src/view/PatchBay.tsx) | [animation.spec.ts](tests/editor/animation.spec.ts) [kinds.spec.ts](tests/editor/kinds.spec.ts) [lid.spec.ts](tests/editor/lid.spec.ts) |
| ✅ | Add from the library<br>`node-add` | By click, drag, search or address. | [LibraryPanel.tsx](src/panels/LibraryPanel.tsx) [library.ts](src/runtime/library.ts) [library.data.ts](src/runtime/library.data.ts) [addNode.ts](src/view/addNode.ts) | [camera.spec.ts](tests/editor/camera.spec.ts) [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Double-click to add<br>`node-quick-add` *(new)* | A search box where you double-click. | [QuickAdd.tsx](src/view/QuickAdd.tsx) [Canvas.tsx](src/view/Canvas.tsx) | [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Move nodes<br>`node-move` | Drag one or several; arrows move by 1, with Shift by 10. | [moving.ts](src/view/moving.ts) [commands.ts](src/state/commands.ts) | [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Sounds have drawings<br>`library-icons` *(new)* | An SVG for each, in the colors of the icons from 2012. | [icons.css](themes/base/icons.css) | [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Only ports<br>`node-bare` *(new)* | A node with nothing to show (`static ui = false`), such as a reverb, is just its title and ports. | [geometry.ts](src/view/geometry.ts) [NodeBox.tsx](src/view/NodeBox.tsx) | [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Resize a node<br>`node-resize` | Corner handle. | [NodeBox.tsx](src/view/NodeBox.tsx) | [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Remove nodes<br>`node-remove` | Trash button or Delete; their wires go too. | [commands.ts](src/state/commands.ts) [edits.ts](src/model/edits.ts) | [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Select<br>`node-select` | Click, shift-click, marquee, select all. | [moving.ts](src/view/moving.ts) [navigation.ts](src/view/navigation.ts) [view.ts](src/state/view.ts) | [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Pan and zoom<br>`canvas-pan-zoom` *(new)* | Wheel, pinch, touch, space-drag, middle button; show all (F, Shift 1), as an app does at first. 2012 only scrolled. | [navigation.ts](src/view/navigation.ts) [camera.ts](src/view/camera.ts) | [look.spec.ts](tests/editor/look.spec.ts) [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Undo and redo<br>`undo` | Every change of the document. 2012 could only undo a removal. | [document.ts](src/state/document.ts) [patch.ts](src/model/patch.ts) | [code.spec.ts](tests/editor/code.spec.ts) [drafts.spec.ts](tests/editor/drafts.spec.ts) [nodes.spec.ts](tests/editor/nodes.spec.ts) [order.spec.ts](tests/editor/order.spec.ts) [embed.spec.ts](tests/embed/embed.spec.ts) |
| ✅ | Copy, cut, paste, duplicate<br>`clipboard` | As HTML, so parts paste into other apps and text editors. | [commands.ts](src/state/commands.ts) [parts.ts](src/model/parts.ts) [keys.ts](src/keys.ts) | [code.spec.ts](tests/editor/code.spec.ts) [kinds.spec.ts](tests/editor/kinds.spec.ts) [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | View a node’s source<br>`node-view-source` | The ⚙ button of a node opens its code beside it. | [TitleBar.tsx](src/view/TitleBar.tsx) [SourcePanel.tsx](src/panels/SourcePanel.tsx) | [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ✅ | Write nodes in the app<br>`node-code` *(new)* | Edit a built-in node to make your own version, or start a new one. Imports existing elements and https modules; saved in the app. | [sources.ts](src/model/sources.ts) [own.ts](src/runtime/own.ts) [SourcePanel.tsx](src/panels/SourcePanel.tsx) [link.ts](src/export/link.ts) | [code.spec.ts](tests/editor/code.spec.ts) [drafts.spec.ts](tests/editor/drafts.spec.ts) [lid.spec.ts](tests/editor/lid.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) [embed.spec.ts](tests/embed/embed.spec.ts) [pages.spec.ts](tests/pages/pages.spec.ts) |
| ✅ | Rename node ids<br>`node-rename` *(new)* | Ids are what wires and the exported HTML show. | [TitleBar.tsx](src/view/TitleBar.tsx) [commands.ts](src/state/commands.ts) [edits.ts](src/model/edits.ts) | [drafts.spec.ts](tests/editor/drafts.spec.ts) [nodes.spec.ts](tests/editor/nodes.spec.ts) [values.spec.ts](tests/editor/values.spec.ts) |
| ✅ | Show/hide node buttons<br>`node-controls-toggle` | The ‹ button in the title bar, as in 2012. | [TitleBar.tsx](src/view/TitleBar.tsx) | untested: every test that removes a node or saves its image goes through it |

## Apps

Saving, opening and sharing.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | Save in the browser<br>`save-local` | Save, copy, list and delete; apps saved by 2012 are listed. | [apps.ts](src/storage/apps.ts) [savedApps.ts](src/shell/savedApps.ts) | [files.spec.ts](tests/editor/files.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) |
| ✅ | Name, title, description<br>`app-info` | Edited in the app panel. | [appParts.tsx](src/panels/appParts.tsx) [commands.ts](src/state/commands.ts) | [files.spec.ts](tests/editor/files.spec.ts) [values.spec.ts](tests/editor/values.spec.ts) |
| ✅ | Insert a saved app<br>`insert-app` | As a collapsed group: the "sub" link of 2012. | [AppPanel.tsx](src/panels/AppPanel.tsx) [parts.ts](src/model/parts.ts) | [files.spec.ts](tests/editor/files.spec.ts) |
| ✅ | Source panel<br>`source` | The app’s HTML and the code of its nodes, in CodeMirror; edits apply back. | [SourcePanel.tsx](src/panels/SourcePanel.tsx) [CodeEditor.tsx](src/panels/CodeEditor.tsx) [codemirror.ts](src/panels/codemirror.ts) | [drafts.spec.ts](tests/editor/drafts.spec.ts) [files.spec.ts](tests/editor/files.spec.ts) [list.spec.ts](tests/editor/list.spec.ts) |
| ✅ | Typed code waits<br>`source-drafts` *(new)* | Until it is applied or reverted, in every file, also with the panel closed; a dot shows where. Leaving asks first. Applying HTML keeps what the canvas changed meanwhile. | [drafts.ts](src/state/drafts.ts) [SourcePanel.tsx](src/panels/SourcePanel.tsx) [patch.ts](src/model/patch.ts) | [drafts.spec.ts](tests/editor/drafts.spec.ts) [embed.spec.ts](tests/embed/embed.spec.ts) |
| ✅ | Example apps<br>`examples` | All six live examples of 2012, and new ones. | [index.ts](src/examples/index.ts) [2012](src/examples/2012) | [animation.spec.ts](tests/editor/animation.spec.ts) [files.spec.ts](tests/editor/files.spec.ts) |
| ✅ | Examples as pages<br>`example-pages` *(new)* | meemoo.org/examples/quartet.html is the example itself: its markup, one script tag, and a picture for links to it. Its screw goes to the editor. The featured ones are in the gallery of meemoo.org. | [examplePages.ts](scripts/examplePages.ts) [pictures.ts](scripts/pictures.ts) [about.ts](src/examples/about.ts) | [folder.spec.ts](tests/editor/folder.spec.ts) [pages.spec.ts](tests/pages/pages.spec.ts) |
| ✅ | Addresses<br>`router` | /example/, /local/, /gist/ and /new, and the same after a # as they were. | [router.ts](src/shell/router.ts) [address.ts](src/shell/address.ts) | [files.spec.ts](tests/editor/files.spec.ts) [folder.spec.ts](tests/editor/folder.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) |
| ✅ | View source of any page<br>`view-source` *(new)* | /view-source?url=https://… opens the first app in that page, if its server lets other sites read it, as GitHub Pages does. | [fromUrl.ts](src/shell/fromUrl.ts) [address.ts](src/shell/address.ts) | [trust.spec.ts](tests/editor/trust.spec.ts) |
| ✅ | Public apps on GitHub<br>`gist` | Open, publish, update and list gists; GitHub login through auth.meemoo.org. | [github.ts](src/shell/github.ts) [AppPanel.tsx](src/panels/AppPanel.tsx) | [files.spec.ts](tests/editor/files.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) |
| ✅ | Warn before losing changes<br>`unsaved-warning` *(new)* | On closing the tab and on changing the address. | [apps.ts](src/storage/apps.ts) [main.tsx](src/shell/main.tsx) | [drafts.spec.ts](tests/editor/drafts.spec.ts) [files.spec.ts](tests/editor/files.spec.ts) [nodes.spec.ts](tests/editor/nodes.spec.ts) |
| ➖ | Collaborate (TowTruck)<br>`collaborate` | Dropped: Mozilla TowTruck is gone. |  |  |
| ➖ | Share to Facebook and Twitter<br>`share-social` | Dropped: share-link buttons; copy the address instead. |  |  |
| ➖ | Install as a web app<br>`webapp-install` | Dropped: iframework.webapp was for the Firefox OS marketplace, and the appcache line was commented out. |  |  |
| ➖ | Usage analytics<br>`analytics` | Dropped: already a commented-out stub in 2012. |  |  |
| ➖ | "You need a modern browser"<br>`browser-check` | Dropped: the postMessage clone test with "Try anyway?"; only &lt;noscript> remains. |  |  |
| 🟡 | Apps run on another origin<br>`trust` *(new)* | Away from the login and saved apps, each in a frame of its own; the camera is allowed per app, while it runs on. | [bridge.ts](src/bridge.ts) [frame.ts](src/shell/frame.ts) [answers.ts](src/shell/answers.ts) [door.ts](src/door.ts) [media.ts](src/media.ts) [origins.ts](src/origins.ts) [allowed.ts](src/model/allowed.ts) | [media.spec.ts](tests/editor/media.spec.ts) [trust.spec.ts](tests/editor/trust.spec.ts) [embed.spec.ts](tests/embed/embed.spec.ts) |

## Images

Getting pictures in, around and out.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | Image shelf<br>`images-shelf` | Keep pictures for this visit; drag them to the canvas or a node. | [ImagesPanel.tsx](src/panels/ImagesPanel.tsx) [images.ts](src/storage/images.ts) [dragImage.ts](src/view/dragImage.ts) | [look.spec.ts](tests/editor/look.spec.ts) |
| ➖ | Drag a picture out of a node<br>`images-drag` | Dropped: it was hidden, and made nodes by surprise. The title bar of a node saves its image. |  |  |
| 🟡 | Public images on Imgur<br>`images-imgur` | Upload goes by way of the shelf. | [imgur.ts](src/shell/imgur.ts) [ImagesPanel.tsx](src/panels/ImagesPanel.tsx) | [look.spec.ts](tests/editor/look.spec.ts) |
| ✅ | Drop files<br>`drop-files` | Images, videos, text files and saved apps. | [dropFiles.ts](src/view/dropFiles.ts) | [look.spec.ts](tests/editor/look.spec.ts) |
| ✅ | Save a node’s image<br>`image-save` | PNG download from the title bar. | [image.js](elements/lib/image.js) [NodeBox.tsx](src/view/NodeBox.tsx) | [look.spec.ts](tests/editor/look.spec.ts) |
| ✅ | Second window<br>`image-popout` | Mirrors a node’s image, for a projector. | [image.js](elements/lib/image.js) [NodeBox.tsx](src/view/NodeBox.tsx) | [look.spec.ts](tests/editor/look.spec.ts) |

## Themes

Looks of the editor, each person's own choice. Apps have their own style.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | Change theme<br>`theme-switch` *(new)* | The choice is remembered. | [index.ts](themes/index.ts) [ViewPanel.tsx](src/panels/ViewPanel.tsx) | [look.spec.ts](tests/editor/look.spec.ts) |
| ✅ | Meemoo 2012<br>`theme-meemoo-2012` | Paper, plugs and fat cables. | [editor.css](themes/meemoo-2012/editor.css) [controls.css](themes/meemoo-2012/controls.css) | [look.spec.ts](tests/editor/look.spec.ts) |
| ✅ | Mac Classic<br>`theme-mac-classic` *(new)* | One bit per pixel. | [editor.css](themes/mac-classic/editor.css) [controls.css](themes/mac-classic/controls.css) | [look.spec.ts](tests/editor/look.spec.ts) |
| ✅ | Windows Me<br>`theme-windows-me` *(new)* | Beveled grey and 3D pipes. | [editor.css](themes/windows-me/editor.css) [controls.css](themes/windows-me/controls.css) | [look.spec.ts](tests/editor/look.spec.ts) |
| ✅ | Blender Nodes<br>`theme-blender` *(new)* | Dark, compact, colored by type. | [editor.css](themes/blender/editor.css) [controls.css](themes/blender/controls.css) | [look.spec.ts](tests/editor/look.spec.ts) |

## Quality and release

What must be true before people rely on it.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| 🟡 | Usable on a phone<br>`mobile` *(new)* | The list, with scrolling and grips; touch pan and pinch on the canvas; bottom panel. | [panel.css](themes/base/panel.css) [navigation.ts](src/view/navigation.ts) | [lid.spec.ts](tests/editor/lid.spec.ts) [list.spec.ts](tests/editor/list.spec.ts) [look.spec.ts](tests/editor/look.spec.ts) [states.spec.ts](tests/editor/states.spec.ts) |
| ⬜ | Firefox and Safari<br>`browsers` *(new)* | Tests run in desktop Chromium only. | [playwright.config.ts](playwright.config.ts) |  |
| ⬜ | Accessibility pass<br>`accessibility` *(new)* | Ports and buttons are labeled, but wiring needs a pointer. | [Ports.tsx](src/view/Ports.tsx) [Wires.tsx](src/view/Wires.tsx) | [states.spec.ts](tests/editor/states.spec.ts) |
| 🟡 | Publish the new app<br>`deployment` *(new)* | Netlify builds dist/ and serves it at app.meemoo.org and run.meemoo.org. The app of before is at 2012.meemoo.org. | [netlify.toml](netlify.toml) [index.html](index.html) | [folder.spec.ts](tests/editor/folder.spec.ts) |

## Together

One app, edited by several people, inside a page of someone else's.

| | Feature | About | Code | Test |
| --- | --- | --- | --- | --- |
| ✅ | Embed the editor<br>`embed` *(new)* | In a frame, or in a build of your own. The page around it brings the shared document and says what is allowed. | [embed.ts](src/embed.ts) [embedded.tsx](src/embedded.tsx) [embedPage.ts](src/embedPage.ts) [around.ts](src/around.ts) [host.ts](src/host.ts) | [embed.spec.ts](tests/embed/embed.spec.ts) |
| ✅ | Shared document<br>`collab` *(new)* | Changes merge field by field; undo takes back only your own. | [share.ts](src/collab/share.ts) [state.ts](src/collab/state.ts) [patch.ts](src/model/patch.ts) | [embed.spec.ts](tests/embed/embed.spec.ts) |
| ✅ | Pointers and selections of others<br>`presence` *(new)* |  | [people.ts](src/collab/people.ts) [People.tsx](src/view/People.tsx) | [embed.spec.ts](tests/embed/embed.spec.ts) |
| ✅ | Write to someone outside<br>`embed-note` *(new)* | A note with the selected nodes, sent to whoever embeds the editor: an agent, for example. | [SharedAppPanel.tsx](src/panels/SharedAppPanel.tsx) | [embed.spec.ts](tests/embed/embed.spec.ts) |
| ✅ | What is wrong with an app<br>`embed-problems` *(new)* | For scripts and agents, who can't see it: tags, attributes, ports and CSS that lead nowhere, by their key in the document. | [check.ts](src/runtime/check.ts) [checkCss.ts](src/runtime/checkCss.ts) [leftOut.ts](src/collab/leftOut.ts) | [embed.spec.ts](tests/embed/embed.spec.ts) |
