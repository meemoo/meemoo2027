# For agents (and people in a hurry)

- **What exists and what is left:** `features.json` is the map and the to-do
  list. Look up a feature there to find its code and tests. When you add or
  change one, edit it and run `npm run features`.
- **How it fits together:** `docs/architecture.md`. **Nodes:** `docs/elements.md`.
- **Before you finish:** `npm run check && npm test`; after touching a worker, or how
  files are built, `npm run test:build` too. Test titles end with the
  ids of the features they cover: `test('… [wire-loose]', …)`.
- **A release:** `npm version patch` (or `minor`, `major`) and push. GitHub makes the tag once it is green; never tag by hand.

Rules that keep the design intact. `npm run check` holds what a script can see of 1 to 4 and 6;
a new exception goes in `scripts/check-borders.ts`, with its reason:

1. `elements/` never imports from `src/`, and has no dependencies. Exported
   pages contain these files as they are.
2. The document (`src/model/doc.ts`) is plain immutable data. Change it with
   `edit()`, or `beginGesture()` for drags. Nothing derived goes in it.
   `src/model/` stays pure; signals live in `src/state/`.
3. Positions, on the canvas and in the list, come from `src/view/geometry.ts`, never from measuring the page.
4. Don't move live elements in the DOM: a camera or iframe would restart. Order
   on the canvas is `z-index`, in the list it is `order`. Only `src/view/Nodes.tsx` moves
   them, when they change groups or their place in the list, and there only as they run.
5. A theme is CSS plus the metrics in `themes/index.ts`. No theme checks in views,
   except through `metrics`. Layers decide which rule wins, never specificity.
6. An app can come from anyone, and its code runs. So the login and saved apps stay in
   `src/shell/`, on another origin, and the editor reaches them only through
   `src/bridge.ts`. Never trust a message there, and never add one that reads something
   private. `tests/editor/trust.spec.ts` attacks this; add to it when you add a way out.
   A new page that runs apps starts with `runsApps()` of `src/origins.ts`, as `embed.html`
   does: every file is served beside the login too. `tests/embed/` attacks that one.
7. No prose in the interface. Make it just work, so that nothing needs explaining: do the likely
   thing, and let undo take it back. If words are really needed, they go in a tooltip.
8. Hold onto attribution. An app's source always says who made it (`data-author`) and what it came
   from (`data-parents`, oldest first, the closest one last): a family tree of forks is to grow
   from that. It stays in the source; the lid needn't show it.
