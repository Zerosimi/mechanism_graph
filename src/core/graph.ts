// The bipartite graph that is drawn: species nodes and reaction nodes, with edges
// reactant -> reaction -> product. Two species are never connected directly.
import { classifyEndpoints } from './classify';
import type { Mechanism, Reaction, Term } from './types';

export interface GraphSettings {
  /** Reaction kinds to draw, e.g. J, R, H. */
  activeKinds: Set<string>;
  /** Species that are not drawn as nodes; they appear in reaction labels instead. */
  hidden: Set<string>;
}

export type SpeciesRole = 'start' | 'end' | 'other';

export interface SpeciesNode {
  id: string;
  name: string;
  role: SpeciesRole;
}

export interface ReactionNode {
  id: string;
  reaction: Reaction;
  /** Reactants without a node: "hv" first for photolysis, then hidden species. */
  hiddenReactants: string[];
  /** Products without a node: the hidden species. */
  hiddenProducts: string[];
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
}

export interface MechanismGraph {
  /** In order of first appearance in the active reactions. */
  species: SpeciesNode[];
  /** In file order. */
  reactions: ReactionNode[];
  edges: GraphEdge[];
  /** Tags of active reactions that are not drawn because all their species are hidden. */
  omitted: string[];
}

export function speciesId(name: string): string {
  return `s:${name}`;
}

export function reactionId(tag: string): string {
  return `r:${tag}`;
}

/**
 * Build the graph of the active reactions. Hidden species get no node and no edges.
 * Start and end species are classified on all active reactions, hidden ones included.
 * Throws if a hidden name is not a species of the mechanism.
 */
export function buildGraph(mechanism: Mechanism, settings: GraphSettings): MechanismGraph {
  checkHiddenDeclared(mechanism, settings.hidden);
  const { start, end } = classifyEndpoints(mechanism, settings.activeKinds);
  const graph: MechanismGraph = { species: [], reactions: [], edges: [], omitted: [] };
  const drawn = new Set<string>();
  const addSpecies = (name: string): void => {
    if (drawn.has(name)) return;
    drawn.add(name);
    const role = start.has(name) ? 'start' : end.has(name) ? 'end' : 'other';
    graph.species.push({ id: speciesId(name), name, role });
  };
  for (const reaction of mechanism.reactions) {
    if (!settings.activeKinds.has(reaction.kind)) continue;
    const reactants = names(reaction.reactants).filter((name) => !settings.hidden.has(name));
    const products = names(reaction.products).filter((name) => !settings.hidden.has(name));
    if (reactants.length === 0 && products.length === 0) {
      graph.omitted.push(reaction.tag);
      continue;
    }
    const id = reactionId(reaction.tag);
    graph.reactions.push({
      id,
      reaction,
      hiddenReactants: [...(reaction.photolysis ? ['hv'] : []), ...hiddenNames(reaction.reactants, settings.hidden)],
      hiddenProducts: hiddenNames(reaction.products, settings.hidden),
    });
    [...reactants, ...products].forEach(addSpecies);
    reactants.forEach((name) => graph.edges.push(makeEdge(speciesId(name), id)));
    products.forEach((name) => graph.edges.push(makeEdge(id, speciesId(name))));
  }
  return graph;
}

/** The text drawn on a reaction node, e.g. "hv → HO2 + OH"; empty if nothing is hidden. */
export function reactionLabel(node: ReactionNode): string {
  if (node.hiddenReactants.length === 0 && node.hiddenProducts.length === 0) return '';
  return `${node.hiddenReactants.join(' + ')} → ${node.hiddenProducts.join(' + ')}`.trim();
}

/**
 * The title of a reaction node in the force view: every reactant (with "hv" for photolysis),
 * then the hidden products, e.g. "CH3O2 + NO → HCHO + HO2" or "ISOP + OH →".
 * Coefficients other than 1 are shown ("2 CH3O2").
 */
export function reactionTitle(node: ReactionNode): string {
  const { reaction } = node;
  const reactants = [...reaction.reactants.map(formatTerm), ...(reaction.photolysis ? ['hv'] : [])];
  const products = reaction.products.filter((term) => node.hiddenProducts.includes(term.species)).map(formatTerm);
  return `${reactants.join(' + ')} → ${products.join(' + ')}`.trim();
}

function formatTerm({ species, coefficient }: Term): string {
  // toPrecision removes float noise from summed coefficients (0.1 + 0.2).
  return coefficient === 1 ? species : `${Number(coefficient.toPrecision(6))} ${species}`;
}

function names(terms: Term[]): string[] {
  return terms.map((term) => term.species);
}

function hiddenNames(terms: Term[], hidden: Set<string>): string[] {
  return names(terms).filter((name) => hidden.has(name));
}

export function makeEdge(source: string, target: string): GraphEdge {
  return { id: `${source}->${target}`, source, target };
}

function checkHiddenDeclared(mechanism: Mechanism, hidden: Set<string>): void {
  const unknown = [...hidden].filter((name) => !mechanism.species.has(name));
  if (unknown.length > 0) {
    throw new Error(`hidden species not declared in the .spc file: ${unknown.join(', ')}`);
  }
}
