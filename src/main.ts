// Entry point: reads the mechanism, builds the graph and wires the panel in index.html to the
// graph view. The mechanism is compiled in; choosing other files in the browser comes later.
import eqnText from '../mechanisms/moguntia.eqn?raw';
import spcText from '../mechanisms/moguntia.spc?raw';
import dictionaryText from '../mechanisms/species_dictionary.csv?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS, SUGGESTED_HUB_COUNT } from './core/defaults';
import { buildGraph, type GraphSettings, type MechanismGraph } from './core/graph';
import { buildMechanism } from './core/mechanism';
import { flowDepth, neighbourhood, type Direction } from './core/neighbourhood';
import { parseSpeciesDictionary, type SpeciesInfo } from './core/speciesDictionary';
import { splitHubs, suggestHubs, type SplitGraph } from './core/split';
import { GraphView, type ViewState } from './view/graphView';
import { renderSummary } from './view/legend';
import { toViewData, type ViewNode } from './view/viewData';
import './view/style.css';

const MECHANISM_NAME = 'moguntia';

/** A species (all its copies) or one reaction, kept by name so that it survives a rebuild. */
type Selection = null | { kind: 'species' | 'reaction'; key: string };

interface AppState extends ViewState {
  /** The graph on screen: the base graph with the chosen hubs split. */
  drawn: SplitGraph;
  selected: Selection;
}

/** Everything the panel handlers need. */
interface App {
  /** The graph before any hub is split. */
  base: MechanismGraph;
  /** Reaction steps below the nearest start species, by node id (see flowDepth). */
  depth: Map<string, number>;
  dictionary: Map<string, SpeciesInfo>;
  state: AppState;
  view: GraphView;
}

function main(): void {
  const mechanism = buildMechanism(spcText, eqnText);
  const settings: GraphSettings = { activeKinds: new Set(DEFAULT_ACTIVE_KINDS), hidden: defaultHidden(mechanism) };
  const base = buildGraph(mechanism, settings);
  const depth = flowDepth(base);
  const dictionary = parseSpeciesDictionary(dictionaryText, new Set(mechanism.species.keys()));
  renderSummary(element('summary', HTMLElement), MECHANISM_NAME, base, settings);
  input('hubs').value = suggestHubs(base, SUGGESTED_HUB_COUNT).join(', ');

  const state: AppState = { drawn: { ...base, copyOf: new Map() }, selected: null, highlight: null, interest: new Set() };
  const view = new GraphView(element('graph', HTMLElement), state, {
    maxDepth: Math.max(...depth.values()),
    flow: () => input('flow').checked,
    particles: () => input('particles').checked,
    labelAll: () => input('labels').checked,
    hideRest: () => input('hide-rest').checked,
    onClick: (node) => selectNode(app, node),
    onStatus: (status) => { element('status', HTMLElement).textContent = `Layout: ${status}`; },
    onError: showError,
  });
  const app: App = { base, depth, dictionary, state, view };
  wireControls(app);
  rebuild(app);
}

function wireControls(app: App): void {
  const { view } = app;
  document.querySelectorAll<HTMLInputElement>('input[name=dims]').forEach((radio) => radio.addEventListener('change', () => view.setDimensions(radio.value === '2' ? 2 : 3)));
  element('fit', HTMLButtonElement).addEventListener('click', () => view.fit());
  input('flow').addEventListener('change', () => view.restart());
  for (const id of ['split', 'hubs']) input(id).addEventListener('change', () => rebuild(app));
  input('interest').addEventListener('change', () => setInterest(app));
  for (const id of ['particles', 'labels', 'hide-rest']) input(id).addEventListener('change', () => view.restyle());
  for (const id of ['direction', 'depth']) element(id, HTMLSelectElement).addEventListener('change', () => updateHighlight(app));
  input('search').addEventListener('change', () => search(app, input('search').value));
  window.addEventListener('keydown', (event) => event.key === 'Escape' && select(app, null));
}

/** Redraws after the split settings change; nodes keep their positions. */
function rebuild(app: App): void {
  const hubs = input('split').checked ? names('hubs') : [];
  try {
    app.state.drawn = hubs.length > 0 ? splitHubs(app.base, new Set(hubs)) : { ...app.base, copyOf: new Map() };
    element('hub-error', HTMLElement).textContent = '';
  } catch (error) {
    element('hub-error', HTMLElement).textContent = error instanceof Error ? error.message : String(error);
    return;
  }
  const { drawn } = app.state;
  app.view.show(toViewData(drawn, drawn.copyOf, app.depth, app.dictionary, app.view.nodes()));
  updateHighlight(app);
}

/** Reads the species of interest; the names must be species of the graph. */
function setInterest(app: App): void {
  const wanted = names('interest');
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
  else select(app, node.kind === 'reaction' ? { kind: 'reaction', key: node.id } : { kind: 'species', key: node.name }, node);
}

function select(app: App, selected: Selection, node?: ViewNode): void {
  app.state.selected = selected;
  updateHighlight(app);
  if (node) app.view.flyTo(node);
}

function search(app: App, text: string): void {
  const node = app.view.nodes().find((n) => n.kind !== 'reaction' && n.name.toLowerCase() === text.trim().toLowerCase());
  if (node) select(app, { kind: 'species', key: node.name }, node);
  else element('selection', HTMLElement).textContent = `No species '${text}' in this view.`;
}

/** Lights the neighbourhood of the selection, as far as the direction and depth controls say. */
function updateHighlight(app: App): void {
  const { selected, drawn } = app.state;
  const starts = !selected ? [] : selected.kind === 'reaction'
    ? drawn.reactions.filter((r) => r.id === selected.key).map((r) => r.id)
    : drawn.species.filter((s) => s.name === selected.key).map((s) => s.id);
  const direction = element('direction', HTMLSelectElement).value as Direction;
  const steps = Number(element('depth', HTMLSelectElement).value);
  const lit = starts.length > 0 ? neighbourhood(drawn, starts, direction, steps) : null;
  app.state.highlight = lit;
  element('selection', HTMLElement).textContent = !lit ? 'Nothing selected.'
    : `${selected?.key}: ${[...lit].filter((id) => id.startsWith('s:')).length} species nodes and `
      + `${[...lit].filter((id) => id.startsWith('r:')).length} reactions lit (${direction}, ${steps === Infinity ? 'all' : steps} steps).`;
  app.view.restyle();
}

/** The names in a text field, separated by commas or spaces. */
const names = (id: string) => input(id).value.split(/[\s,]+/).filter(Boolean);

const input = (id: string) => element(id, HTMLInputElement);

function element<T extends Element>(id: string, type: { new (): T; prototype: T }): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`index.html has no ${type.name} with id '${id}'`);
  return found;
}

function showError(error: unknown): void {
  console.error(error);
  const box = element('error', HTMLElement);
  box.textContent = `Could not draw the mechanism:\n${error instanceof Error ? error.message : String(error)}`;
  box.hidden = false;
}

try {
  main();
} catch (error) {
  showError(error);
}
