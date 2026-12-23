import { stripComments } from './comments';
import type { SpeciesDefinition } from './types';

type Section = 'var' | 'fix';

const DEFINITION = /^([A-Za-z][A-Za-z0-9_]*)\s*=\s*([^;]*?)\s*;$/;

/**
 * Parse a KPP species file (.spc).
 *
 * Supported: `#include` lines (skipped), the `#DEFVAR` and `#DEFFIX` sections,
 * and one `NAME = composition ;` definition per line. Anything else throws
 * with the line number.
 */
export function parseSpc(text: string): Map<string, SpeciesDefinition> {
  const species = new Map<string, SpeciesDefinition>();
  let section: Section | null = null;
  for (const [index, raw] of stripComments(text).split('\n').entries()) {
    const line = raw.trim();
    const lineNo = index + 1;
    if (line === '' || line.startsWith('#include')) continue;
    if (line.startsWith('#')) {
      section = sectionOf(line, lineNo);
      continue;
    }
    if (section === null) {
      throw new Error(`line ${lineNo}: species defined before #DEFVAR or #DEFFIX`);
    }
    const match = DEFINITION.exec(line);
    if (!match) {
      throw new Error(`line ${lineNo}: expected 'NAME = composition ;' but found '${line}'`);
    }
    const [, name, composition] = match;
    if (species.has(name)) {
      throw new Error(`line ${lineNo}: species '${name}' is defined twice`);
    }
    species.set(name, { name, fixed: section === 'fix', composition });
  }
  return species;
}

function sectionOf(line: string, lineNo: number): Section {
  const directive = line.split(/\s+/)[0];
  if (directive === '#DEFVAR') return 'var';
  if (directive === '#DEFFIX') return 'fix';
  throw new Error(`line ${lineNo}: unsupported directive '${directive}'`);
}
