import { parseEqn } from './parseEqn';
import { parseSpc } from './parseSpc';
import type { Mechanism, Reaction } from './types';

/** One reaction kind of a mechanism, e.g. all reactions with tags J001, J002, … */
export interface KindSummary {
  kind: string;
  /** Number of reactions of this kind. */
  count: number;
  /** The first reaction of this kind in file order. */
  first: Reaction;
}

/**
 * Read a mechanism from the text of its .spc and .eqn files.
 *
 * Throws if either file is malformed or if a reaction uses a species that the
 * .spc file does not declare. Error messages name the file and the line.
 */
export function buildMechanism(spcText: string, eqnText: string): Mechanism {
  const species = withFileName('.spc', () => parseSpc(spcText));
  const reactions = withFileName('.eqn', () => parseEqn(eqnText));
  for (const reaction of reactions) {
    for (const term of [...reaction.reactants, ...reaction.products]) {
      if (!species.has(term.species)) {
        throw new Error(
          `.eqn: line ${reaction.line}: species '${term.species}' in <${reaction.tag}> is not declared in the .spc file`
          + ' (declare it there; a placeholder such as a sink goes under #DEFFIX)',
        );
      }
    }
  }
  return { species, reactions };
}

/** The reaction kinds of the mechanism, in order of first appearance in the .eqn file. */
export function reactionKinds(mechanism: Mechanism): KindSummary[] {
  const kinds = new Map<string, KindSummary>();
  for (const reaction of mechanism.reactions) {
    const summary = kinds.get(reaction.kind);
    if (summary) summary.count++;
    else kinds.set(reaction.kind, { kind: reaction.kind, count: 1, first: reaction });
  }
  return [...kinds.values()];
}

function withFileName<T>(fileName: string, parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    throw new Error(`${fileName}: ${(error as Error).message}`, { cause: error });
  }
}
