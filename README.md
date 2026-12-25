# Meemoo

Hackable web apps: connect cameras, drawings, sliders and effects with wires,
in the browser. https://meemoo.org/

This is the 1.0 rewrite: the same nodes and the same look as in 2012, without
jQuery, and with a new idea at the center: **an app is a web page**. What you
make is saved as one HTML file that runs by itself and opens in the editor again.

```html
<mm-graph>
  <mm-ui-hslider id="size" value="60" max="140"></mm-ui-hslider>
  <mm-image-circle id="circle" fill="#29C6AD"></mm-image-circle>
  <mm-wire from="size" out="value" to="circle" in="r"></mm-wire>
</mm-graph>
```

Every node is a custom element without dependencies, so it also works outside of
Meemoo:

```html
<script type="module" src="elements/mm-graph.js"></script>
<script type="module" src="elements/nodes/mm-ui-hslider.js"></script>
<script type="module" src="elements/nodes/mm-image-circle.js"></script>
```

## Develop

Node 22 or newer.

```sh
npm install
npm run dev       # http://localhost:8010
npm run check     # formatting, types, node rules, feature catalog
npm test          # Playwright; first time: npx playwright install chromium
npm run build     # dist/, a static site
npm run test:build  # the editor's tests against that
npm run widget    # dist-widget/meemoo.html, for Pi Roam
```

## Find your way

- [FEATURES.md](FEATURES.md): everything the app does, where it lives, and what is left to do
- [docs/architecture.md](docs/architecture.md): how the parts fit, and why
- [docs/elements.md](docs/elements.md): how to write a node
- [widget/README.md](widget/README.md): editing together, with people and agents
- [docs/presentation/](docs/presentation/index.html): the rewrite as slides

## Credits

By [Forrest Oliphant](https://forresto.com/), with help from Media Lab Helsinki,
NLnet Foundation, The Shuttleworth Foundation and Mozilla/Eyebeam Open(Art).
Library icons by soulfulsock. Wiring contract from
[meemoo-elements](https://github.com/meemoo/meemoo-elements).

You may use Meemoo under the MIT License (recommended, `LICENSE-MIT.txt`) or the
GNU Affero General Public License version 3 (`LICENSE-AGPL.txt`).
