import { consumed, produced } from './sides';
import type { Mechanism } from './types';

export interface Endpoints {
  /** Species with at least one loss reaction and no production reaction. */
  start: Set<string>;
  /** Species with at least one production reaction and no loss reaction. */
  end: Set<string>;
}

/**
 * Find the start and end species, counting only reactions whose kind is active.
 *
 * Fixed (#DEFFIX) species are never start or end species. A species on both
 * sides of one reaction counts as both lost and produced; a product with a
 * negative coefficient counts as lost. Throws if an active kind does not occur
 * in the mechanism, so a typo cannot silently empty the result.
 */
export function classifyEndpoints(mechanism: Mechanism, activeKinds: Set<string>): Endpoints {
  checkKindsExist(mechanism, activeKinds);
  const lost = new Set<string>();
  const made = new Set<string>();
  for (const reaction of mechanism.reactions) {
    if (!activeKinds.has(reaction.kind)) continue;
    consumed(reaction).forEach((name) => lost.add(name));
    produced(reaction).forEach((name) => made.add(name));
  }
  const fixed = new Set([...mechanism.species.values()].filter((s) => s.fixed).map((s) => s.name));
  return {
    start: new Set([...lost].filter((name) => !made.has(name) && !fixed.has(name))),
    end: new Set([...made].filter((name) => !lost.has(name) && !fixed.has(name))),
  };
}

function checkKindsExist(mechanism: Mechanism, activeKinds: Set<string>): void {
  const known = new Set(mechanism.reactions.map((reaction) => reaction.kind));
  const unknown = [...activeKinds].filter((kind) => !known.has(kind));
  if (unknown.length > 0) {
    throw new Error(`unknown reaction kinds: ${unknown.join(', ')} (the mechanism has ${[...known].join(', ')})`);
  }
}
