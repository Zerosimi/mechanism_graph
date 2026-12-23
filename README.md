# KPP mechanism graph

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

`npm run dev` starts the app; open the URL it prints. Drag to pan, use the mouse wheel or a trackpad pinch to zoom, and press Fit to see the whole graph again. `npm run build` writes a static build to `dist/`.

## Development

- `npm test` runs all tests.
- `npm run typecheck` checks the TypeScript types.
- `sh verification/01-parser/run.sh` reproduces the parser checks in `verification/01-parser/REPORT.md`.
- `sh verification/02-graph-view/run.sh <chrome-executable>` reproduces the graph-view checks in `verification/02-graph-view/REPORT.md`, including a run of the built app in headless Chrome.

## Input files

A mechanism is a KPP species file (`.spc`) and equation file (`.eqn`); `mechanisms/` holds the MOGUNTIA example. The accepted syntax and its limitations are in `docs/mechanism.md`.
