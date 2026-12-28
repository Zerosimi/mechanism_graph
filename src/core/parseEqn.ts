import { stripComments } from './comments';
import type { Reaction, Term } from './types';

// The rate cannot contain '=', so a missing ';' that merges two reactions does not match.
const STATEMENT = /^<([^>]*)>([^=]*)=([^:]*):([^;=]*);$/;
const TAG = /^([A-Za-z]+)[A-Za-z0-9_]*$/;
// A number with an exponent (1.0E-3, 2e5) that is not part of a species name. KPP reads it as
// one coefficient; the app does not support it, and splitting at its sign would misread it.
const EXPONENT = /(^|[^A-Za-z0-9_.])(\d+\.?\d*|\.\d+)[eEdD][+-]?\d/;
// Optional coefficient (2, 0.7, 0., .5) directly followed by or spaced from a
// species name. KPP species names start with a letter, so this is unambiguous.
const TERM = /^(\d+\.?\d*|\.\d+)?\s*([A-Za-z][A-Za-z0-9_]*)$/;
/** The photon of photolysis reactions, in any case (hv, HV). */
const isPhoton = (species: string): boolean => species.toLowerCase() === 'hv';

/**
 * Parse a KPP equation file (.eqn) into reactions, in file order.
 *
 * Supported: the `#EQUATIONS` line (in any case) and `<TAG> lhs = rhs : rate ;`
 * reactions, which may span lines and end at the ';'. Comments are removed first.
 * If no reaction has a tag, they are numbered R1, R2, … in file order; a file with
 * some tags and some reactions without throws. Anything else throws with the line
 * number where the reaction starts.
 */
export function parseEqn(text: string): Reaction[] {
  const reactions: Reaction[] = [];
  const seenTags = new Set<string>();
  const found = statements(stripComments(text));
  const numbered = checkTagsAllOrNone(found);
  for (const [index, { text: statement, line }] of found.entries()) {
    const reaction = parseStatement(numbered ? `<R${index + 1}> ${statement}` : statement, line);
    if (seenTags.has(reaction.tag)) {
      throw new Error(`line ${line}: tag <${reaction.tag}> is used twice`);
    }
    seenTags.add(reaction.tag);
    reactions.push(reaction);
  }
  return reactions;
}

/**
 * Split the text into reactions, each up to and including its ';' with line breaks
 * replaced by spaces, and the line it starts on. A directive needs a line of its own
 * outside a reaction.
 */
function statements(text: string): { text: string; line: number }[] {
  const result: { text: string; line: number }[] = [];
  let current = '';
  let start = 0;
  for (const [index, raw] of text.split('\n').entries()) {
    const lineNo = index + 1;
    let rest = raw.trim();
    if (current === '' && rest.startsWith('#')) {
      checkDirective(rest, lineNo);
      continue;
    }
    while (rest !== '') {
      if (current === '') start = lineNo;
      const end = rest.indexOf(';');
      current += `${current === '' ? '' : ' '}${end === -1 ? rest : rest.slice(0, end + 1)}`;
      if (end === -1) break;
      result.push({ text: current, line: start });
      current = '';
      rest = rest.slice(end + 1).trim();
    }
  }
  if (current !== '') throw new Error(`line ${start}: reaction does not end with ';': '${current}'`);
  return result;
}

/** True if no reaction has a tag, so all are to be numbered; throws if only some have one. */
function checkTagsAllOrNone(found: { text: string; line: number }[]): boolean {
  const tagged = found.find((s) => s.text.startsWith('<'));
  const untagged = found.find((s) => !s.text.startsWith('<'));
  if (tagged && untagged) {
    throw new Error(`line ${untagged.line}: reaction has no <TAG>, but the one on line ${tagged.line} has: tag every reaction or none`);
  }
  return untagged !== undefined;
}

function checkDirective(line: string, lineNo: number): void {
  const directive = line.split(/\s+/)[0];
  if (directive.toUpperCase() !== '#EQUATIONS') {
    throw new Error(`line ${lineNo}: unsupported directive '${directive}' (only #EQUATIONS is allowed)`);
  }
}

function parseStatement(line: string, lineNo: number): Reaction {
  const match = STATEMENT.exec(line);
  if (!match) {
    throw new Error(`line ${lineNo}: expected '<TAG> reactants = products : rate ;' but found '${line}'`);
  }
  const [, tag, lhs, rhs, rate] = match;
  const tagMatch = TAG.exec(tag);
  if (!tagMatch) {
    throw new Error(`line ${lineNo}: tag <${tag}> must start with letters followed by letters, digits or '_'`);
  }
  const reactants = parseSide(lhs, lineNo, false);
  return {
    tag,
    kind: tagMatch[1],
    photolysis: reactants.some((term) => isPhoton(term.species)),
    reactants: reactants.filter((term) => !isPhoton(term.species)),
    products: parseSide(rhs, lineNo, true),
    equation: `${collapse(lhs)} = ${collapse(rhs)}`,
    rateExpression: collapse(rate),
    line: lineNo,
  };
}

/**
 * Parse one side of a reaction; a species listed more than once is summed. A '-' before a
 * term makes its coefficient negative (KPP: `= 0.76 ROR - 0.11 PAR`); `allowMinus` is true
 * for the products only.
 */
function parseSide(text: string, lineNo: number, allowMinus: boolean): Term[] {
  if (EXPONENT.test(text)) {
    throw new Error(`line ${lineNo}: coefficients with an exponent are not supported: '${collapse(text)}'`);
  }
  const totals = new Map<string, number>();
  // Terms and signs alternate; a leading sign leaves an empty first piece.
  const pieces = text.split(/([+-])/);
  const leading = pieces.length > 1 && pieces[0].trim() === '';
  for (let i = leading ? 2 : 0; i < pieces.length; i += 2) {
    const sign = i === 0 ? '+' : pieces[i - 1];
    if (sign === '-' && !allowMinus) {
      throw new Error(`line ${lineNo}: a negative coefficient is allowed among the products only: '${collapse(text)}'`);
    }
    const term = parseTerm(pieces[i].trim(), lineNo);
    totals.set(term.species, (totals.get(term.species) ?? 0) + (sign === '-' ? -term.coefficient : term.coefficient));
  }
  return [...totals].map(([species, coefficient]) => ({ species, coefficient }));
}

function parseTerm(token: string, lineNo: number): Term {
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
