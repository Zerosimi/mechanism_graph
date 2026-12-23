import { stripComments } from './comments';
import type { Reaction, Term } from './types';

const STATEMENT = /^<([^>]*)>([^=]*)=([^:]*):([^;]*);$/;
const TAG = /^([A-Za-z]+)[A-Za-z0-9_]*$/;
// Optional coefficient (2, 0.7, 0., .5) directly followed by or spaced from a
// species name. KPP species names start with a letter, so this is unambiguous.
const TERM = /^(\d+\.?\d*|\.\d+)?\s*([A-Za-z][A-Za-z0-9_]*)$/;
const PHOTON = 'hv';

/**
 * Parse a KPP equation file (.eqn) into reactions, in file order.
 *
 * Supported: the `#EQUATIONS` line and one `<TAG> lhs = rhs : rate ;` reaction
 * per line. Comments are removed first. Anything else throws with the line number.
 */
export function parseEqn(text: string): Reaction[] {
  const reactions: Reaction[] = [];
  const seenTags = new Set<string>();
  for (const [index, raw] of stripComments(text).split('\n').entries()) {
    const line = raw.trim();
    const lineNo = index + 1;
    if (line === '') continue;
    if (line.startsWith('#')) {
      checkDirective(line, lineNo);
      continue;
    }
    const reaction = parseStatement(line, lineNo);
    if (seenTags.has(reaction.tag)) {
      throw new Error(`line ${lineNo}: tag <${reaction.tag}> is used twice`);
    }
    seenTags.add(reaction.tag);
    reactions.push(reaction);
  }
  return reactions;
}

function checkDirective(line: string, lineNo: number): void {
  const directive = line.split(/\s+/)[0];
  if (directive !== '#EQUATIONS') {
    throw new Error(`line ${lineNo}: unsupported directive '${directive}' (only #EQUATIONS is allowed)`);
  }
}

function parseStatement(line: string, lineNo: number): Reaction {
  if (!line.startsWith('<')) {
    throw new Error(`line ${lineNo}: reaction has no <TAG>: '${line}'`);
  }
  if (!line.endsWith(';')) {
    throw new Error(`line ${lineNo}: a reaction must fit on one line and end with ';': '${line}'`);
  }
  const match = STATEMENT.exec(line);
  if (!match) {
    throw new Error(`line ${lineNo}: expected '<TAG> reactants = products : rate ;' but found '${line}'`);
  }
  const [, tag, lhs, rhs, rate] = match;
  const tagMatch = TAG.exec(tag);
  if (!tagMatch) {
    throw new Error(`line ${lineNo}: tag <${tag}> must start with letters followed by letters, digits or '_'`);
  }
  const reactants = parseSide(lhs, lineNo);
  return {
    tag,
    kind: tagMatch[1],
    photolysis: reactants.some((term) => term.species === PHOTON),
    reactants: reactants.filter((term) => term.species !== PHOTON),
    products: parseSide(rhs, lineNo),
    equation: `${collapse(lhs)} = ${collapse(rhs)}`,
    rateExpression: collapse(rate),
    line: lineNo,
  };
}

/** Parse one side of a reaction; a species listed more than once is summed. */
function parseSide(text: string, lineNo: number): Term[] {
  const totals = new Map<string, number>();
  for (const token of text.split('+')) {
    const term = parseTerm(token.trim(), lineNo);
    totals.set(term.species, (totals.get(term.species) ?? 0) + term.coefficient);
  }
  return [...totals].map(([species, coefficient]) => ({ species, coefficient }));
}

function parseTerm(token: string, lineNo: number): Term {
  if (token.includes('-')) {
    throw new Error(`line ${lineNo}: negative coefficients are not supported: '${token}'`);
  }
  const match = TERM.exec(token);
  if (!match) {
    throw new Error(`line ${lineNo}: cannot read term '${token}' (expected an optional coefficient and a species name)`);
  }
  const [, coefficient, species] = match; // coefficient is undefined when omitted
  return { species, coefficient: coefficient === undefined ? 1 : Number(coefficient) };
}

function collapse(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}
