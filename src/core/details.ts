// Queries behind the details panel: what the mechanism says about one species.
import type { Mechanism, Reaction } from './types';

export interface SpeciesReactions {
  /** Reactions of the active kinds with the species among the reactants, in file order. */
  loss: Reaction[];
  /** Reactions of the active kinds with the species among the products, in file order. */
  production: Reaction[];
  /** Reactions of the other kinds that contain the species: [kind, count], in order of first appearance. */
  unticked: [string, number][];
}

/**
 * The reactions a species takes part in. A species on both sides of a reaction is in both
 * lists, as it has both edges in the graph. Throws if the name is not declared in the .spc.
 */
export function speciesReactions(mechanism: Mechanism, name: string, activeKinds: Set<string>): SpeciesReactions {
  if (!mechanism.species.has(name)) throw new Error(`'${name}' is not a species of the mechanism`);
  const has = (terms: Reaction['reactants']) => terms.some((term) => term.species === name);
  const result: SpeciesReactions = { loss: [], production: [], unticked: [] };
  const unticked = new Map<string, number>();
  for (const reaction of mechanism.reactions) {
    const lost = has(reaction.reactants);
    const produced = has(reaction.products);
    if (!activeKinds.has(reaction.kind)) {
      if (lost || produced) unticked.set(reaction.kind, (unticked.get(reaction.kind) ?? 0) + 1);
      continue;
    }
    if (lost) result.loss.push(reaction);
    if (produced) result.production.push(reaction);
  }
  result.unticked = [...unticked];
  return result;
}
