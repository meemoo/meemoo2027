# Meemoo

Hackable web apps: connect cameras, drawings, sliders and effects with wires,
in the browser: https://app.meemoo.org/

This is the 2.0 rewrite: the same nodes and the same look as in 2012, without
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
Meemoo. With this in a page, what is in it loads by itself, as in the
[examples](https://meemoo.org/examples/hello.html):

```html
<script type="module" src="https://cdn.jsdelivr.net/gh/meemoo/meemoo2027@2/elements/mm-graph.js"></script>
```

## Develop

Node 22 or newer.

```sh
npm install
npm run dev       # http://localhost:8010
npm run check     # formatting, types, node rules, borders between folders, feature catalog
npm test          # Playwright; first time: npx playwright install
npm run build     # dist/, a static site
npm run pictures  # finishes the examples: their page, and the pictures that are missing (delete one for a new one)
npm run pages -- ../meemoo.github.io  # the featured examples and their gallery, into the site of meemoo.org
npm run test:build  # the editor's tests against that
```

## Release

```sh
npm version patch  # or minor, or major: the version, the examples that name it, and the commit
git push
```

Once its checks are green, GitHub tags it, and jsDelivr serves the tag. Then
`npm run pages -- ../meemoo.github.io`, and commit and push there.
Which examples are featured, and their order, is in `src/examples/about.ts`.

## Find your way

- [FEATURES.md](FEATURES.md): everything the app does, where it lives, and what is left to do
- [docs/architecture.md](docs/architecture.md): how the parts fit, and why
- [docs/elements.md](docs/elements.md): how to write a node
- [docs/embedding.md](docs/embedding.md): the editor in a page of yours, to edit together
- [docs/presentation/](docs/presentation/index.html): the rewrite as slides
- [docs/brand/](docs/brand/index.html): the logo, the icons, the type and the colors

## History

Meemoo began in 2011. The first commit here is that app as it was before this rewrite;
its own history is at [meemoo/meemooapp](https://github.com/meemoo/meemooapp), and it
still runs at https://2012.meemoo.org/. The rewrite was made with AI, in December 2026.

## Credits

By [Forrest Oliphant](https://forresto.com/), with help from Media Lab Helsinki,
NLnet Foundation, The Shuttleworth Foundation and Mozilla/Eyebeam Open(Art).
Logo and library icons by Matthias Brown (soulfulsock). Wiring contract from
[meemoo-elements](https://github.com/meemoo/meemoo-elements).

You may use Meemoo under the MIT License (recommended, `LICENSE-MIT.txt`) or the
GNU Affero General Public License version 3 (`LICENSE-AGPL.txt`).
