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
  });

  it('sums a species listed twice on one side', () => {
    const reaction = parseOne('<J052> MVK + hv = 0.6 C3H6 + 0.6 CO + 0.4 CO : 0;');
    expect(reaction.products[1].species).toBe('CO');
    expect(reaction.products[1].coefficient).toBeCloseTo(1.0, 12);
    expect(parseOne('<R004> HO2 + HO2 = H2O2 : k;').reactants).toEqual([{ species: 'HO2', coefficient: 2 }]);
  });

  it('keeps a species that appears on both sides on both sides', () => {
    const reaction = parseOne('<R029> OH + A = OH + B : k;');
    expect(reaction.reactants.map((t) => t.species)).toContain('OH');
    expect(reaction.products.map((t) => t.species)).toContain('OH');
  });

  it('takes the leading letters of the tag as the kind', () => {
    const kinds = parseEqn('<TI001> TRANSPORT = NO : k;\n<J001a> O3 + hv = O1D : 0;').map((r) => r.kind);
    expect(kinds).toEqual(['TI', 'J']);
  });
});

describe('parseEqn: errors name the line', () => {
  const cases: [string, string, RegExp][] = [
    ['missing tag', '#EQUATIONS\nA = B : k;', /line 2: reaction has no <TAG>/],
    ['missing ;', '<R1> A = B : k', /line 1: a reaction must fit on one line and end with ';'/],
    ['reaction over two lines', '<R1> A =\n B : k;', /line 1: a reaction must fit on one line/],
    ['negative coefficient', '<R1> A = B - 0.5 C : k;', /line 1: negative coefficients are not supported/],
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
