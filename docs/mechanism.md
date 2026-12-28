# Reading a mechanism

The app reads a KPP species file (`.spc`) and equation file (`.eqn`) into the model in `src/core/types.ts` and finds the start and end species. The graph is built from this model.

## Entry points

- `buildMechanism(spcText, eqnText)` (`src/core/mechanism.ts`) parses both files and checks that every species used in a reaction is declared in the `.spc`; the error for an undeclared one says that a placeholder such as a sink belongs under `#DEFFIX`. Errors start with `.spc:` or `.eqn:` and name the line.
- `classifyEndpoints(mechanism, activeKinds)` (`src/core/classify.ts`) returns the start and end species for a set of reaction kinds.
- `reactionKinds(mechanism)` (`src/core/mechanism.ts`) lists the kinds in order of first appearance, each with its number of reactions and its first reaction, for the panel's checkboxes.

## Accepted `.eqn` syntax

- An optional `#EQUATIONS` line, then reactions `<TAG> REACTANTS = PRODUCTS : RATE ;`. A reaction ends at its `;` and may span lines, as in KPP; errors name the line where it starts. Several reactions may share a line.
- Directives are read in any case, as in KPP: `#Equations` is `#EQUATIONS`.
- A tag is unique. It starts with letters, followed by letters, digits or `_`.
- Tags go on every reaction or on none. If none has one, as in many KPP example models, the reactions are numbered `R1`, `R2`, … in file order, counting only active reactions. A file with tags on some reactions only stops with an error that names a line with a tag and one without, because a generated number could clash with a written tag.
- Comments are `{...}` (may span lines and may sit inside a side, as in `= O1D {+O2}`) and `//` up to the end of the line. Whichever starts first wins.
- A coefficient may be written with or without a space: `2 OH`, `2OH`, `0.7 CO`, `.5 X`, `0. X`. KPP species names start with a letter, so a leading number is always a coefficient. Without one, it is 1.
- A species listed twice on one side is summed: `HO2 + HO2` gives HO2 the coefficient 2.
- A species on both sides stays on both sides.
- A product after a minus sign gets a negative coefficient, as in KPP: `= 0.76 ROR - 0.11 PAR` means PAR is consumed. Such a product is drawn as a loss edge (species → reaction), counts as lost for start and end species, and is listed under the losses of the details panel; a species that is also a reactant gets one loss edge. The equation text keeps the minus (`src/core/sides.ts`).
- `hv`, in any case (`HV`), is removed from the reactants and marks the reaction as photolysis. The equation text keeps it as written.
- The rate expression is kept as text.

## Accepted `.spc` syntax

- `#include` lines are skipped. Species are defined in `#DEFVAR` and `#DEFFIX` sections, one `NAME = composition ;` per line. Directives are read in any case.
- `#DEFRAD`, a section of old KPP versions, stops with an error that suggests `#DEFVAR`.
- Comments work as in the `.eqn`.
- `#DEFFIX` species are marked as fixed.
- The composition is kept as text.

## Reaction kinds

The kind of a reaction is the leading letters of its tag: `J001a` has kind `J`, `TI001` has kind `TI`. The app gives the letters no meaning of their own, except that J and R are drawn at the start, or every kind if the mechanism has neither. Numbered reactions all have kind `R`, so the kinds cannot filter them.

## Start and end species

- A **start species** has at least one loss reaction and no production reaction among the active kinds. An **end species** has the reverse.
- Fixed species are never start or end species.
- A species on both sides of one reaction counts as both lost and produced.
- The whole mechanism is classified for the active kinds, not only the part on screen. Otherwise every leaf of a neighbourhood would look like a start or end species.
- An active kind that does not occur in the mechanism throws an error, so a typo cannot silently empty the result.

## Known limitations

- In the `.eqn`, `#EQUATIONS` is the only directive accepted. `#INLINE`, `#include` and any other directive stop with an error.
- A directive needs a line of its own, outside a reaction. Text after `#EQUATIONS`, `#DEFVAR` or `#DEFFIX` on the same line is ignored without a message.
- A rate expression cannot contain `=`. This is what catches a missing `;`, which would otherwise merge the next reaction into the rate.
- Tags on some reactions only, and tags that start with a digit, stop with an error.
- Generated numbers change when a reaction is added or commented out above. Labels in comments, such as `{ 12.}`, are not read: in the KPP examples they repeat and are mixed with section headings.
- A minus sign among the reactants, and coefficients with an exponent (`1.0E-3`, `2e5X`), stop with an error.
- A species written as a product and as a negative product of one reaction is summed: `C - 0.5 C` is a product with 0.5.
- A product with coefficient 0 still counts as produced.
- The composition is not split into elements, so there is no mass-balance check.
- Rate expressions are never evaluated.
