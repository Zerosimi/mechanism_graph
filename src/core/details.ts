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

/** Loss reactions of a species that share the same partners. */
export interface PartnerGroup {
  /** The other reactants as written, "hv" first for photolysis; the species itself if it reacts with itself; empty: no partner. */
  partners: string[];
  count: number;
}

/**
 * The loss reactions of a species grouped by partner: most reactions first, ties in file order,
 * at most `max` groups; `more` counts the groups left out. Partners in the same order or not
 * are one group. Species in braces are KPP comments and never partners.
 */
export function lossPartners(loss: Reaction[], name: string, max: number): { groups: PartnerGroup[]; more: number } {
  const groups = new Map<string, PartnerGroup>();
  for (const reaction of loss) {
    const partners = partnersOf(reaction, name);
    const key = [...partners].sort().join(' + ');
    const group = groups.get(key) ?? { partners, count: 0 };
    group.count++;
    groups.set(key, group);
  }
  const sorted = [...groups.values()].sort((a, b) => b.count - a.count); // a stable sort keeps file order on ties
  return { groups: sorted.slice(0, max), more: Math.max(0, sorted.length - max) };
}

/** For a negative product, `name` is not a reactant, so all reactants are partners. */
function partnersOf(reaction: Reaction, name: string): string[] {
  const self = reaction.reactants.find((term) => term.species === name);
  const others = reaction.reactants.filter((term) => term.species !== name).map((term) => term.species);
  return [...(reaction.photolysis ? ['hv'] : []), ...(self && self.coefficient >= 2 ? [name] : []), ...others];
}
