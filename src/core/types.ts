// Data model of a KPP mechanism, as read from the .spc and .eqn files.

/** One species on one side of a reaction. */
export interface Term {
  species: string;
  /** Stoichiometric coefficient (dimensionless). Repeated species are summed. */
  coefficient: number;
}

/** One reaction of the .eqn file. */
export interface Reaction {
  /** Equation tag without the angle brackets, e.g. "R141". */
  tag: string;
  /** Leading letters of the tag, e.g. "J", "R", "TI". Used to filter reactions. */
  kind: string;
  /** True if "hv" is among the reactants. */
  photolysis: boolean;
  /** Reactants without "hv". */
  reactants: Term[];
  products: Term[];
  /** Reaction text without comments and with collapsed whitespace, for display. */
  equation: string;
  /** Rate expression as written after the ':', e.g. "RR_DUMMY". */
  rateExpression: string;
  /** 1-based line number in the .eqn file. */
  line: number;
}

/** One species declared in the .spc file. */
export interface SpeciesDefinition {
  name: string;
  /** True if declared under #DEFFIX (held constant by KPP). */
  fixed: boolean;
  /** Elemental composition as written, e.g. "C + 4H" or "IGNORE". */
  composition: string;
}

export interface Mechanism {
  /** Every species declared in the .spc file, keyed by name. */
  species: Map<string, SpeciesDefinition>;
  /** Reactions in file order. */
  reactions: Reaction[];
}
