// The details panel: what the selected species or reaction is, with links that select the
// reactions and species it connects to. Text is set as textContent, never parsed as HTML.
import { lossPartners, speciesReactions, type PartnerGroup } from '../core/details';
import { formulaQuantities } from '../core/formula';
import { reactionId, type MechanismGraph } from '../core/graph';
import type { Routes } from '../core/path';
import type { SpeciesInfo } from '../core/speciesDictionary';
import { carbonOxidationState, parseSmiles } from '../core/structure';
import type { Mechanism, Reaction, Term } from '../core/types';
import { html } from './legend';
import { subscriptDigits } from './viewData';

/** Most partner groups in the loss summary of a species. */
const MAX_PARTNER_GROUPS = 5;

/** A species (all its copies) or one reaction, kept by name so that it survives a rebuild. */
export type Selection = null | { kind: 'species' | 'reaction'; key: string };

export interface DetailsContext {
  mechanism: Mechanism;
  /** The graph before any hub is split: which species are drawn, and their roles. */
  base: MechanismGraph;
  activeKinds: Set<string>;
  dictionary: Map<string, SpeciesInfo>;
  /** Selects a species or reaction, as a click on its node does. */
  onSelect: (selection: Selection) => void;
}

/** The path from the selected species to a target species. */
export interface PathDetails {
  from: string;
  to: string;
  /** The shortest routes, or null if there is none. */
  routes: Routes | null;
  /** Without a route: the steps of the shortest route from `to` to `from`, null if there is none either. */
  reverseSteps: number | null;
}

/** Shows the path, else the details of the selection, or hides the panel when nothing is selected. */
export function renderDetails(element: HTMLElement, selected: Selection, context: DetailsContext, path: PathDetails | null = null): void {
  element.hidden = selected === null;
  if (!selected) element.replaceChildren();
  else if (path) element.replaceChildren(...pathDetails(path, context));
  else element.replaceChildren(...(selected.kind === 'species' ? speciesDetails(selected.key, context) : reactionDetails(selected.key, context)));
}

/** "3 steps", "1 route". */
export const counted = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

/** The route length and number, then one line per route with its species and reaction tags as links. */
function pathDetails({ from, to, routes, reverseSteps }: PathDetails, context: DetailsContext): HTMLElement[] {
  const heading = html('h2', '', `${from} → ${to}`);
  if (!routes) {
    const other = reverseSteps === null ? 'No route the other way either.' : `From ${to} to ${from}: ${counted(reverseSteps, 'step')}.`;
    return [heading, html('p', '', `No route from ${from} to ${to}.`), html('p', 'muted', other)];
  }
  const list = html('ul', '');
  for (const route of routes.routes) {
    const item = html('li', '');
    item.append(...route.flatMap((id, i) => [i === 0 ? '' : ' → ', id.startsWith('r:')
      ? link(id.slice(2), { kind: 'reaction', key: id }, context)
      : link(id.slice(2), { kind: 'species', key: id.slice(2) }, context)]));
    list.append(item);
  }
  const more = routes.count - routes.routes.length;
  return [
    heading,
    html('p', 'muted', `${counted(routes.steps, 'step')} · ${counted(routes.count, 'route')}`),
    list,
    ...(more > 0 ? [html('p', 'muted', `+${more} more`)] : []),
  ];
}

function speciesDetails(name: string, context: DetailsContext): HTMLElement[] {
  const node = context.base.species.find((species) => species.name === name);
  if (!node) throw new Error(`details: ${name} is not a species node in this view`);
  const info = context.dictionary.get(name);
  const { loss, production, unticked } = speciesReactions(context.mechanism, name, context.activeKinds);
  return [
    html('h2', '', name),
    ...description(info),
    html('p', '', `${node.role} species`),
    ...reactionList('Lost in', loss, context, lossSummary(name, loss, context)),
    ...reactionList('Produced in', production, context),
    ...(unticked.length === 0 ? [] : [html('p', 'muted', `Not drawn (unticked kinds): ${unticked.map(([kind, n]) => `${kind} ${n}`).join(', ')}`)]),
  ];
}

/**
 * The species description, one line each, empty parts left out: formula and common name;
 * quantities derived from them; class, origin and "lumped"; families; SMILES; notes.
 */
function description(info: SpeciesInfo | undefined): HTMLElement[] {
  if (!info) return [html('p', 'muted', 'no entry in the species dictionary')];
  const lines = [
    [subscriptDigits(info.formula), info.commonName],
    derived(info),
    [info.chemicalClass, info.origin, info.lumped ? 'lumped' : ''],
    [info.families.length > 0 ? `families ${info.families.join(', ')}` : ''],
    [info.smiles ? `SMILES ${info.smiles}` : ''],
  ].map((parts) => parts.filter(Boolean).join(' · ')).filter(Boolean);
  return [...lines.map((line) => html('p', 'muted', line)), ...(info.notes ? [html('p', '', info.notes)] : [])];
}

/**
 * Molar mass, carbon number and O:C from the formula; the average carbon oxidation state from
 * the SMILES only, because the formula estimate is wrong for peroxides and nitrates.
 */
function derived(info: SpeciesInfo): string[] {
  const parts: string[] = [];
  if (info.formula) {
    const { molarMass, carbonNumber, oxygenToCarbon } = formulaQuantities(info.formula);
    parts.push(`${molarMass.toFixed(2)} g/mol`);
    if (oxygenToCarbon !== null) parts.push(`${carbonNumber} C`, `O:C ${oxygenToCarbon.toFixed(2)}`);
  }
  const oxidationState = info.smiles ? carbonOxidationState(parseSmiles(info.smiles)) : null;
  if (oxidationState !== null) parts.push(`OSc ${signed(oxidationState)}`);
  return parts;
}

/** "+0.50", "0.00", "−2.00" (with a minus sign, not a hyphen). */
function signed(value: number): string {
  const text = Math.abs(value).toFixed(2);
  if (text === '0.00') return text;
  return `${value > 0 ? '+' : '−'}${text}`;
}

/** "Lost in 3 reactions", the summary if any, then one line per reaction: its tag as a link and its equation. */
function reactionList(title: string, reactions: Reaction[], context: DetailsContext, summary: HTMLElement[] = []): HTMLElement[] {
  const heading = html('h3', '', `${title} ${reactions.length} ${reactions.length === 1 ? 'reaction' : 'reactions'}`);
  if (reactions.length === 0) return [heading];
  const list = html('ul', '');
  for (const reaction of reactions) {
    const item = html('li', '');
    item.append(link(reaction.tag, { kind: 'reaction', key: reactionId(reaction.tag) }, context), ` ${reaction.equation}`);
    list.append(item);
  }
  return [heading, ...summary, list];
}

/** "with hv (2) · OH (1) · +3 more": the loss reactions grouped by partner. */
function lossSummary(name: string, loss: Reaction[], context: DetailsContext): HTMLElement[] {
  const { groups, more } = lossPartners(loss, name, MAX_PARTNER_GROUPS);
  const drawn = drawnNames(context);
  const line = html('p', 'summary', 'with ');
  groups.forEach((group, i) => line.append(i === 0 ? '' : ' · ', ...partnerGroup(group, name, drawn, context)));
  if (more > 0) line.append(` · +${more} more`);
  return [line];
}

/** "O2 + M (1)": drawn partners as links, hidden ones muted; the species itself is "itself". */
function partnerGroup({ partners, count }: PartnerGroup, name: string, drawn: Set<string>, context: DetailsContext): (Node | string)[] {
  const names = partners.map((partner) => (partner === 'hv' ? 'hv' : partner === name ? 'itself'
    : drawn.has(partner) ? link(partner, { kind: 'species', key: partner }, context) : hiddenName(partner)));
  return [...(names.length === 0 ? ['no partner'] : names.flatMap((part, i) => (i === 0 ? [part] : [' + ', part]))), ` (${count})`];
}

/** Names of the species drawn as nodes. */
function drawnNames(context: DetailsContext): Set<string> {
  return new Set(context.base.species.map((species) => species.name));
}

function reactionDetails(id: string, context: DetailsContext): HTMLElement[] {
  const node = context.base.reactions.find((reaction) => reaction.id === id);
  if (!node) throw new Error(`details: ${id} is not a reaction node in this view`);
  const { reaction } = node;
  const drawn = drawnNames(context);
  const equation = html('p', '');
  equation.append(...side(reaction.photolysis ? ['hv'] : [], reaction.reactants, drawn, context), ' = ', ...side([], reaction.products, drawn, context));
  return [
    html('h2', '', reaction.tag),
    equation,
    html('p', 'muted', `kind ${reaction.kind} · line ${reaction.line} of the .eqn · rate ${reaction.rateExpression}`),
  ];
}

/**
 * One side of an equation, coefficient 1 left out: drawn species as links, hidden ones muted.
 * A negative coefficient is written with '-', as in the .eqn (`- 0.11 PAR`).
 */
function side(prefix: string[], terms: Term[], drawn: Set<string>, context: DetailsContext): (Node | string)[] {
  const parts = [
    ...prefix.map((text) => ({ sign: '+', nodes: [text] })),
    ...terms.map((term) => {
      const size = Math.abs(term.coefficient);
      return {
        sign: term.coefficient < 0 ? '-' : '+',
        nodes: [
          size === 1 ? '' : `${size} `,
          drawn.has(term.species) ? link(term.species, { kind: 'species', key: term.species }, context) : hiddenName(term.species),
        ],
      };
    }),
  ];
  return parts.flatMap(({ sign, nodes }, i) => (i === 0 ? [sign === '-' ? '- ' : '', ...nodes] : [` ${sign} `, ...nodes]));
}

function link(text: string, selection: Selection, context: DetailsContext): HTMLButtonElement {
  const button = html('button', 'link', text);
  button.type = 'button';
  button.addEventListener('click', () => context.onSelect(selection));
  return button;
}

function hiddenName(name: string): HTMLElement {
  const span = html('span', 'hidden-species', name);
  span.title = 'hidden';
  return span;
}
