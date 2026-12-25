// Finds the input files of the mechanism named on the command line and hands them to the app as
// the virtual module `virtual:mechanism` (typed in src/mechanism.d.ts). Used by scripts/vite.mjs.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, resolve } from 'node:path';

export const MECHANISM_DIR = 'mechanisms';
const VIRTUAL_ID = 'virtual:mechanism';

/**
 * The files of a mechanism stem. A bare name such as `moguntia` means `<dir>/moguntia`; a stem
 * with a slash is a path from the current folder. `<stem>.spc` and `<stem>.eqn` must exist,
 * `<stem>.desc.csv` is optional (`desc` is null without it). Throws with the usage otherwise.
 * The paths are real paths: Vite's watcher reports changes by real path, also through symlinks.
 */
export function findMechanism(stem, dir = MECHANISM_DIR) {
  if (!stem) throw new Error(usage(dir));
  const base = stem.includes('/') ? resolve(stem) : resolve(dir, stem);
  const [spc, eqn, desc] = [`${base}.spc`, `${base}.eqn`, `${base}.desc.csv`];
  const missing = [spc, eqn].filter((path) => !existsSync(path));
  if (missing.length > 0) throw new Error(`no mechanism '${stem}': ${missing.join(' and ')} not found\n${usage(dir)}`);
  return { name: basename(base), spc: realpathSync(spc), eqn: realpathSync(eqn), desc: existsSync(desc) ? realpathSync(desc) : null };
}

/** The stems in `dir` that have both a .spc and an .eqn file, sorted. */
export function listStems(dir = MECHANISM_DIR) {
  const files = existsSync(dir) ? readdirSync(dir) : [];
  const stems = files.filter((file) => file.endsWith('.spc')).map((file) => file.slice(0, -'.spc'.length));
  return stems.filter((stem) => files.includes(`${stem}.eqn`)).sort();
}

function usage(dir) {
  const stems = listStems(dir);
  return [
    'usage: npm run dev <stem>   or   npm run build <stem>',
    `  <stem> is a name in ${dir}/ or a path without extension. It needs <stem>.spc and <stem>.eqn;`,
    '  <stem>.desc.csv (formula, common name and category of the species) is optional.',
    `  mechanisms in ${dir}/: ${stems.length > 0 ? stems.join(', ') : 'none'}`,
  ].join('\n');
}

/** The source of `virtual:mechanism`. `descText` is null when there is no .desc.csv file. */
export function mechanismModule(name, spcText, eqnText, descText) {
  const constant = (key, value) => `export const ${key} = ${JSON.stringify(value)};`;
  return [constant('name', name), constant('spcText', spcText), constant('eqnText', eqnText), constant('descText', descText)].join('\n');
}

/** Vite plugin serving `virtual:mechanism` from the files of findMechanism, re-read when one changes. */
export function mechanismPlugin(files) {
  const resolved = `\0${VIRTUAL_ID}`;
  return {
    name: 'kpp-mechanism',
    resolveId: (id) => (id === VIRTUAL_ID ? resolved : null),
    load(id) {
      if (id !== resolved) return null;
      const read = (path) => {
        this.addWatchFile(path);
        return readFileSync(path, 'utf8');
      };
      return mechanismModule(files.name, read(files.spc), read(files.eqn), files.desc && read(files.desc));
    },
  };
}
