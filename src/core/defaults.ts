// Default view settings, agreed with the user. Step 3 turns them into editable controls.
import type { Mechanism } from './types';

/** Reaction kinds drawn by default: photolysis, thermal and heterogeneous reactions. */
export const DEFAULT_ACTIVE_KINDS = ['J', 'R', 'H'];

/** Hub species hidden by default, in addition to every #DEFFIX species. */
export const DEFAULT_HIDDEN_HUBS = ['OH', 'HO2', 'NO', 'NO2', 'NO3', 'O3'];

/** The default hidden list: every #DEFFIX species plus the hubs. */
export function defaultHidden(mechanism: Mechanism): Set<string> {
  const fixed = [...mechanism.species.values()].filter((s) => s.fixed).map((s) => s.name);
  return new Set([...fixed, ...DEFAULT_HIDDEN_HUBS]);
}
