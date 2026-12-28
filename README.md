# mechanism_graph

An interactive explorer for KPP chemical mechanisms. It draws a mechanism as a live 3D or 2D graph: species and reactions are nodes, and edges run reactant → reaction → product. It is a simpler, interaction-first take on [MEXPLORER](https://doi.org/10.5194/gmd-17-2419-2024) and runs entirely in the browser.

Try it on the example mechanism: <https://zerosimi.github.io/mechanism_graph/>

## Contents

- [Setup](#setup)
- [Running](#running)
- [Tests](#tests)
- [Input files](#input-files)
  - [Species descriptions](#species-descriptions)
- [Using the app](#using-the-app)
  - [Reading the graph](#reading-the-graph)
  - [Exploring](#exploring)
  - [Changing what is drawn](#changing-what-is-drawn)
- [Licence](#licence)

## Setup

It needs [Node.js](https://nodejs.org) 22.12 or later. The tests run on the even-numbered releases only (22, 24, 26, …), as Vitest does not support Node 23 or 25. In the repository folder:

```sh
npm install
```

With conda, `environment.yml` provides Node 24, and Python for regenerating the reference outputs of the tests ([docs/input-files.md](docs/input-files.md)):

```sh
conda env create -f environment.yml
conda activate mechanism_graph
npm install
```

## Running

```sh
npm run dev <mechanism_stem>                      # looks in mechanisms/
npm run dev <path_to_mechanisms/mechanism_stem>   # any other folder
```

To try it out, run `npm run dev example`: a small, simplified mechanism of methane, ethane and SO2 oxidation, with a radon tracer, that comes with the repository. It is not meant for simulations.

Open the URL it prints. The page reloads when you edit the mechanism files.

`npm run build <mechanism_stem>` writes a static version to `dist/`, with the mechanism built in. It runs in any browser without Node, but from a web server: `npm run preview` serves it locally, and a static host such as GitHub Pages online. Opening `dist/index.html` from disk does not work.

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

## Using the app

### Reading the graph

- **Species** are spheres, **reactions** the small grey dots between them; **photolysis** reactions are grey diamonds. An orange arrow runs from each reactant into its reaction (loss), a teal one from the reaction to each product (production). Two species are never linked directly.
- **Blue** species are only consumed (start species), **crimson** ones only produced (end species); all others are dark grey. The key at the top right repeats this.
- **Hover** over a reaction for its equation, or over a species for its formula, common name and class (from the species descriptions, if the mechanism has them).
- **Move around:** drag to rotate, right-drag or Shift-drag to pan, scroll to zoom. **Fit** brings everything back into view, and **2D** flattens the graph.

### Exploring

- **Click a species**, or type its name under Explore. Its reactions and their species light up and the rest fades. The two menus set how far: products, precursors or both, and 1 to all steps.
- **The panel on the right** describes the selection: what the species is, which partners destroy it (e.g. `with hv (2) · OH (1)`), and every reaction that consumes or produces it. Click a name or tag there to move on.
- **Path to:** with a species selected, type a second species to light the shortest routes from the first to the second. The panel lists them.
- **Hide the rest** shows only the lit part. **Esc** clears the selection.

### Changing what is drawn

- **Mechanism**
  - **Reaction kinds** group the reactions by the letters their tags start with. Hover over a kind to see one of its reactions. J and R are ticked at the start, or every kind if the mechanism has neither.
  - **Hidden species** are left out of the graph and appear as text on their reactions instead (e.g. `OH →`). By default these are the fixed species (`#DEFFIX`) and OH, HO2, NO, NO2, NO3 and O3: they react with almost everything and would pull the whole graph into one knot. In a very small mechanism, only the fixed species are hidden. Edit the list to change this; **Default** restores it, and an empty list shows everything.
- **Layout**
  - **Start species on top** arranges the graph roughly top to bottom, from the start species to the products further down the chain.
  - **Split hubs** draws each listed species as one small copy per reaction, so that a few very busy species no longer pull everything together. The field suggests the busiest ones.
- **Display**
  - **Label every species** switches the names on and off. **Species of interest** keep a large label, to keep track of a few species while you explore. **Particles** run along the lit edges in the reaction direction.

A view shows at most 2,000 species and reactions together. If a view would be larger, the app says so and does not draw it: tick fewer kinds or hide more species.

How the view works, and its limitations, are in [docs/graph-view.md](docs/graph-view.md).

## Licence

MIT, see [LICENSE](LICENSE).
