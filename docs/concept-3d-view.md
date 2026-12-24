# Concept: a free, explorable 3D view

**Status: draft for decision, nothing agreed.** If accepted, it replaces the layered 2D view from step 2 as the main view and changes how step 3 (controls) is built.

## Why the current view is hard to read

The default view shows 351 nodes and 734 edges at once. Three causes add up:

1. **Rows force long edges.** Start species sit in the top row and end species in the bottom row, so every pathway is stretched over the full height, and edges that span several rows form wide bands.
2. **The chemistry funnels through a few organic hubs.** Even with OH, HO2, NO, NO2, NO3 and O3 hidden:
   - HCHO is in 69 drawn reactions, CH3O2 in 46, CO in 43 and C2O3 in 39.
   - Every start species except C2H2 and RN222 reaches 49–58 species downstream, within at most 6–8 species steps. DMS gets there too, through HCHO and CH3O2.

   So the mechanism is shallow and densely cross-linked. Any drawing that gives each hub a single position pulls everything towards it.
3. **There is no interaction yet.** You cannot ask "what follows from ISOP?". The view has to show everything at once.

Structure of the default view: one large component (79 species, 234 reactions, 9 of the 10 start species) and six small ones:

- NH3/NH2/NH2O2
- O/O1D
- HNO4
- H2O2
- HONO
- RN222 → PB210

3D only addresses part of cause 1. Causes 2 and 3 need their own answers, so the concept has four parts that can be judged separately.

## 1. Layout: free, force-directed

- Nodes repel each other and edges act as springs. Species that react with each other end up close together. Start and end species keep their colours but have no fixed position.
- Expected picture: HCHO, CH3O2, CO and C2O3 near the centre, with the isoprene, terpene, aromatic, alkane and DMS chemistry as lobes around them, and the small components as islands.
- **Optional "flow" slider.** At 0 the layout is free. Turning it up adds a gentle pull that places each species by its depth, i.e. how many reaction steps it lies downstream of the nearest start species (at most 5 in the default view, and 1 to 2 for most species). Higher values give a top-to-bottom tendency without hard rows. Species that no start species reaches (O, O1D, HNO4, …) feel no pull.
  - The library's built-in top-down mode only works on graphs without cycles, and moguntia has cycles (for example CH3O2 ⇄ CH3O2H). The pull would be our own small force instead.
- **The layout stays live.** Drag a node and its neighbours follow. Changing the hidden list or the reaction kinds adds or removes nodes, and the rest settles while keeping its place, so you don't lose your bearings.

## 2. Dimension: 3D, with a 2D switch

**For 3D:**
- There is more room to pull the lobes apart.
- Rotating the graph shows depth through motion.
- In a classic study, rotation and stereo let people trace paths in graphs about three times larger than in 2D (Ware & Franck 1996, ACM Trans. Graph. 15(2)).

**Against 3D:**
- Nodes hide each other.
- Labels overlap.
- Distances are hard to compare.
- The result can't be printed.

The visualisation literature warns against 3D without a clear gain ("no unjustified 3D", Munzner 2014, *Visualization Analysis and Design*). The same engine also lays out in 2D, so one switch lets you compare both on the real mechanism.

## 3. Hubs: a lever independent of 3D

Metabolic pathway maps have the same problem with "currency metabolites" such as ATP, NADH and H2O. They solve it in two ways:

- **Hide:** the hub becomes a label on each reaction. We already do this for OH, HO2 and the other inorganic hubs.
- **Split (new):** a chosen hub (say HCHO, CH3O2, CO and C2O3) is drawn as a small separate copy at each of its reactions instead of one central node. Hovering or clicking one copy highlights all of them.

I expect splitting to untangle the graph more than 3D does, because it removes the strongest pull in the layout.

## 4. Look and interaction

| Element | Look |
|---|---|
| Start species | blue sphere, larger, slightly glowing, label always shown |
| End species | orange sphere, larger, label always shown |
| Other species | light-grey sphere, label on hover or when the camera is close |
| Reaction | small grey point; hover shows tag, equation and hidden species |
| Edge | thin line; optional particles moving in the reaction direction. Once rates arrive (the `tag,rate` CSV), particle speed and density could show fluxes |

The planned step-3 controls carry over, but as highlighting instead of re-layout:

- Orbit, zoom and pan with the trackpad; auto-rotate on demand.
- **Click a species:** the camera flies to it, and its upstream or downstream neighbourhood up to depth n lights up while the rest fades to faint context.
- **Isolate:** show only the highlighted part and let it settle on its own.
- **Step through:** start at a species and grow its downstream cascade one reaction step at a time, e.g. watch ISOP oxidation unfold.
- Reaction-kind toggles and the hidden-species list stay as agreed.

## What stays, what changes

| Part | Status |
|---|---|
| Parser, classification, `buildGraph` (hidden list, reaction labels), defaults and their tests | unchanged |
| Rendering | new: `3d-force-graph` (MIT, v1.81), built on three.js and `d3-force-3d`. About 1.7 MB minified as a standalone bundle, similar to the ELK worker we ship now |
| Decision "own SVG, no rendering library" | reversed for this view: writing our own WebGL would not be lean |
| ELK layered layout and the SVG view | either kept as a second "2D layered" mode (good for printable figures of a filtered subgraph in the later export step) or deleted |
| Testing | neighbourhoods, depths and hub splitting are plain functions in `src/core`, so unit-testable. Rendering gets headless-Chrome screenshots (WebGL in headless Chrome is to be confirmed) |

## Risks

- **Hubs are not fixed by 3D alone.** With OH and HO2 shown, a 3D layout is a ball as well.
- **Layouts vary.** Force layouts change between runs unless seeded, and they shift when settings change. Keeping positions across changes reduces this.
- **Exact wiring needs interaction.** Reading which edge belongs to which reaction depends on hover and highlighting more than in 2D.
- **Size is not a concern:** the largest view (715 nodes, 1838 edges) is small for WebGL.
- **Publication figures** still need a 2D view.

## Proposed next step: a throwaway prototype

To judge this on the real mechanism, rather than on this text:

- A separate branch `prototype-3d`, never merged and not meant for line-by-line review, about 250 lines.
- Real moguntia data through `src/core`.
- Switches for 3D/2D, the flow slider, splitting hubs on/off, and particles on/off.
- Click to highlight the upstream or downstream neighbourhood at depth 1–3.
- Screenshots plus a short list of what works and what doesn't.

After that you choose between:

- 3D as the main view
- a 2D force-directed view (printable, and maybe enough once hubs are split and highlighting works)
- the layered view plus interaction

## Decisions for you

1. Build the prototype with `3d-force-graph`? This adds three.js and its dependencies, on the prototype branch only.
2. If 3D is adopted, keep the layered 2D view as a second mode, or delete it?
3. Try splitting HCHO, CH3O2, CO and C2O3, or another set of hubs?
