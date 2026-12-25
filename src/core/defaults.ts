// Default view settings, agreed with the user. The panel starts from them; kinds and the hidden list are editable there.
import type { Mechanism } from './types';

/** Reaction kinds drawn by default: photolysis, thermal and heterogeneous reactions. */
export const DEFAULT_ACTIVE_KINDS = ['J', 'R', 'H'];

/** Hub species hidden by default, in addition to every #DEFFIX species. */
export const DEFAULT_HIDDEN_HUBS = ['OH', 'HO2', 'NO', 'NO2', 'NO3', 'O3'];

/** How many hubs `suggestHubs` pre-fills in the split field (moguntia: HCHO, CH3O2, CO, C2O3). */
export const SUGGESTED_HUB_COUNT = 4;

/** The default hidden list: every #DEFFIX species plus the hubs that the mechanism declares. */
export function defaultHidden(mechanism: Mechanism): Set<string> {
  const fixed = [...mechanism.species.values()].filter((s) => s.fixed).map((s) => s.name);
  const hubs = DEFAULT_HIDDEN_HUBS.filter((name) => mechanism.species.has(name));
  return new Set([...fixed, ...hubs]);
}
