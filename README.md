# mechanism_graph

An interactive explorer for KPP chemical mechanisms. It draws a mechanism as a live 3D or 2D graph: species and reactions are nodes, and edges run reactant → reaction → product. It is a simpler, interaction-first take on [MEXPLORER](https://doi.org/10.5194/gmd-17-2419-2024) and runs entirely in the browser.

## Setup

Node 24 and Python come from a conda environment:

```sh
conda env create -f environment.yml
conda activate kpp-mechanism-graph
npm install
```

## Running

```sh
npm run dev <mechanism_stem>                      # looks in mechanisms/
npm run dev <path_to_mechanisms/mechanism_stem>   # any other folder
```

To try it out, run `npm run dev example`: a small, simplified mechanism of methane, ethane and SO2 oxidation, with a radon tracer, that comes with the repository. It is not meant for simulations.

Open the URL it prints. The page reloads when you edit the mechanism files. `npm run build <mechanism_stem>` writes a static version to `dist/`.

## Tests

```sh
npm test                                               # unit tests and checks on the example
npm run test:browser -- <chrome> [screenshot_folder]   # the app in headless Chrome
```

The browser test needs the path to a Chrome or Chromium executable, on macOS usually `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`.

## Input files

| File | Content |
| --- | --- |
| `<mechanism_stem>.spc` | KPP species file |
| `<mechanism_stem>.eqn` | KPP equation file; a unique `<TAG>` on every reaction, or on none (then they are numbered R1, R2, …) |
| `<mechanism_stem>.desc.csv` | species descriptions (optional) |

The supported KPP syntax is described in [docs/mechanism.md](docs/mechanism.md).

### Species descriptions

`<mechanism_stem>.desc.csv` is a comma-separated file with a header and one row per species. Its content appears when you hover over or select a species.

```csv
mechanism_name,common_name,formula,class,origin,lumped,families,smiles,notes
ISOP,isoprene,C5H8,alkene,biogenic,no,,CC(=C)C=C,"Emitted by plants, mostly trees"
NO2,nitrogen dioxide,NO2,inorganic,,no,NOx;NOy,[O][N]=O,
```

| Column | Content |
| --- | --- |
| `mechanism_name` | species name as in the `.spc` (required) |
| `common_name` | free text |
| `formula` | sum formula; gives molar mass, carbon number and O:C ratio |
| `class` | chemical class, free text |
| `origin` | free text |
| `lumped` | `yes`, `no` or empty: whether it stands for several compounds |
| `families` | groups such as NOx, separated by `;` |
| `smiles` | structure; gives the average carbon oxidation state |
| `notes` | free text |

Columns can be in any order, and all except `mechanism_name` can be left out. Species without a row are allowed. Unknown columns and unreadable values stop with an error. Details are in [docs/input-files.md](docs/input-files.md).

## Configuring the view

- **Reaction kinds:** choose which reactions are drawn, grouped by the leading letters of their tag. J, R and H are ticked at the start.
- **Hidden species** appear as text on their reactions instead of as nodes. Default hides the `#DEFFIX` species and OH, HO2, NO, NO2, NO3 and O3, or only the `#DEFFIX` species in a small mechanism where fewer than 10 others would be left; an empty list shows everything.
- **Start species on top** pulls the graph into a top-to-bottom flow.
- **Split hubs** draws each listed species as one small copy per reaction, which untangles the graph.
- **Species of interest** keep a large label.
- **Explore:** click a node or search for a species to light up its products, precursors or both. "Path to" lights the shortest routes from the selected species to another one. "Hide the rest" shows only the lit part, and Esc clears the selection.

One view draws at most 2,000 nodes, species and reactions together. For a larger mechanism, tick fewer kinds or hide more species.

How the view works, and its limitations, are in [docs/graph-view.md](docs/graph-view.md).
