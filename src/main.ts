// Entry point: reads the mechanism, builds the graph and wires the panel in index.html to the
// graph view. The mechanism is the one named on the command line (`npm run dev <stem>`).
import { descText, eqnText, name as mechanismName, spcText } from 'virtual:mechanism';
import { checkDrawnSize, defaultHidden, defaultKinds, SUGGESTED_HUB_COUNT } from './core/defaults';
import { buildGraph, isReactionId, speciesId, type GraphSettings, type MechanismGraph } from './core/graph';
import { buildMechanism, reactionKinds } from './core/mechanism';
import { flowDepth, neighbourhood, type Direction } from './core/neighbourhood';
import { shortestRoutes } from './core/path';
import { parseSpeciesDictionary, type SpeciesInfo } from './core/speciesDictionary';
import { onSplitGraph, splitHubs, suggestHubs, type SplitGraph } from './core/split';
import type { Mechanism } from './core/types';
import { setKeyColours } from './view/appearance';
import { renderDetails, type PathDetails, type Selection } from './view/details';
import { GraphView, type ViewState } from './view/graphView';
import { renderKinds, renderSummary } from './view/legend';
import { counted } from './view/text';
import { toViewData, type ViewNode } from './view/viewData';
import './view/style.css';

interface AppState extends ViewState {
  /** The graph on screen: the base graph with the chosen hubs split. */
  drawn: SplitGraph;
  selected: Selection;
  /** The species a path from the selected species leads to; null: no path shown. */
  target: string | null;
}

/** Most routes listed in the details panel. */
const MAX_LISTED_ROUTES = 5;

/** Everything the panel handlers need. */
interface App {
  mechanism: Mechanism;
  /** The reaction kinds and hidden list of the base graph. */
  settings: GraphSettings;
  /** The graph of the chosen reaction kinds and hidden list, before any hub is split. */
  base: MechanismGraph;
  /** Reaction steps below the nearest start species, by node id (see flowDepth). */
  depth: Map<string, number>;
  /** The hub list last suggested: the hub field is refilled only while it still holds it. */
  suggested: string;
  dictionary: Map<string, SpeciesInfo>;
  /** Whether a base graph has been accepted; until then its errors go to the error box. */
  started: boolean;
  state: AppState;
  view: GraphView;
}

function main(): void {
  const mechanism = buildMechanism(spcText, eqnText);
  const dictionary = descText === null ? new Map<string, SpeciesInfo>() : parseSpeciesDictionary(descText, new Set(mechanism.species.keys()));
  document.title = `${mechanismName} · mechanism_graph`;
  setKeyColours(document.documentElement);
  renderKinds(element('kinds', HTMLElement), reactionKinds(mechanism), defaultKinds(mechanism));
  fillDefaultHidden(mechanism);

  const empty: MechanismGraph = { species: [], reactions: [], edges: [], omitted: [] };
  const state: AppState = { drawn: { ...empty, copyOf: new Map() }, selected: null, target: null, highlight: null, interest: new Set() };
  const view = new GraphView(element('graph', HTMLElement), state, {
    flow: () => input('flow').checked,
    particles: () => input('particles').checked,
    labelAll: () => input('labels').checked,
    hideRest: () => input('hide-rest').checked,
    onClick: (node) => selectNode(app, node),
    onStatus: (status) => { element('status', HTMLElement).textContent = `Layout: ${status}`; },
    onError: showError,
  });
  const settings: GraphSettings = { activeKinds: new Set(), hidden: new Set() };
  const app: App = { mechanism, settings, base: empty, depth: new Map(), suggested: '', dictionary, started: false, state, view };
  wireControls(app);
  applySettings(app);
}

function wireControls(app: App): void {
  const { view } = app;
  element('kinds', HTMLElement).addEventListener('change', () => applySettings(app));
  textarea('hidden').addEventListener('change', () => applySettings(app));
  textarea('hidden').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault(); // Enter applies the list (through the change event) instead of starting a new line
    textarea('hidden').blur();
  });
  element('hidden-default', HTMLButtonElement).addEventListener('click', () => {
    fillDefaultHidden(app.mechanism);
    applySettings(app);
  });
  document.querySelectorAll<HTMLInputElement>('input[name=dims]').forEach((radio) => radio.addEventListener('change', () => view.setDimensions(radio.value === '2' ? 2 : 3)));
  element('fit', HTMLButtonElement).addEventListener('click', () => view.fit());
  input('flow').addEventListener('change', () => view.restart());
  for (const id of ['split', 'hubs']) input(id).addEventListener('change', () => rebuild(app));
  input('interest').addEventListener('change', () => setInterest(app));
  for (const id of ['particles', 'labels', 'hide-rest']) input(id).addEventListener('change', () => view.restyle());
  for (const id of ['direction', 'depth']) element(id, HTMLSelectElement).addEventListener('change', () => updateHighlight(app));
  input('search').addEventListener('change', () => search(app, input('search').value));
  input('path-to').addEventListener('change', () => setTarget(app, input('path-to').value));
  window.addEventListener('keydown', (event) => event.key === 'Escape' && select(app, null));
}

/**
 * Rebuilds the base graph from the reaction kinds and the hidden list, recomputes what depends
 * on it, and redraws. A hidden name that is not a species, or a view larger than
 * MAX_DRAWN_NODES, leaves the graph as it was; at start-up the error box explains it.
 */
function applySettings(app: App): void {
  const activeKinds = new Set([...element('kinds', HTMLElement).querySelectorAll<HTMLInputElement>('input:checked')].map((box) => box.value));
  const settings: GraphSettings = { activeKinds, hidden: new Set(names(textarea('hidden'))) };
  try {
    const base = buildGraph(app.mechanism, settings);
    checkDrawnSize(base);
    app.base = base;
    app.settings = settings;
    element('hidden-error', HTMLElement).textContent = '';
  } catch (error) {
    if (app.started) element('hidden-error', HTMLElement).textContent = message(error);
    else showError(error);
    return;
  }
  if (!app.started) element('error', HTMLElement).hidden = true; // a start-up error the panel has now fixed
  app.started = true;
  app.depth = flowDepth(app.base);
  renderSummary(element('summary', HTMLElement), mechanismName, app.base);
  const suggestion = suggestHubs(app.base, SUGGESTED_HUB_COUNT).join(', ');
  if (input('hubs').value === app.suggested) input('hubs').value = suggestion;
  app.suggested = suggestion;
  setInterest(app);
  rebuild(app);
}

function fillDefaultHidden(mechanism: Mechanism): void {
  textarea('hidden').value = [...defaultHidden(mechanism)].join(', ');
}

/**
 * Redraws after the base graph or the split settings change; nodes keep their positions. If the
 * hubs cannot be split, or their copies make the view larger than MAX_DRAWN_NODES, the graph is
 * drawn unsplit: the base may have changed under the hub list.
 */
function rebuild(app: App): void {
  const hubs = input('split').checked ? names(input('hubs')) : [];
  const unsplit: SplitGraph = { ...app.base, copyOf: new Map() };
  try {
    const split = hubs.length > 0 ? splitHubs(app.base, new Set(hubs)) : unsplit;
    checkDrawnSize(split);
    app.state.drawn = split;
    element('hub-error', HTMLElement).textContent = '';
  } catch (error) {
    app.state.drawn = unsplit;
    element('hub-error', HTMLElement).textContent = message(error);
  }
  const { drawn } = app.state;
  element('key-copy', HTMLElement).hidden = drawn.copyOf.size === 0;
  app.view.show(toViewData(drawn, drawn.copyOf, app.depth, app.dictionary, app.view.nodes()));
  updateHighlight(app);
}

/** Reads the species of interest; the names must be species of the graph. */
function setInterest(app: App): void {
  const wanted = names(input('interest'));
  const known = new Set(app.base.species.map((node) => node.name));
  const unknown = wanted.filter((name) => !known.has(name));
  element('interest-error', HTMLElement).textContent = unknown.length > 0 ? `not a species in this view: ${unknown.join(', ')}` : '';
  if (unknown.length > 0) return;
  app.state.interest = new Set(wanted);
  app.view.restyle();
}

/** A click on a node selects its species (all copies) or its reaction; a click elsewhere clears. */
function selectNode(app: App, node: ViewNode | null): void {
  if (!node) select(app, null);
  else select(app, { kind: node.kind === 'reaction' ? 'reaction' : 'species', key: node.name }, node);
}

/** A new selection, or none, also ends the path. The search field shows the selected species. */
function select(app: App, selected: Selection, node?: ViewNode): void {
  app.state.selected = selected;
  input('search').value = selected?.kind === 'species' ? selected.key : '';
  app.state.target = null;
  input('path-to').value = '';
  updateHighlight(app);
  if (node) app.view.flyTo(node);
}

/** The name of the drawn species written as `text`, in any case; undefined if there is none. */
function speciesNamed(app: App, text: string): string | undefined {
  return app.base.species.find((species) => species.name.toLowerCase() === text.trim().toLowerCase())?.name;
}

/** Selects the species named in the search field and flies to it (its first copy if split). */
function search(app: App, text: string): void {
  const name = speciesNamed(app, text);
  if (!name) {
    element('selection', HTMLElement).textContent = `No species '${text}' in this view.`;
    return;
  }
  const selection = { kind: 'species', key: name } as const;
  select(app, selection, nodeOf(app, selection));
}

/** Sets the species the path leads to, by name in any case; an empty field ends the path. */
function setTarget(app: App, text: string): void {
  const name = text.trim();
  const target = speciesNamed(app, name);
  const { selected } = app.state;
  const problem = name === '' ? ''
    : !target ? `No species '${name}' in this view.`
      : selected?.kind !== 'species' ? 'Select a species first: the path starts there.'
        : target === selected.key ? 'The path needs two different species.' : '';
  app.state.target = target && problem === '' ? target : null;
  updateHighlight(app);
  if (problem) element('selection', HTMLElement).textContent = problem;
}

/**
 * The path from the selected species to the target, searched on the graph before hub splitting,
 * so that split hubs do not cut it. Null if no path is asked for, or it cannot be: the selection
 * is a reaction, the target is the selected species, or it is no longer drawn (then it is dropped).
 */
function findPath(app: App): PathDetails | null {
  const { selected, target } = app.state;
  if (target === null || selected?.kind !== 'species' || target === selected.key) return null;
  if (!app.base.species.some((species) => species.name === target)) {
    app.state.target = null;
    input('path-to').value = '';
    return null;
  }
  const [from, to] = [speciesId(selected.key), speciesId(target)];
  const routes = shortestRoutes(app.base, from, to, MAX_LISTED_ROUTES);
  const reverseSteps = routes ? null : shortestRoutes(app.base, to, from, 0)?.steps ?? null;
  return { from: selected.key, to: target, routes, reverseSteps };
}

/** "CH4 → CO: 3 steps, 3 routes." */
function pathMessage({ from, to, routes }: PathDetails): string {
  return `${from} → ${to}: ${routes ? `${counted(routes.steps, 'step')}, ${counted(routes.count, 'route')}` : 'no route'}.`;
}

/**
 * Lights the path to the target if there is one, else the neighbourhood of the selection as far
 * as the direction and depth controls say, and shows its details.
 */
function updateHighlight(app: App): void {
  const { selected, drawn } = app.state;
  const starts = !selected ? [] : selected.kind === 'reaction'
    ? drawn.reactions.filter((r) => r.reaction.tag === selected.key).map((r) => r.id)
    : drawn.species.filter((s) => s.name === selected.key).map((s) => s.id);
  const directionBox = element('direction', HTMLSelectElement);
  const depthBox = element('depth', HTMLSelectElement);
  if (starts.length === 0 && selected) { // its node is no longer drawn
    app.state.selected = null;
    input('search').value = '';
  }
  const path = findPath(app);
  directionBox.disabled = depthBox.disabled = path !== null;
  const lit = path?.routes ? onSplitGraph(path.routes.nodes, drawn)
    : path ? new Set(drawn.species.filter((s) => s.name === path.from || s.name === path.to).map((s) => s.id)) // no route: the two species, all copies
      : starts.length > 0 ? neighbourhood(drawn, starts, directionBox.value as Direction, Number(depthBox.value)) : null;
  app.state.highlight = lit;
  element('selection', HTMLElement).textContent = selectionMessage(app.state.selected, lit, path);
  renderDetails(element('details', HTMLElement), app.state.selected, {
    mechanism: app.mechanism, base: app.base, activeKinds: app.settings.activeKinds, dictionary: app.dictionary,
    onSelect: (selection) => select(app, selection, nodeOf(app, selection)),
  }, path);
  app.view.restyle();
}

/**
 * The line under Explore: the path if there is one, else what is lit, e.g.
 * "CH4: 2 species nodes and 1 reaction lit (both, 1 step)."; a hub copy counts as a species node.
 */
function selectionMessage(selected: Selection, lit: Set<string> | null, path: PathDetails | null): string {
  if (!selected || !lit) return 'Nothing selected.';
  if (path) return pathMessage(path);
  const reactions = [...lit].filter(isReactionId).length;
  const direction = element('direction', HTMLSelectElement).selectedOptions[0]?.text;
  const steps = Number(element('depth', HTMLSelectElement).value);
  return `${selected.key}: ${counted(lit.size - reactions, 'species node')} and ${counted(reactions, 'reaction')} lit `
    + `(${direction}, ${steps === Infinity ? 'all steps' : counted(steps, 'step')}).`;
}

/** The node to fly to for a selection: the reaction, or the species (its first copy if split). */
function nodeOf(app: App, selected: Selection): ViewNode | undefined {
  if (!selected) return undefined;
  return app.view.nodes().find((node) => node.name === selected.key && (node.kind === 'reaction') === (selected.kind === 'reaction'));
}

/** The names in a text field, separated by commas or spaces. */
const names = (field: HTMLInputElement | HTMLTextAreaElement) => field.value.split(/[\s,]+/).filter(Boolean);

const input = (id: string) => element(id, HTMLInputElement);
const textarea = (id: string) => element(id, HTMLTextAreaElement);
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

function element<T extends Element>(id: string, type: { new (): T; prototype: T }): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`index.html has no ${type.name} with id '${id}'`);
  return found;
}

function showError(error: unknown): void {
  console.error(error);
  const box = element('error', HTMLElement);
  box.textContent = `Could not draw the mechanism:\n${message(error)}`;
  box.hidden = false;
}

try {
  main();
} catch (error) {
  showError(error);
}
