import { describe, expect, it } from 'vitest';
import { parseEqn } from '../src/core/parseEqn';

/** Parse a single reaction line. */
function parseOne(line: string) {
  const reactions = parseEqn(line);
  expect(reactions).toHaveLength(1);
  return reactions[0];
}

describe('parseEqn: accepted syntax', () => {
  it('reads every field of a reaction', () => {
    expect(parseEqn('#EQUATIONS {test}\n\n<R141> ISOP + OH = 0.98 ISOPO2 + 0.007 SVOC : RR_DUMMY; {KISOPOH}')).toEqual([
      {
        tag: 'R141',
        kind: 'R',
        photolysis: false,
        reactants: [{ species: 'ISOP', coefficient: 1 }, { species: 'OH', coefficient: 1 }],
        products: [{ species: 'ISOPO2', coefficient: 0.98 }, { species: 'SVOC', coefficient: 0.007 }],
        equation: 'ISOP + OH = 0.98 ISOPO2 + 0.007 SVOC',
        rateExpression: 'RR_DUMMY',
        line: 3,
      },
    ]);
  });

  it('drops hv from the reactants, flags photolysis, and ignores comments inside the products', () => {
    const reaction = parseOne('<J001a> O3 + hv = O1D {+O2} : 0; {JO3d}');
    expect(reaction.photolysis).toBe(true);
    expect(reaction.reactants).toEqual([{ species: 'O3', coefficient: 1 }]);
    expect(reaction.products).toEqual([{ species: 'O1D', coefficient: 1 }]);
    expect(reaction.equation).toBe('O3 + hv = O1D');
  });

  it('skips commented-out reactions and ignores trailing // comments', () => {
    const reactions = parseEqn('//<J058> O2 + hv = O3 : 0.; {JO2}\n<R002> O3 + HO2 = OH : RR_DUMMY; {KO3HO2} //changed');
    expect(reactions.map((r) => r.tag)).toEqual(['R002']);
    expect(reactions[0].rateExpression).toBe('RR_DUMMY');
  });

  it('reads coefficients with and without a space', () => {
    const reaction = parseOne('<X1> A = 2OH + 0.7 C2O3 + .5 B + 0. C + 2C2H6 : k;');
    expect(reaction.products).toEqual([
      { species: 'OH', coefficient: 2 },
      { species: 'C2O3', coefficient: 0.7 },
      { species: 'B', coefficient: 0.5 },
      { species: 'C', coefficient: 0 },
      { species: 'C2H6', coefficient: 2 },
    ]);
    // A name with E and digits is not an exponent.
    expect(parseOne('<X2> A = 2ETHENE + C2E5 : k;').products).toEqual([{ species: 'ETHENE', coefficient: 2 }, { species: 'C2E5', coefficient: 1 }]);
  });

  it('sums a species listed twice on one side', () => {
    const reaction = parseOne('<J052> MVK + hv = 0.6 C3H6 + 0.6 CO + 0.4 CO : 0;');
    expect(reaction.products[1].species).toBe('CO');
    expect(reaction.products[1].coefficient).toBeCloseTo(1.0, 12);
    expect(parseOne('<R004> HO2 + HO2 = H2O2 : k;').reactants).toEqual([{ species: 'HO2', coefficient: 2 }]);
  });

  it('reads a product after a minus sign with a negative coefficient, summed like any other', () => {
    const reaction = parseOne('<R52> PAR + OH = 0.87 XO2 + 0.76 ROR - 0.11 PAR : k;');
    expect(reaction.products).toEqual([{ species: 'XO2', coefficient: 0.87 }, { species: 'ROR', coefficient: 0.76 }, { species: 'PAR', coefficient: -0.11 }]);
    expect(reaction.equation).toBe('PAR + OH = 0.87 XO2 + 0.76 ROR - 0.11 PAR');
    expect(parseOne('<R1> A = - B + C - 0.5 C : k;').products).toEqual([{ species: 'B', coefficient: -1 }, { species: 'C', coefficient: 0.5 }]);
  });

  it('keeps a species that appears on both sides on both sides', () => {
    const reaction = parseOne('<R029> OH + A = OH + B : k;');
    expect(reaction.reactants.map((t) => t.species)).toContain('OH');
    expect(reaction.products.map((t) => t.species)).toContain('OH');
  });

  it('reads a reaction over several lines, gives the line it starts on, and reads two reactions on one line', () => {
    const reactions = parseEqn('#EQUATIONS\n<R1> A + B =\n   0.5 C {note}\n   + D : ARR(1.0,\n 2.0);\n<R2> C = D : k; <R3> D = A : k;');
    expect(reactions.map((r) => [r.tag, r.line])).toEqual([['R1', 2], ['R2', 6], ['R3', 6]]);
    expect(reactions[0]).toMatchObject({ equation: 'A + B = 0.5 C + D', rateExpression: 'ARR(1.0, 2.0)' });
    expect(reactions[0].products).toEqual([{ species: 'C', coefficient: 0.5 }, { species: 'D', coefficient: 1 }]);
  });

  it('accepts #EQUATIONS and hv in any case', () => {
    const reaction = parseEqn('#Equations\n<J1> O3 + HV = O1D : j;')[0];
    expect(reaction).toMatchObject({ photolysis: true, reactants: [{ species: 'O3', coefficient: 1 }], equation: 'O3 + HV = O1D' });
  });

  it('numbers reactions R1, R2, … in file order when none has a tag, skipping commented-out ones', () => {
    const reactions = parseEqn('#EQUATIONS\n{ 1.} A = B : k;\n//C = D : k;\n{ 2.} B = C : k;');
    expect(reactions.map((r) => [r.tag, r.kind, r.line])).toEqual([['R1', 'R', 2], ['R2', 'R', 4]]);
    expect(reactions[1].equation).toBe('B = C');
  });

  it('takes the leading letters of the tag as the kind', () => {
    const kinds = parseEqn('<TI001> TRANSPORT = NO : k;\n<J001a> O3 + hv = O1D : 0;').map((r) => r.kind);
    expect(kinds).toEqual(['TI', 'J']);
  });
});

describe('parseEqn: errors name the line', () => {
  const cases: [string, string, RegExp][] = [
    ['tags on some reactions only', '#EQUATIONS\n<R1> A = B : k;\nB = C : k;', /^line 3: reaction has no <TAG>, but the one on line 2 has: tag every reaction or none$/],
    ['tag missing on the first reaction only', 'A = B : k;\n<R2> B = C : k;', /line 1: reaction has no <TAG>, but the one on line 2 has/],
    ['missing ;', '<R1> A = B : k', /line 1: reaction does not end with ';'/],
    ['missing ; before the next reaction', '<R1> A = B : k\n<R2> B = C : k;', /line 1: expected '<TAG> reactants = products : rate ;'/],
    ['directive inside a reaction', '<R1> A = B\n#EQUATIONS\n: k;', /line 1: cannot read term 'B #EQUATIONS'/],
    ['negative coefficient among the reactants', '<R1> A - 0.5 C = B : k;', /line 1: a negative coefficient is allowed among the products only: 'A - 0.5 C'/],
    ['coefficient with an exponent', '<R1> A = 1.0E-3 B : k;', /line 1: coefficients with an exponent are not supported: '1.0E-3 B'/],
    ['coefficient with an exponent, written without a space', '<R1> A = C + 2e5X : k;', /line 1: coefficients with an exponent are not supported/],
    ['unsupported directive', '#INLINE F90_RCONST\n#ENDINLINE', /line 1: unsupported directive '#INLINE'/],
    ['duplicate tag', '<R1> A = B : k;\n<R1> B = C : k;', /line 2: tag <R1> is used twice/],
    ['bad species token', '<R1> A = B C : k;', /line 1: cannot read term 'B C'/],
    ['empty side', '<R1> A = : k;', /line 1: cannot read term ''/],
    ['tag starting with a digit', '<1a> A = B : k;', /line 1: tag <1a> must start with letters/],
  ];
  it.each(cases)('%s', (_name, text, message) => {
    expect(() => parseEqn(text)).toThrow(message);
  });
});
