// Which species a reaction consumes and which it produces. A product with a negative
// coefficient (KPP: `= 0.76 ROR - 0.11 PAR`) is consumed, as if it were a reactant.
import type { Reaction } from './types';

/** Names of the reactants, then of the products with a negative coefficient; each once. */
export function consumed(reaction: Reaction): string[] {
  const negative = reaction.products.filter((term) => term.coefficient < 0);
  return [...new Set([...reaction.reactants, ...negative].map((term) => term.species))];
}

/** Names of the products with a coefficient of 0 or more. */
export function produced(reaction: Reaction): string[] {
  return reaction.products.filter((term) => term.coefficient >= 0).map((term) => term.species);
}
