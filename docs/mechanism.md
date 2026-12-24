# Stage 1: reading a mechanism

Turns a KPP species file (`.spc`) and equation file (`.eqn`) into the model in `src/core/types.ts`, and finds the start and end species. Everything later (graph, filters, layout) builds on this model.

## Entry points

- `buildMechanism(spcText, eqnText)` (`src/core/mechanism.ts`) parses both files and checks that every species used in a reaction is declared in the `.spc`. Errors start with `.spc:` or `.eqn:` and name the line.
- `classifyEndpoints(mechanism, activeKinds)` (`src/core/classify.ts`) returns the start and end species for a set of reaction kinds.
- `reactionKinds(mechanism)` (`src/core/mechanism.ts`) lists the kinds in order of first appearance, each with its number of reactions and its first reaction, for the panel's kind checkboxes.

## Accepted `.eqn` syntax

Every rule below is needed for `mechanisms/moguntia.eqn`.

- A `#EQUATIONS` line, then one reaction per line: `<TAG> REACTANTS = PRODUCTS : RATE ;`.
- Comments are `{...}` (may span lines and may sit inside a side, as in `= O1D {+O2}`) and `//` up to the end of the line. Whichever starts first wins. A line starting with `//` is a commented-out reaction.
- A coefficient may be written with or without a space: `2 OH`, `2OH`, `0.7 C2O3`, `.5 X`, `0. X`. KPP species names start with a letter, so a leading number is always a coefficient. Without a coefficient, it is 1.
- A species listed twice on one side is summed: `0.6 CO + … + 0.4 CO` in J052 gives CO 1.0, and `HO2 + HO2` in R004 gives HO2 2.
- A species on both sides stays on both sides. Moguntia has 17 such reactions, mostly with OH (e.g. R029).
- `hv` is removed from the reactants and sets `photolysis`.
- The rate expression is kept as text. In moguntia all rates are dummies (`RR_DUMMY`, `0`) that the model driver sets at runtime.

## Accepted `.spc` syntax

- `#include` lines are skipped. Species are defined in `#DEFVAR` and `#DEFFIX` sections, one `NAME = composition ;` per line.
- `#DEFFIX` species get `fixed: true`. In moguntia these are the fixed species (H2O, O2, M, …) and the placeholders AIR, DUMMY, EMISSION, DEPOSITION and TRANSPORT.
- The composition is kept as text.

## Reaction kinds

`kind` is the leading letters of the tag. In moguntia these are `J` photolysis, `R` thermal, `H` heterogeneous, `D` deposition, `E` emission, `TI` transport in, and `TO` transport out. `D`, `E`, `TI` and `TO` reactions link a species to a placeholder, so they are the kinds a user usually switches off.

## Start and end species

- A **start species** has at least one loss reaction and no production reaction among the active kinds. An **end species** has the reverse.
- Fixed species are never start or end species. Without this rule, H2O would become an end species through H004.
- A species on both sides of one reaction counts as both lost and produced.
- Classification uses the whole mechanism for the active kinds. Later steps must not reclassify on the current view, or every leaf of a neighbourhood view would look like a start or end species.
- An active kind that does not occur in the mechanism throws, so a typo cannot silently empty the result.

Results for moguntia (checked in `verification/01-parser/`):

| Active kinds | Start species | End species |
|---|---|---|
| J, R, H | AROM, C2H2, C2H6, C3H8, C4H10, CH4, DMS, ISOP, RN222, TERP | ELVOC, H2SO4, MSA, PB210, SVOC |
| J, R, H, D | as above | ELVOC, MSA, PB210, SVOC |
| J, R, H, E | none | ELVOC, H2SO4, MSA, PB210, SVOC |
| all | none | none |

## Known limitations

- A reaction must fit on one line. A reaction spread over several lines stops with an error.
- In the `.eqn`, `#EQUATIONS` is the only directive accepted. `#INLINE`, `#include` and any other directive stop with an error.
- Every reaction needs a `<TAG>`. Untagged reactions stop with an error instead of getting generated tags, because the tag filter and the future rates CSV depend on stable tags.
- Negative coefficients stop with an error.
- The composition is not split into elements, so there is no mass-balance check.
- Rate expressions are stored as text and never evaluated.
- `species_dictionary.csv` is read separately by `parseSpeciesDictionary` (`src/core/speciesDictionary.ts`) for the hover texts; see `docs/graph-view.md`.
