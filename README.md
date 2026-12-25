# mechanism_graph

This repo should be an interactive visualization tool for the chemical mechanism for KPP based on graph theory. Similar to MEXPLORER (https://doi.org/10.5194/gmd-17-2419-2024) but more simple and the focus being on the interactive exploration of the mechanism.

The mexplorer source code can be found under context

## Setup

The project's Node (24) and Python come from a conda environment:

```sh
conda env create -f environment.yml
conda activate kpp-mechanism-graph
npm install
```

## Running

`npm run dev` starts the app; open the URL it prints. `npm run build` writes a static build to `dist/`.

The app draws the mechanism as a live 3D force layout: species and reactions are nodes, and edges run reactant → reaction → product. Loss edges (species → reaction) are vermillion and production edges (reaction → species) green.

- **Move around:** drag to rotate, right-drag or shift-drag to pan, scroll or pinch to zoom. Fit shows the whole graph again.
- **Explore:** click a species or reaction, or type a species name and press Enter. Its neighbourhood lights up (its products, its precursors or both, 1–3 steps or all) and the rest fades. Click the background or press Esc to clear. "Hide the rest" shows only the lit part.
- **Reaction kinds:** tick the kinds of reaction to draw (by tag prefix: J, R, H, … for moguntia). Each shows its number of reactions; hover for its first reaction. Start and end species are recomputed for the ticked kinds.
- **Hidden species** are drawn as text on their reactions instead of as nodes. Edit the list and press Enter, clear it to see the whole mechanism, or press Default to get back the `#DEFFIX` species plus OH, HO2, NO, NO2, NO3 and O3.
- **Details:** the box below the colour key describes the selection. A species shows its formula, name, role and the reactions that lose and produce it; a reaction shows its equation, kind, line in the `.eqn` and rate expression. Click a reaction or species there to select it.
- **Hover** over a node for its formula, common name and category (from `mechanisms/species_dictionary.csv`), or a reaction's equation.
- **Species of interest** keep a large label, like start and end species.
- **Split hubs** draws each listed hub as one small copy per reaction, so the few species in most reactions stop pulling everything together. The field is pre-filled with the four species in the most drawn reactions, and follows the kinds and hidden list until you type your own.
- **Flow** pulls start species to the top and each reaction step further down. **2D** flattens the layout.

How the view works, and its limitations, are in `docs/graph-view.md`.

## Development

- `npm test` runs all tests.
- `npm run typecheck` checks the TypeScript types.
- `sh verification/01-parser/run.sh` reproduces the parser checks in `verification/01-parser/REPORT.md`.
- `sh verification/04-controls/run.sh <chrome-executable>` reproduces the checks of the force view and its controls in `verification/04-controls/REPORT.md`, including a run of the built app in headless Chrome.
- `sh verification/05-details/run.sh <chrome-executable>` reproduces the details-panel checks in `verification/05-details/REPORT.md` the same way.

## Input files

A mechanism is a KPP species file (`.spc`) and equation file (`.eqn`); `mechanisms/` holds the MOGUNTIA example. The accepted syntax and its limitations are in `docs/mechanism.md`.
