# Stage 6: choosing the mechanism

Which mechanism the app shows is chosen when it is started: `npm run dev <stem>` serves it and `npm run build <stem>` builds it into `dist/`. There is no default; without a stem both stop with the usage.

## Input files

| File | Content | Required |
|---|---|---|
| `<stem>.spc` | KPP species file, see `docs/mechanism.md` | yes |
| `<stem>.eqn` | KPP equation file, see `docs/mechanism.md` | yes |
| `<stem>.desc.csv` | one row per species: `mechanism_name`, `formula`, `common_name`, `category`; other columns are ignored | no |

The description file gives the formula, common name and category shown on hover and in the details panel. Without it every species says "no entry in the species dictionary". With it, a row that names a species the `.spc` does not declare stops with an error (`src/core/speciesDictionary.ts`).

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
- Stems are recognised as paths by a forward slash, so Windows-style `..\models\mcm` would be read as a name in `mechanisms/`. Only tested on macOS.
