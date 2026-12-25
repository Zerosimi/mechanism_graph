// The mechanism named on the command line (`npm run dev <stem>`), provided by scripts/mechanismFiles.mjs.
declare module 'virtual:mechanism' {
  /** The stem without its folder, e.g. mech for models/mech. */
  export const name: string;
  export const spcText: string;
  export const eqnText: string;
  /** The text of <stem>.desc.csv, or null if the mechanism has none. */
  export const descText: string | null;
}
