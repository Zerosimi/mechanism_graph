# Input files

The mechanism is chosen when the app is started: `npm run dev <stem>` serves it and `npm run build <stem>` builds it into `dist/`. There is no default; without a stem both stop with the usage.

| File | Content | Required |
|---|---|---|
| `<stem>.spc` | KPP species file, see [mechanism.md](mechanism.md) | yes |
| `<stem>.eqn` | KPP equation file, see [mechanism.md](mechanism.md) | yes |
| `<stem>.desc.csv` | species descriptions, see below | no |

No other file is read, including the `.kpp` file and files that the `.spc` includes.

`mechanisms/example.*` is a small example with all three files. Its chemistry is simplified and its rates are only names, so it is for testing and showing the app, not for simulations. The tests check it against separate Python references, so after changing it, regenerate `tests/reference/example.*.txt` with the commands in the docstrings of `tests/reference/*.py`. Git ignores every other file in `mechanisms/`.

## The stem

- A bare name `<stem>` means `mechanisms/<stem>`.
- A stem with a slash is a path from the repository root: `../models/mech` reads `../models/mech.spc` and so on. This opens a mechanism outside the repository without copying it.
- The name at the top of the panel is the last part of the stem.
- A missing `.spc` or `.eqn` stops before the server starts. The message names the paths that were looked for and lists the stems in `mechanisms/` that have both files.

## Species descriptions

A CSV file with a header and one row per species, read by `src/core/speciesDictionary.ts`. The details panel shows all of it; the hover text shows the formula, common name and class. It does not colour, filter or hide anything. A species without a row, or a mechanism without the file, shows "no entry in the species dictionary".

Only `mechanism_name` is required. The other columns may be left out or empty, and the order is free.

| Column | Content | Example |
|---|---|---|
| `mechanism_name` | name in the `.spc` | `CH3O2` |
| `common_name` | free text | `methylperoxy radical` |
| `formula` | sum formula; leave empty if it means nothing | `CH3O2` |
| `class` | chemical class, free text | `peroxy radical` |
| `origin` | where it comes from, free text | `secondary` |
| `lumped` | `yes`, `no` or empty: whether it stands for several compounds | `no` |
| `families` | groups it belongs to, separated by `;` | `ROx` |
| `smiles` | structure; for a lumped species a representative one | `CO[O]` |
| `notes` | free text | `From CH4 + OH` |

Fields are separated by commas. A field that contains a comma, a line break or a double quote goes in double quotes, with inner quotes doubled.

The app stops with an error on:

- an unknown column, so that a misspelt one is not silently ignored
- a row with the wrong number of fields
- an empty or repeated name, or one that the `.spc` does not declare
- a `lumped` value other than `yes`, `no` or empty
- a formula it cannot read. It accepts element symbols with counts, from H, C, N, O, F, P, S, Cl, Br and I (`src/core/formula.ts`)
- a SMILES it cannot read. It accepts the organic subset, bracket atoms with isotope, hydrogen count and charge, bonds, branches, ring closures and aromatic atoms (`src/core/structure.ts`)

### Derived quantities

The details panel shows a line computed from the formula and the SMILES, e.g. `47.03 g/mol · 1 C · O:C 2.00 · OSc −2.00` for CH3O2:

- **Molar mass** from the formula, with the IUPAC abridged standard atomic weights 2021.
- **Carbon number** and **O:C** (atom ratio) from the formula, only for species with carbon.
- **Average carbon oxidation state** (OSc, Kroll et al., 2011, *Nat. Chem.* 3, 133) from the SMILES. Each carbon counts +1 per bond order to a more electronegative atom (N, O, S, halogens), −1 per hydrogen and per bond order to a less electronegative atom, plus its formal charge. OSc is the mean over the carbons.

OSc is not estimated from the formula. The usual estimate, 2 O/C − H/C, assumes every O at −2, which is wrong for peroxides, nitrates and organosulfur compounds: for CH3O2 it gives +1 instead of −2.

A part is left out when its input is missing.

## How the files reach the app

- `scripts/vite.mjs` reads the command (`dev` or `build`) and the stem, and runs Vite through its JavaScript API with the plugin from `scripts/mechanismFiles.mjs`. It is a script because `vite <stem>` would serve a folder of that name.
- The plugin provides the module `virtual:mechanism` with `name`, `spcText`, `eqnText` and `descText` (null without a `.desc.csv`). `src/mechanism.d.ts` types it, and `src/main.ts` imports it.
- In `npm run dev`, editing one of the files reloads the page with the new content, or with the error if the edit broke the file. The files are registered by their real path, so this also works through symlinked folders.

## Publishing the example on GitHub Pages

The example online is a build on the branch `gh-pages`, which holds nothing else. To update it after a change to the app, from the repository root:

```sh
npm run build example
touch dist/.nojekyll    # GitHub Pages serves the files as they are, without Jekyll; the build removes this file
git -C dist init -q -b gh-pages
git -C dist add -A
git -C dist commit -q -m "Build of the example"
git -C dist push --force "$(git remote get-url origin)" gh-pages
```

`dist/` holds a repository of its own, which the main one ignores and the build keeps. Once, in the repository settings on GitHub, set Pages to deploy from the branch `gh-pages`, folder `/ (root)`.

## Known limitations

- One mechanism per server or build. Showing another means restarting with another stem.
- A `.desc.csv` created while the dev server runs is not picked up until it restarts.
- Vite's command-line options, such as `--port`, cannot be passed.
- `dist/` must be served by a web server, from the root of a site or a folder: browsers do not run its script from a file opened on disk.
- A build contains the full text of the mechanism files, so publishing it publishes the mechanism.
- A malformed file is reported in the browser, not in the terminal, because the parser runs in the app.
- The app does not check that the formula and the SMILES of a species agree with each other or with the composition in the `.spc`.
- For a lumped species with a representative SMILES, OSc is the value of that structure.
- For a carbon bonded to an aromatic nitrogen, OSc can be wrong if the ring is written with lowercase aromatic atoms, as in pyridine (`c1ccncc1`). Written with explicit double bonds (`C1=CC=NC=C1`), it is right.
- A bond symbol with no atom after it (`CC=`) is ignored instead of being reported.
- A stem is recognised as a path by a forward slash, so a Windows-style path with backslashes is read as a name in `mechanisms/`. Tested only on macOS.
