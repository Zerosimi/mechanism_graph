// Default view settings. The panel starts from them; kinds and the hidden list are editable there.
import type { Mechanism } from './types';

/** Reaction kinds drawn by default: photolysis and thermal reactions. */
export const DEFAULT_ACTIVE_KINDS = ['J', 'R'];

/** The DEFAULT_ACTIVE_KINDS that the mechanism has, or all its kinds if it has none of them. */
export function defaultKinds(mechanism: Mechanism): Set<string> {
  const kinds = [...new Set(mechanism.reactions.map((reaction) => reaction.kind))];
  const found = DEFAULT_ACTIVE_KINDS.filter((kind) => kinds.includes(kind));
  return new Set(found.length > 0 ? found : kinds);
}

/** Hub species hidden by default, in addition to every #DEFFIX species. */
export const DEFAULT_HIDDEN_HUBS = ['OH', 'HO2', 'NO', 'NO2', 'NO3', 'O3'];

/** How many hubs `suggestHubs` pre-fills in the split field. */
export const SUGGESTED_HUB_COUNT = 4;

/** Below this many species left to draw, the default hides the #DEFFIX species only. */
export const MIN_SPECIES_LEFT = 10;

/**
 * The default hidden list: every #DEFFIX species plus the hubs that the mechanism declares.
 * In a small mechanism, where hiding the hubs would leave fewer than MIN_SPECIES_LEFT of the
 * species that take part in reactions, only the #DEFFIX species.
 */
export function defaultHidden(mechanism: Mechanism): Set<string> {
  const fixed = [...mechanism.species.values()].filter((s) => s.fixed).map((s) => s.name);
  const hubs = DEFAULT_HIDDEN_HUBS.filter((name) => mechanism.species.has(name));
  const used = new Set(mechanism.reactions.flatMap((r) => [...r.reactants, ...r.products].map((term) => term.species)));
  const left = [...used].filter((name) => !fixed.includes(name) && !hubs.includes(name)).length;
  return new Set(left < MIN_SPECIES_LEFT ? fixed : [...fixed, ...hubs]);
}

/**
 * The most nodes, species plus reactions, that one view may draw. The force layout computes
 * every frame, and larger views become too slow to explore.
 */
export const MAX_DRAWN_NODES = 2000;

/** Throws if a graph has more nodes than MAX_DRAWN_NODES. */
export function checkDrawnSize(graph: { species: readonly unknown[]; reactions: readonly unknown[] }): void {
  const nodes = graph.species.length + graph.reactions.length;
  if (nodes <= MAX_DRAWN_NODES) return;
  throw new Error(`this view has ${nodes} nodes (${graph.species.length} species and ${graph.reactions.length} reactions), `
    + `more than the ${MAX_DRAWN_NODES} that can be drawn: tick fewer reaction kinds, hide more species or split fewer hubs`);
}
