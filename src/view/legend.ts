// Panel parts built from the mechanism: the summary at the top (the mechanism and the size of its
// graph) and the reaction-kind checkboxes. The colour key is static and lives in index.html.
import type { MechanismGraph } from '../core/graph';
import type { KindSummary } from '../core/mechanism';

export function renderSummary(element: HTMLElement, name: string, graph: MechanismGraph): void {
  element.replaceChildren(
    html('h1', '', name),
    html('p', 'muted', `${graph.species.length} species · ${graph.reactions.length} reactions · ${graph.edges.length} edges`),
    html('p', 'muted', `Not drawn: ${graph.omitted.length} reactions with only hidden species`),
  );
}

/** One checkbox per kind, labelled "J (59)"; hovering shows the first reaction of the kind. */
export function renderKinds(element: HTMLElement, kinds: KindSummary[], active: Set<string>): void {
  element.replaceChildren(...kinds.map(({ kind, count, first }) => {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = kind;
    box.checked = active.has(kind);
    const label = html('label', '', ` ${kind} (${count})`);
    label.title = `${first.tag}: ${first.equation}`;
    label.prepend(box);
    return label;
  }));
}

/** An element with a class and text. Text is set as textContent, never parsed as HTML. */
export function html<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}
