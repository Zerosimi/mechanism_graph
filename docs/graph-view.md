# Stages 3 to 5: the force view, its controls and the details panel

Turns the mechanism model from stage 1 into a bipartite graph and draws it as a live force layout in 3D, with a switch to 2D. You explore it by clicking: a species or reaction lights up its neighbourhood and the rest fades. It replaces the layered ELK/SVG view of stage 2, which was hard to read (see "Why this view").

The panel chooses which reaction kinds are drawn and which species are hidden (stage 4); the page starts with moguntia's default view. A box on the right describes the selected species or reaction (stage 5).

## Entry points

- `src/core/` (no DOM, unit-tested):
  - `buildGraph(mechanism, settings)` and `reactionLabel(node)` in `graph.ts` decide what is drawn.
  - `reactionKinds` in `mechanism.ts` lists the kinds for the panel.
  - `neighbourhood` and `flowDepth` are in `neighbourhood.ts`.
  - `speciesReactions` in `details.ts` lists the reactions that lose and produce a species.
  - `splitHubs` and `suggestHubs` are in `split.ts`.
  - `parseSpeciesDictionary` in `speciesDictionary.ts` reads the species descriptions for the details panel and the hover texts.
- `src/view/`:
  - `viewData.ts` (`toViewData`) turns the graph into the node and link objects of 3d-force-graph.
  - `forces.ts` holds the flow and gravity forces, with no DOM, so they are unit-tested.
  - `graphView.ts` (`GraphView`) owns the 3d-force-graph instance, the colour, visibility and label rules, and the library workarounds.
  - `appearance.ts` holds the colours, node sizes and label sprites.
  - `legend.ts` writes the panel header (`renderSummary`) and the kind checkboxes (`renderKinds`).
  - `details.ts` (`renderDetails`) writes the details panel.
- `src/main.ts` reads the files, owns the state (drawn graph, selection, highlight, species of interest) and wires the panel in `index.html`. `applySettings` rebuilds after a change of kinds or hidden list, `rebuild` after a change of split settings, and `updateHighlight` lights the selection and renders its details.

## What is drawn

- **Settings:** the default is reaction kinds J, R and H, with every `#DEFFIX` species and the hubs OH, HO2, NO, NO2, NO3 and O3 hidden.
- **Species nodes:** species that occur in an active reaction and are not hidden, in order of first appearance.
- **Reaction nodes:** one per active reaction that has at least one visible species.
  - The label lists the participants without a node as `reactants → products`, with `hv` first for photolysis, e.g. `OH →`, `NO → NO2 + HO2`, `hv → HO2 + OH`.
  - A reaction with nothing hidden and no `hv` has no label.
- **Edges:** run from each visible reactant to the reaction and from the reaction to each visible product. A species on both sides of a reaction gets both edges.
- **Not drawn:** a reaction whose species are all hidden is not drawn. The panel header gives the count.
- **Start and end species:** classified on all active reactions, hidden species included (see `docs/mechanism.md`). Hiding a species never changes which species are start or end species.
- **Validation:** a hidden name that is not declared in the `.spc` throws an error. With an empty hidden list every species is drawn, `#DEFFIX` included.

Moguntia (`tests/graph.test.ts`; every row is also checked in the browser, `verification/04-controls/`):

| View | Species | Reactions | Edges | Not drawn |
| --- | --- | --- | --- | --- |
| J, R, H; `#DEFFIX` + hubs hidden (default) | 89 | 262 | 734 | 12 |
| J, R, H; `#DEFFIX` hidden | 95 | 274 | 1145 | 0 |
| all kinds; `#DEFFIX` hidden | 95 | 613 | 1484 | 0 |
| all kinds; nothing hidden | 102 | 613 | 1838 | 0 |

## Reaction kinds and hidden species

- **Reaction kinds:** one checkbox per kind in the `.eqn` (`reactionKinds`), in order of first appearance, labelled with its number of reactions, e.g. `D (56)`. Hovering shows the first reaction of the kind, e.g. `D001: O3 = DEPOSITION`. `DEFAULT_ACTIVE_KINDS` (J, R, H) are ticked at start; a default kind the mechanism lacks stays unticked. Start and end species are classified on the ticked kinds, so with E ticked moguntia has no start species, and the flow pull has nothing to act on.
- **Hidden species:** names separated by commas or spaces. Enter, or leaving the box, applies the list. Default restores `defaultHidden` (every `#DEFFIX` species plus those of `DEFAULT_HIDDEN_HUBS` that the mechanism declares). An empty list draws every species. A name that is not declared in the `.spc` shows the error under the box, and the graph stays as it was.
- **Why that default:** drawn as nodes, the `#DEFFIX` placeholders (AIR, DUMMY, EMISSION, DEPOSITION, TRANSPORT) become hubs that connect almost every species. The small inorganic hubs spread every neighbourhood: with OH, HO2, NO, NO2, NO3 and O3 shown, two steps downstream of ISOP reach 70 of 95 species, against 30 with them hidden. They are also in more reactions than any organic hub: with J, R and H and only `#DEFFIX` hidden, HO2 is in 120, OH in 112, NO2 in 70 and HCHO in 69 (`verification/04-controls/reference_hubs.py`).
- **After a change**, `applySettings` rebuilds the base graph and recomputes the flow depth, the roles and the summary.
  - Nodes keep their positions. A new node starts at the old position of its first neighbour that was drawn before: a new hub copy at its reaction, a new D, E, TI or TO reaction at its species. A node without such a neighbour starts where d3 puts it, on a spiral around the centre.
  - The hub field takes the new suggestions only if it still holds the last ones; a list you typed stays. If a listed hub is no longer a species node, its error shows under the field and the graph is drawn unsplit.
  - A selection whose node is no longer drawn is cleared, and the species of interest are checked again.

## Why this view

The layered view put start species in the top row and end species in the bottom row. That stretched every pathway over the full height, and edges spanning several rows formed wide bands. Two further causes made the picture dense, and each part of this view answers one of the three:

- **Rows force long edges → free force layout.** Nodes repel each other and edges act as springs, so species that react with each other end up close together. Start and end species keep their colours but have no fixed place. The optional flow pull restores a top-to-bottom tendency without hard rows.
- **The chemistry funnels through a few organic hubs → hub splitting.** Even with OH, HO2, NO, NO2, NO3 and O3 hidden, HCHO is in 69 drawn reactions, CH3O2 in 46, CO in 43 and C2O3 in 39. Any drawing that gives a hub one position pulls everything towards it. Metabolic pathway maps have the same problem with "currency metabolites" such as ATP and H2O, and solve it in the same two ways used here: hide the hub (it becomes text on each reaction) or split it (one small copy per reaction).
- **No interaction → highlighting.** Clicking a node lights up its neighbourhood instead of laying out a new graph, so the picture keeps its shape.

3D gives more room to pull the lobes apart, and rotating shows depth through motion. In a classic study, rotation and stereo let people trace paths in graphs about three times larger than in 2D (Ware & Franck 1996, *ACM Trans. Graph.* 15(2)). Against that, nodes hide each other, labels overlap and distances are hard to compare ("no unjustified 3D", Munzner 2014, *Visualization Analysis and Design*). The same engine lays out in 2D, so the panel has a switch to compare both.

## Forces

3d-force-graph runs d3-force-3d. Its defaults are kept:

- many-body repulsion: strength −30
- link springs: distance 30
- centring
- velocity decay 0.4
- alpha decay 0.0228

The simulation's random source is a fixed linear congruential generator with seed 1, and nodes without a position start on a deterministic spiral. So the same data gives the same layout on the same machine.

Two forces are added in `src/view/forces.ts`. Each tick, a force adds to the velocity of each node in proportion to alpha, the cooling factor that falls from 1 towards 0:

| Force | Rule | Constant and reason |
| --- | --- | --- |
| gravity | `v −= position · GRAVITY · alpha`, on x and y, and on z in 3D | `GRAVITY = 0.05`: keeps the small chains that are not connected to the main graph (O/O1D, NH3, RN222 …) from drifting off. Otherwise they shrink the fitted view |
| flow (switch) | `vy += (target − y) · FLOW_STRENGTH · alpha` with `target = (maxDepth/2 − depth) · FLOW_STEP`, where `maxDepth` is the deepest row among the drawn nodes | `FLOW_STEP = 100` graph units per reaction step: most nodes lie 0.5 to 2.5 steps below a start species, so narrower rows make a thin band. `FLOW_STRENGTH = 0.3`, 3× d3's `forceY` default of 0.1. Both were chosen by eye in the prototype so that the rows show against the springs |

**Flow depth** (`flowDepth`) is the number of reaction steps below the nearest start species: a species reached through one reaction has depth 1, and the reaction between them 0.5. In the default view it is at most 5.5. Nodes that no start species reaches, and all hub copies, have no depth and feel no pull. The library's built-in top-down mode (`dagMode`) needs a graph without cycles, and moguntia has cycles (e.g. CH3O2 ⇄ CH3O2H), so the pull is a force of our own.

The engine stops 15 s after each start (three-forcegraph's `cooldownTime`). It does not stop when alpha gets small, because three-forcegraph sets its alpha minimum to 0. When it stops, the status line says "Layout: settled" and the camera fits the visible nodes. The fit happens once after new data and after a 2D/3D switch. It is skipped if the camera flew to a selected node in the meantime, so that the view does not jump away from it.

## Neighbourhoods and hub splitting

- **One step** is species → reaction → species. "Products" (downstream) follows the edges, "precursors" (upstream) goes against them, and "both" is the union of the two. The selection line names the choice as the menu shows it, e.g. "(products, 2 steps)". The depth choices are 1, 2, 3 or all steps.
- **Clicking a species** selects all of its copies. Clicking a reaction selects that reaction. The selection is kept by name, so it survives a rebuild (e.g. ticking "split hubs").
- **Hub splitting** replaces each chosen hub by one copy per reaction it takes part in (`splitHubs`). A hub on both sides of a reaction gets one copy with both edges. Copies keep the hub's name and role and have the id `<hub id>@<reaction id>`. A new copy starts at its reaction's position, and every other node keeps its position across a rebuild (see "After a change" above).
- **Splitting is off at start.** The hub field holds the 4 species (`SUGGESTED_HUB_COUNT`) that take part in the most drawn reactions of the current view (`suggestHubs`); equal counts go by name. For moguntia these are HCHO, CH3O2, CO and C2O3. The next one is CH3CHO with 29.
- Effect on ISOP downstream, as (all lit nodes, lit species nodes):
  - unsplit: (14, 11) at 1 step, (59, 30) at 2 and (153, 45) at 3
  - split: (14, 11), (71, 47) and (159, 92)

  Splitting stops the spread at the hubs. Their copies light up, but the reactions behind them do not.

## Colours, labels and interaction

| Element | Look |
| --- | --- |
| Start species | large blue sphere `#2166ac`, large bold label |
| End species | large crimson sphere `#b2182b`, large bold label |
| Other species | light-grey sphere `#a8a8a8` |
| Copy of a split hub | small amber sphere `#e6a817` |
| Reaction | small dark-grey sphere `#5f5f5f`, labelled with its hidden species |
| Loss edge (species → reaction) | vermillion `#d55e00` |
| Production edge (reaction → species) | teal `#009988` |

The key in the top-right corner lists these colours under a Nodes and an Edges heading, with other species as "Intermediate species"; its split-hub entry shows only while hub copies are drawn. It reads the colours from `COLOURS` as CSS variables, so they live in one place. The panel on the top left holds the summary and the controls. Every pair of colours that must be told apart keeps an OKLab ΔE of at least 8 under simulated deuteranopia, protanopia and tritanopia. Each edge has an arrowhead halfway along it. With a selection, nodes and edges outside it fade to opacity 0.08.

- **Labels:** without a selection, species are labelled with their mechanism name, and the "label every species" switch turns this off. Reactions and hub copies are labelled only when a selection lights them. Lit labels have a fixed size on screen. Start, end and interest species always keep a large bold label, faded outside a selection.
- **Species of interest:** names typed into the field get the large label, like start and end species. A name that is not a species of the graph shows an error under the field.
- **Hover** shows the name, the formula with subscript digits, the common name, the class and the role, all from `<stem>.desc.csv`. A reaction shows its tag and equation.
- **Mouse:** drag to rotate, right-drag or shift-drag to pan, scroll to zoom. Click a node to select it; the camera flies to it, 400 graph units away. Click the background or press Esc to clear.
- **Hide the rest** shows only the lit nodes.
- **Particles** run along the lit edges in the reaction direction.

## Details panel

The box below the colour key describes the selection. It follows every way of selecting (a click on a node, the search, a link in the box) and disappears with the selection: Esc, a click on the background, or the node being hidden.

- **Species:**
  - its name; then its description from `<stem>.desc.csv`, one line each and empty parts left out: formula and common name; derived quantities (molar mass, carbon number, O:C, average carbon oxidation state; see `docs/input-files.md`); class, origin and "lumped"; families; SMILES; notes (or "no entry in the species dictionary"); then its role. The description is shown only here and, shortened, on hover: it does not colour, filter or hide anything.
  - "Lost in" and "Produced in": the reactions of the ticked kinds with the species on that side, in file order (`speciesReactions`). Each shows its tag as a link and its equation as written in the `.eqn`. A species on both sides of a reaction is in both lists, as it has both edges.
  - a last line that counts its reactions of unticked kinds, by kind, e.g. "Not drawn (unticked kinds): E 1, TI 1, TO 1" for ISOP
  - With hubs split, the details are the same, because selection goes by name. A link to a split hub flies to its first copy.
- **Reaction:**
  - its tag
  - the equation built from the parsed terms: `hv` first for photolysis, coefficient 1 left out, a repeated species summed (`2 HO2`). Drawn species are links; hidden ones are grey, with "hidden" on hover.
  - its kind, its line in the `.eqn` and its rate expression, as text
- Long lists (HCHO: 4 losses, 65 productions) scroll inside the box.

## Library workarounds

All three are in `src/view/graphView.ts`, for three-forcegraph 1.44 inside 3d-force-graph 1.81:

1. **Restarting the simulation.** `d3ReheatSimulation()` throws, because it calls `state.resetCountdown`, which does not exist. Setting the same `graphData` again restarts the simulation with all positions kept (`restart()`).
2. **Objects that appear after the engine stopped.** Nodes and edges shown again when "hide the rest" is turned off would sit at the origin, because objects are only positioned while the engine runs. `refreshPositions` finds the library's inner object in the scene and restarts its countdown 20 ms after a restyle; the library applies property changes after 1 ms.
3. **Arrowhead opacity.** Arrowheads are drawn at 3 times the alpha of their colour, so the arrow colour divides alpha by 3.

## Known limitations

- The mechanism is chosen at start-up (`npm run dev <stem>`, see `docs/input-files.md`) and cannot be changed in the browser.
- The kinds and the hidden list are not kept across a page reload.
- Each ticked or unticked kind rebuilds the graph and restarts the layout, so the camera fits again about 15 s later.
- With D, E, TI and TO ticked, every species carries a fan of reactions that link it only to a hidden placeholder, which crowds the picture.
- **The overview is still a cloud.** The full view becomes readable through highlighting, "hide the rest" and zooming in, not at a glance.
- Splitting leaves many small fragments. A copy shows only its own reaction, so following a path through a split hub needs the highlight.
- **Flow depth is shallow.** End species such as ELVOC, SVOC, MSA and PB210 have depth 1 and H2SO4 depth 2, so under the flow pull they sit near the top rather than at the bottom.
- **Labels can overlap**, e.g. MVK and MACR, which react in similar ways and end up next to each other.
- **The layout depends on the frame rate.** It is deterministic in the number of ticks, but the engine runs for 15 s of wall-clock time. On a slow machine fewer ticks run, and the layout may not have cooled fully when it stops.
- After each restyle the engine ticks for another 15 s (workaround 2). This costs CPU but does not move nodes.
- The build is one 1.8 MB script (three.js and the libraries). Vite warns about the chunk size.
- The details panel has no history: to go back, select the previous node again. Hidden species are plain text in it and cannot be opened.
- The selection line names a reaction by its node id, e.g. `r:R141: 10 species nodes …`.
- Tested only in Chrome: headless with software WebGL (SwiftShader) in `verification/03-force-view/`, `verification/04-controls/` and `verification/05-details/`, plus your manual checks. Not tested in Safari or Firefox.
