// Queries behind the details panel: what the mechanism says about one species.
import { consumed, produced } from './sides';
import type { Mechanism, Reaction } from './types';

export interface SpeciesReactions {
  /** Reactions of the active kinds that consume the species (reactant or negative product), in file order. */
  loss: Reaction[];
  /** Reactions of the active kinds that produce the species, in file order. */
  production: Reaction[];
  /** Reactions of the other kinds that contain the species: [kind, count], in order of first appearance. */
  unticked: [string, number][];
}

/**
 * The reactions a species takes part in. A species on both sides of a reaction is in both
 * lists, as it has both edges in the graph; a negative product is a loss, as in the graph.
 * Throws if the name is not declared in the .spc.
 */
export function speciesReactions(mechanism: Mechanism, name: string, activeKinds: Set<string>): SpeciesReactions {
  if (!mechanism.species.has(name)) throw new Error(`'${name}' is not a species of the mechanism`);
  const result: SpeciesReactions = { loss: [], production: [], unticked: [] };
  const unticked = new Map<string, number>();
  for (const reaction of mechanism.reactions) {
    const lost = consumed(reaction).includes(name);
    const made = produced(reaction).includes(name);
    if (!activeKinds.has(reaction.kind)) {
      if (lost || made) unticked.set(reaction.kind, (unticked.get(reaction.kind) ?? 0) + 1);
      continue;
    }
    if (lost) result.loss.push(reaction);
    if (made) result.production.push(reaction);
  }
  result.unticked = [...unticked];
  return result;
}
