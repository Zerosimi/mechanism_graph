# The graph view

The app turns the mechanism model ([mechanism.md](mechanism.md)) into a bipartite graph and draws it as a live force layout in 3D, with a switch to 2D. The panel on the left chooses what is drawn. Selecting a species or reaction lights up its neighbourhood, fades the rest and describes the selection in a box on the right.

## Code

- `src/core/` (no DOM):
  - `graph.ts`: `buildGraph` decides what is drawn, `reactionLabel` writes the text on a reaction.
  - `defaults.ts`: the default kinds, hidden species and number of suggested hubs, and the size limit of a view.
  - `neighbourhood.ts`: `neighbourhood` and `flowDepth`.
  - `split.ts`: `splitHubs`, `suggestHubs`, and `onSplitGraph`, which maps lit ids onto a graph with split hubs.
  - `path.ts`: `shortestRoutes` between two species.
  - `details.ts`: `speciesReactions` lists the reactions that lose and produce a species.
- `src/view/`:
  - `graphView.ts` owns the 3d-force-graph instance, the colour, visibility and label rules, and the library workarounds.
  - `viewData.ts` turns the graph into the library's node and link objects.
  - `forces.ts` holds the flow and gravity forces.
  - `appearance.ts` holds the colours, node sizes, label sprites and the photolysis diamond.
  - `legend.ts` writes the panel header and the kind checkboxes, `details.ts` the details panel.
  - `text.ts` holds small text helpers shared by these files and `main.ts`.
- `src/main.ts` reads the files, owns the state and wires the panel in `index.html`. `applySettings` rebuilds after a change of kinds or hidden species, `rebuild` after a change of split settings, and `updateHighlight` lights the selection and renders its details.

## What is drawn

- **Species nodes:** species that occur in an active reaction and are not hidden.
- **Reaction nodes:** one per active reaction with at least one visible species. Its label lists the participants without a node as `reactants → products`, with `hv` first for photolysis, e.g. `OH →`, `NO → NO2 + HO2`, `hv → HO2 + OH`. If there are none, it has no label.
- **Edges:** from each visible reactant to the reaction, and from the reaction to each visible product. A species on both sides of a reaction gets both edges. Two species are never connected directly.
- **Not drawn:** reactions whose species are all hidden. The panel header gives their number.
- **Start and end species** are classified on all active reactions, hidden species included, so hiding a species never changes them.

## Reaction kinds and hidden species

- **Reaction kinds:** one checkbox per kind in the `.eqn`, labelled with its number of reactions. Hovering shows the first reaction of the kind. J (photolysis) and R (thermal reactions) are ticked at the start, as far as the mechanism has them. A mechanism with neither starts with every kind ticked, which can be over the size limit.
- **Hidden species:** names separated by commas or spaces. Enter, or leaving the box, applies the list. An undeclared name shows an error under the box, and the graph stays as it was. An empty list draws every species.
- **Default** restores the starting list: every `#DEFFIX` species, plus those of OH, HO2, NO, NO2, NO3 and O3 that the mechanism declares. These take part in so many reactions that, drawn as nodes, they connect almost everything and hide the structure of the rest. In a small mechanism, where hiding them would leave fewer than 10 of the species that take part in reactions (`MIN_SPECIES_LEFT` in `src/core/defaults.ts`), the default hides the `#DEFFIX` species only.
- **After a change:**
  - Nodes keep their positions. A new node starts at the old position of its first neighbour that was drawn before, or where the simulation puts it if it has none.
  - The hub field takes new suggestions only if it still holds the last ones; a list you typed stays.
  - A selection whose node is no longer drawn is cleared.

## Size limit

- **One view draws at most 2,000 nodes**, species and reactions together (`MAX_DRAWN_NODES` in `src/core/defaults.ts`, checked by `checkDrawnSize`). The force layout computes every node in every frame, and larger views become too slow to explore.
- **At the start**, a default view that is too large draws nothing. The error box gives its size, and the panel stays usable, so fewer kinds or more hidden species can bring it under the limit. The error box closes when they do.
- **After a change of kinds or hidden species**, a view that is too large shows an error under the hidden list, and the graph stays as it was. The checkboxes and the list keep what you set.
- **Split hubs** add one copy per reaction. If the copies make the view too large, an error shows under the hub field and the graph is drawn unsplit.

## Why this view

- **Free force layout:** nodes repel each other and edges act as springs, so species that react with each other end up close together. Fixed rows would stretch every pathway over the full height.
- **Hiding and splitting hubs:** a few species take part in a large share of the reactions, and a hub with one position pulls everything towards it. Metabolic pathway maps have the same problem with ATP and H2O and solve it in the same two ways: hide the hub, or draw one copy per reaction.
- **Highlighting instead of a new layout:** the picture keeps its shape while you explore.
- **3D with a 2D switch:** 3D gives more room, and rotating shows depth through motion (Ware & Franck 1996, *ACM Trans. Graph.* 15(2)). Against that, nodes hide each other and distances are hard to compare (Munzner 2014, *Visualization Analysis and Design*).

## Forces

3d-force-graph runs d3-force-3d. Its defaults are kept: many-body repulsion (strength −60 in 3D, −30 in 2D), link springs (distance 30), centring, velocity decay 0.4 and alpha decay 0.0228.

`src/view/forces.ts` adds two forces. On each tick, a force adds to the velocity of each node in proportion to alpha, the cooling factor that falls from 1 towards 0:

| Force | Rule | Constants |
| --- | --- | --- |
| gravity | `v −= position · GRAVITY · alpha`, on z only in 3D | `GRAVITY = 0.05` keeps small disconnected parts from drifting off, which would shrink the fitted view |
| flow (switch) | `vy += (target − y) · FLOW_STRENGTH · alpha` with `target = (maxDepth/2 − depth) · FLOW_STEP` | `FLOW_STEP = 100` graph units per reaction step, `FLOW_STRENGTH = 0.3`; both chosen by eye so that the rows show against the springs |

**Flow depth** is the number of reaction steps below the nearest start species: a species reached through one reaction has depth 1, and the reaction between them 0.5. `maxDepth` is the deepest row drawn. Nodes that no start species reaches, and all hub copies, have no depth and feel no pull. The library's own top-down mode (`dagMode`) is not used because it needs a graph without cycles.

The simulation stops 15 s after its last start (`cooldownTime`). The status line then says "Layout: settled", and after new data or a 2D/3D switch the camera fits the visible nodes. The fit is skipped if the camera flew to a selected node in the meantime.

## Neighbourhoods and hub splitting

- **One step** is species → reaction → species. "Products" follows the edges, "precursors" goes against them, and "both" is the union of the two. The menus start at "both" and 1 step: the reactions that make and consume the selection, and their species.
- **The selection** is kept by name, so it survives a rebuild. Selecting a species selects all of its copies.
- **Hub splitting** replaces each listed hub by one copy per reaction it takes part in. A hub on both sides of a reaction gets one copy with both edges. If a listed name is not a species node, an error shows under the field and the graph is drawn unsplit.
- **Splitting stops the spread at the hubs:** their copies light up, but the reactions behind them do not.
- **Splitting is off at the start.** The hub field suggests the four species in the most drawn reactions.

## Path between two species

- **Path to** takes a species name, in any case. With a species selected, it lights every shortest route from the selection to that species instead of the neighbourhood. The direction and depth menus are greyed out while a path is shown.
- **A route** follows the edges, reactant → reaction → product, and its length counts reaction steps. A node is on a shortest route if its distance from the start plus its distance to the target is the route length. Two breadth-first searches find all such nodes.
- **Only drawn species connect.** Routes do not pass through hidden species, or the oxidants would link almost everything in one or two steps. Showing a hidden species again opens routes through it.
- **Split hubs do not cut routes:** the search runs on the graph before splitting, and lights the copies of a hub that sit on a route reaction.
- **Details panel:** the number of steps and routes, then at most 5 routes (`MAX_LISTED_ROUTES` in `src/main.ts`) with their species and reactions as links, then "+N more". Without a route it says so, and gives the length of the route the other way if there is one.
- **The path ends** with any new selection (a click, a search, a link in the panel, Esc) and when the field is emptied. A target that is no longer drawn after a change of kinds or hidden species is dropped.

## Colours, labels and interaction

| Element | Look |
| --- | --- |
| Start species | large blue sphere, large bold label |
| End species | large crimson sphere, large bold label |
| Other species | dark-grey sphere |
| Copy of a split hub | small amber sphere; blue or crimson if the hub is a start or end species |
| Reaction | small light-grey sphere, labelled with its hidden species |
| Photolysis reaction (`hv` among its reactants) | light-grey diamond, a little larger than other reactions so that its shape shows |
| Loss edge (species → reaction; also a product with a negative coefficient) | vermillion |
| Production edge (reaction → species) | teal |

The colours are defined once, in `COLOURS` (`src/view/appearance.ts`), and the colour key reads them from there. They were chosen to stay distinguishable under simulated colour blindness.

The diamond is an octahedron, which looks like a diamond from every side, in 3D and in 2D. It replaces the library's sphere, so the library's node colour does not reach it: `graphView.ts` colours and fades it itself on every restyle. Photolysis is read from the equation, not from the tag, so it is marked in any mechanism.

- **Labels:** without a selection, "Label every species" switches the species labels. Reactions and hub copies are labelled only when a selection lights them. Start species, end species and species of interest always keep a large bold label, faded outside a selection.
- **Hover:** a species shows its name, formula, common name, class and role; a reaction shows its tag and equation.
- **Mouse:** drag to rotate, right-drag or shift-drag to pan, scroll to zoom. Click a node to select it and fly to it. Click the background or press Esc to clear the selection.
- **Search** takes a full species name; upper and lower case do not matter. The field shows the selected species however it was selected, and is empty when a reaction or nothing is selected.
- **Hide the rest** shows only the lit nodes. **Particles** run along the lit edges in the reaction direction.

## Details panel

- **Species:** its name, its description and derived quantities ([input-files.md](input-files.md)) and its role, then the reactions of the ticked kinds that lose and produce it, in file order. A species on both sides of a reaction is in both lists. A last line counts its reactions of unticked kinds.
- **Loss summary:** under the losses, one line groups them by partner, e.g. `with hv (2) · OH (1)`.
  - Partners are the other reactants as written, with `hv` for photolysis. A third body written as `+ M` counts; species in braces are KPP comments and do not.
  - A self-reaction such as `HO2 + HO2` reads "itself", and a reaction without other reactants reads "no partner". A loss through a negative product has all reactants as partners.
  - Groups with the most reactions come first, ties in file order, at most 5 (`MAX_PARTNER_GROUPS` in `src/view/details.ts`), then "+N more". Drawn partners are links and hidden ones are grey.
- **Reaction:** its tag, its equation, its kind, its line in the `.eqn` and its rate expression. Drawn species are links and hidden ones are grey.
- **Links** select the species or reaction, as a click on its node does. A link to a split hub flies to its first copy.

## Library workarounds

All three are in `src/view/graphView.ts`, for three-forcegraph 1.44 inside 3d-force-graph 1.81. Check them when upgrading.

1. **Restarting the simulation.** `d3ReheatSimulation()` throws, because it calls `state.resetCountdown`, which does not exist. Setting the same `graphData` again restarts the simulation with all positions kept (`restart`).
2. **Objects that appear after the simulation stopped.** Nodes and edges shown again when "hide the rest" is turned off would sit at the origin, because objects are only positioned while the simulation runs. `refreshPositions` finds the library's inner object in the scene and restarts its countdown.
3. **Arrowhead opacity.** Arrowheads are drawn at 3 times the alpha of their colour, so the arrow colour divides alpha by 3.

## Known limitations

- The full graph of a large mechanism is a dense cloud. It becomes readable through highlighting, "hide the rest" and zooming in.
- A mechanism whose default view is over the size limit starts with an empty panel header.
- Kinds that link most species to a placeholder, such as emission or deposition, crowd the picture with one extra reaction per species.
- With hubs split, following a path through a hub needs the highlight, because each copy shows only its own reaction.
- A path lights its nodes, and an edge lights when both its ends do, so an edge between two route nodes can light even if it is on no route.
- The shortest route counts reaction steps, not importance: without rates, a minor branch and the main channel weigh the same.
- Flow depth counts from the nearest start species, so an end species can sit near the top under the flow pull.
- Labels can overlap.
- In a zoomed-out view of many nodes, a photolysis diamond is hard to tell from a reaction sphere; zoom in or select to see it.
- Settings are not kept across a page reload.
- Every change of kinds, hidden species or split settings restarts the layout, and the camera fits again when it settles, also if you rotated or zoomed by hand.
- The layout runs for 15 s of real time, so it can differ between a fast and a slow machine.
- After each change of highlight or display, the simulation ticks for another 15 s. This costs CPU but does not move nodes noticeably once the layout has settled.
- The details panel has no history, and hidden species cannot be opened from it.
- The loss summary sees only partners written outside braces: `N2O5 {+ H2O} = 2 HNO3` reads "no partner".
- The build is one script of about 1.8 MB.
- Tested only in Chrome on macOS.
