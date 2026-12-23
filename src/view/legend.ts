// The legend panel: colour key, counts and the settings of the current view.
import type { GraphSettings, MechanismGraph } from '../core/graph';

export function renderLegend(element: HTMLElement, title: string, graph: MechanismGraph, settings: GraphSettings, onFit: () => void): void {
  const count = (role: string) => graph.species.filter((node) => node.role === role).length;
  const key = html('ul', 'key');
  key.append(
    keyItem('start', `start species (${count('start')}): only lost`),
    keyItem('end', `end species (${count('end')}): only produced`),
    keyItem('other', 'other species'),
    keyItem('reaction', 'reaction, labelled with its hidden species'),
  );
  const fit = html('button', '', 'Fit');
  fit.addEventListener('click', onFit);
  element.replaceChildren(
    html('h1', '', title),
    key,
    html('p', '', `${graph.species.length} species · ${graph.reactions.length} reactions · ${graph.edges.length} edges`),
    html('p', '', `Reaction kinds: ${[...settings.activeKinds].join(', ')}`),
    html('p', '', `Hidden: ${[...settings.hidden].join(', ')}`),
    html('p', '', `Not drawn: ${graph.omitted.length} reactions with only hidden species`),
    fit,
  );
}

function keyItem(swatch: string, text: string): HTMLLIElement {
  const item = html('li', '');
  item.append(html('span', `swatch ${swatch}`), text);
  return item;
}

/** An element with a class and text. Text is set as textContent, never parsed as HTML. */
function html<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}
