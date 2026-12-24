// The summary at the top of the panel: the mechanism, the size of its graph and the settings
// that built it. The colour key is static and lives in index.html.
import type { GraphSettings, MechanismGraph } from '../core/graph';

export function renderSummary(element: HTMLElement, name: string, graph: MechanismGraph, settings: GraphSettings): void {
  element.replaceChildren(
    html('h1', '', name),
    html('p', 'muted', `${graph.species.length} species · ${graph.reactions.length} reactions · ${graph.edges.length} edges`),
    html('p', 'muted', `Reaction kinds: ${[...settings.activeKinds].join(', ')}`),
    html('p', 'muted', `Hidden: ${[...settings.hidden].join(', ')}`),
    html('p', 'muted', `Not drawn: ${graph.omitted.length} reactions with only hidden species`),
  );
}

/** An element with a class and text. Text is set as textContent, never parsed as HTML. */
function html<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}
