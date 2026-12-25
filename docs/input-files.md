# Stage 6: choosing the mechanism

Which mechanism the app shows is chosen when it is started: `npm run dev <stem>` serves it and `npm run build <stem>` builds it into `dist/`. There is no default; without a stem both stop with the usage.

## Input files

| File | Content | Required |
|---|---|---|
| `<stem>.spc` | KPP species file, see `docs/mechanism.md` | yes |
| `<stem>.eqn` | KPP equation file, see `docs/mechanism.md` | yes |
| `<stem>.desc.csv` | species description, see below | no |

## The species description

A CSV file (`src/core/speciesDictionary.ts`) with one row per species, written for the details card; the hover text shows formula, common name and class. It does not colour, filter or hide anything. Without the file every species says "no entry in the species dictionary". Species without a row are allowed.

Only `mechanism_name` is required; the other columns may be left out or empty, in any order.

| Column | Content | Example (moguntia) |
|---|---|---|
| `mechanism_name` | name in the `.spc` | `C4H9O2` |
| `common_name` | | `butylperoxy radical` |
| `formula` | sum formula in Hill order; empty when it means nothing (placeholder compositions) | `C4H9O2` |
| `class` | chemical class, free text | `peroxy radical` |
| `origin` | where it comes from, free text | `secondary` |
| `lumped` | `yes`, `no` or empty: whether it stands for several compounds | `no` |
| `families` | groups it belongs to, separated by `;` | `ROx` |
| `smiles` | structure; for a lumped species one representative isomer, said so in the notes | `CCC(C)O[O]` |
| `notes` | free text | `From C4H10 + OH; …` |

The file stops with an error on an unknown column (so that a misspelt one is not silently ignored), a row with the wrong number of fields, an empty or repeated name, a name that the `.spc` does not declare, and a `lumped` value other than `yes`, `no` or empty.

The file also stops on a formula it cannot read (`src/core/formula.ts`: element symbols with counts, from H, C, N, O, F, P, S, Cl, Br, I) and on a SMILES it cannot read (`src/core/structure.ts`: the organic subset, bracket atoms with isotope, hydrogen count and charge, bonds, branches, ring closures, aromatic atoms).

### Derived quantities

The card shows a line computed from the formula and the SMILES, e.g. `89.11 g/mol · 4 C · O:C 0.50 · OSc −2.00` for C4H9O2:

- **molar mass** from the formula, with the IUPAC abridged standard atomic weights 2021 (H 1.008, C 12.011, N 14.007, O 15.999, S 32.06, …);
- **carbon number** and **O:C** (atom ratio) from the formula, only for species with carbon;
- **average carbon oxidation state** (OSc, Kroll et al., 2011) from the SMILES only. Each carbon counts +1 per bond order to a more electronegative atom (N, O, S, halogens), −1 per hydrogen and per bond to a less electronegative atom, plus its formal charge; OSc is the mean over the carbons. The usual estimate from the formula, 2 O/C − H/C, assumes every O at −2: in moguntia it is wrong for 38 of the 66 carbon species with a SMILES (peroxy radicals, hydroperoxides, nitrates, PAN, organosulfur), e.g. +1 instead of −2 for CH3O2. So species without a SMILES (the lumped TERP, ELVOC, SVOC, IEPOXO2, TERO2, AROO2, ISOPNO3) show no OSc.

A part is left out when its input is missing; a species with neither formula nor carbon in its SMILES gets no line.

Moguntia's file uses these classes: inorganic, organosulfur, radionuclide, alkane, alkene, alkyne, aromatic, terpene, carbonyl, alcohol, carboxylic acid, peroxy acid, epoxide, low-volatility organic, peroxy radical, acyl peroxy radical, hydroperoxide, organic nitrate, peroxy nitrate. Its families are NOx, NOy, Ox, HOx and ROx. Its formulas agree with the `.spc` compositions and with its SMILES; `verification/07-description/` checks both.

The `.kpp` file and the `atoms` file the `.spc` includes are not read.

## The stem

- A bare name such as `moguntia` means `mechanisms/moguntia`.
- A stem with a slash is a path from the repository root, e.g. `../models/mcm/mcm` reads `../models/mcm/mcm.spc` and so on. This opens a mechanism outside the repository without copying it.
- The name shown at the top of the panel is the last part of the stem.
- A missing `.spc` or `.eqn` stops before the server starts. The message names the paths that were looked for and lists the stems in `mechanisms/` that have both files.

## How the files reach the app

- `scripts/vite.mjs` reads the command (`dev` or `build`) and the stem, and runs Vite through its JavaScript API with the plugin from `scripts/mechanismFiles.mjs`. It is a script rather than `vite` itself because npm passes the stem on as an argument, and `vite moguntia` would serve a folder called `moguntia`.
- The plugin provides the module `virtual:mechanism` with `name`, `spcText`, `eqnText` and `descText` (null without a `.desc.csv`). `src/mechanism.d.ts` types it, and `src/main.ts` imports it.
- The plugin reads the files with Node, so they may lie outside the repository.
- In `npm run dev`, editing one of the files reloads the page with the new content, or with the error if the edit broke the file. The plugin registers the files with Vite by real path, because the watcher reports changes by real path, so this also works through symlinked folders.
- The tests do not use the plugin: they import moguntia's files directly with `?raw`.

## Known limitations

- One mechanism per server or build. Showing another means restarting with another stem; there is no file picker in the browser.
- A `.desc.csv` created while the dev server runs is not picked up until it restarts. Edits to files that were there at the start are.
- Vite's command-line options cannot be passed: npm takes options such as `--port` for itself (`npm run dev moguntia --port` starts on the default port), and extra words after the stem stop with an error.
- A malformed `.spc`, `.eqn` or `.desc.csv` is only reported in the browser, not in the terminal, because the parser runs in the app.
- The app does not compare the description's formula or SMILES with the `.spc`; only the verification scripts do. A new mechanism's description is not checked unless those scripts are run on it.
- `class`, `origin` and `families` are free text: nothing keeps two mechanisms, or two rows, using the same words.
- The app does not check that the formula and the SMILES of a row agree. The molar mass comes from one and OSc from the other, so a disagreement would show both without warning (`verification/07-description/smiles_formula.py` checks it).
- OSc is exact for the structure given. For a lumped species with a representative SMILES (e.g. ISOPO2, HYPO2) it is the value of that isomer.
- Stems are recognised as paths by a forward slash, so Windows-style `..\models\mcm` would be read as a name in `mechanisms/`. Only tested on macOS.
