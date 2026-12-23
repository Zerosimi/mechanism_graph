import { parseEqn } from './parseEqn';
import { parseSpc } from './parseSpc';
import type { Mechanism } from './types';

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
          `.eqn: line ${reaction.line}: species '${term.species}' in <${reaction.tag}> is not declared in the .spc file`,
        );
      }
    }
  }
  return { species, reactions };
}

function withFileName<T>(fileName: string, parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    throw new Error(`${fileName}: ${(error as Error).message}`, { cause: error });
  }
}
