# Stage 2: drawing the graph

Turns the mechanism model from stage 1 into a bipartite graph, lays it out from top to bottom with ELK, and draws it as SVG in the browser. There are no controls yet: the page always shows the default view of moguntia.

## Entry points

- `buildGraph(mechanism, settings)` and `reactionLabel(node)` in `src/core/graph.ts` decide what is drawn.
- `layoutGraph(elk, graph, measure)` in `src/core/layout.ts` places nodes and routes edges. The ELK instance is passed in: the browser runs ELK in a web worker, and the tests run it in-process.
- `src/view/` holds the DOM code: `renderGraph` (SVG), `enablePanZoom` and `renderLegend`.
- `src/main.ts` wires these together with the defaults from `src/core/defaults.ts`.

## What is drawn

- **Settings:** the default is reaction kinds J, R and H, with every `#DEFFIX` species and the hubs OH, HO2, NO, NO2, NO3 and O3 hidden.
- **Species nodes:** species that occur in an active reaction and are not hidden, in order of first appearance.
- **Reaction nodes:** one per active reaction that has at least one visible species.
  - The label lists the participants without a node as `reactants → products`, with `hv` first for photolysis, e.g. `OH →`, `NO → NO2 + HO2`, `hv → HO2 + OH`.
  - A reaction with nothing hidden and no `hv` is a small dot.
- **Edges:** run from each visible reactant to the reaction and from the reaction to each visible product. A species on both sides of a reaction gets both edges.
- **Not drawn:** a reaction whose species are all hidden is not drawn. The legend gives the count.
- **Start and end species:** classified on all active reactions, hidden species included (see `docs/mechanism.md`). Hiding a species never changes which species are start or end species.
- **Validation:** a hidden name that is not declared in the `.spc` throws an error. With an empty hidden list every species is drawn, `#DEFFIX` included.

Moguntia (checked in `verification/02-graph-view/`):

| View | Species | Reactions | Edges | Not drawn |
|---|---|---|---|---|
| J, R, H; `#DEFFIX` + hubs hidden (default) | 89 | 262 | 734 | 12 |
| J, R, H; `#DEFFIX` hidden | 95 | 274 | 1145 | 0 |
| all kinds; `#DEFFIX` hidden | 95 | 613 | 1484 | 0 |
| all kinds; nothing hidden | 102 | 613 | 1838 | 0 |

## Layout

ELK layered, direction down, with `randomSeed` 1, so the same graph always gets the same layout.

| Option | Why |
|---|---|
| Layer constraint `FIRST_SEPARATE` on start species, `LAST_SEPARATE` on end species | puts them alone in the top and bottom rows |
| `separateConnectedComponents: false` | laid out on their own, small components (e.g. RN222 → PB210) would put their end species near the top |
| `nodePlacement.strategy: SIMPLE` | keeps the drawing compact (measurements below) |
| Polyline edge routing | each edge is one `<polyline>` through ELK's bend points |
| Tight edge spacing (4–6 px) | reduces the width taken by bundles of long edges |

Node placement and edge routing measured on the default view, in Node:

| Placement, routing | Size (px) | Time |
|---|---|---|
| default (Brandes-Köpf), polyline | 13 756 × 25 724 | ~1 s |
| default (Brandes-Köpf), orthogonal, tight spacing | 12 314 × 3 050 | ~1 s |
| network simplex, orthogonal, tight spacing | 5 256 × 3 210 | ~150 s |
| **simple, polyline, tight spacing (used)** | **2 894 × 2 859** | **~1 s** |

The polyline router widens the gap between two layers as edges grow flatter, so it is only compact when node placement keeps the drawing narrow.

ELK breaks cycles (e.g. CH3O2 → CH3O2H in R022 and back in R030) by reversing some edges during layering. A reversed edge still points from reactant to reaction or from reaction to product, but it enters its target from below.

Node sizes come from the measured label width (`measure` callback) plus padding. The browser measures with a canvas, using the font constants in `src/view/render.ts`.

## Colours and interaction

| Node | Look |
|---|---|
| Start species | blue `#0072B2` fill, 3 px dark border, white bold label |
| End species | orange `#E69F00` fill, 3 px dark border, black bold label |
| Other species | white fill, thin grey border |
| Reaction | grey pill with the hidden species, or a grey dot |

Blue and orange come from the Okabe & Ito palette, which stays distinguishable with colour-vision deficiencies. The two colours also differ strongly in lightness. All colours are CSS variables in `src/view/style.css`.

- **Pan:** drag.
- **Zoom:** the mouse wheel or a trackpad pinch, centred on the cursor.
- **Fit:** the view fits the drawing on load, and the Fit button restores this. You can zoom out to half the fitted scale and in to 8×.

## Known limitations

- One fixed view. Reaction kinds and the hidden list become controls in step 3.
- Moguntia is compiled into the app. To show another mechanism, change the two `?raw` imports in `src/main.ts`.
- **The full view is dense.** The fitted overview shows the rows and their structure, but labels are only readable when zoomed in. Long edges form wide bands, because simple placement spreads them across each layer. Neighbourhood filtering (step 3) is the remedy.
- Reaction labels leave out coefficients.
- There is no hover, click or selection yet (steps 3 and 4).
- Label widths come from the font constants in `render.ts`. Changing fonts in CSS alone would make labels overflow their boxes. Species are measured in bold, so normal-weight labels get a little extra padding.
- A two-finger trackpad scroll zooms rather than pans: the browser reports it as a wheel event.
- Tested in Chrome only, not in Safari or Firefox.
- The largest view (all kinds, `#DEFFIX` hidden, 708 nodes) takes about 2 s to lay out. The worker keeps the page responsive, but only a "Laying out…" line shows progress.
