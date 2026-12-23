// Entry point: read moguntia, build the default view, lay it out in a web worker and draw it.
import ELK from 'elkjs/lib/elk-api.js';
import elkWorkerUrl from 'elkjs/lib/elk-worker.min.js?url';
import eqnText from '../mechanisms/moguntia.eqn?raw';
import spcText from '../mechanisms/moguntia.spc?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS } from './core/defaults';
import { buildGraph } from './core/graph';
import { layoutGraph } from './core/layout';
import { buildMechanism } from './core/mechanism';
import { renderLegend } from './view/legend';
import { enablePanZoom } from './view/panZoom';
import { measureText, renderGraph } from './view/render';
import './view/style.css';

const MECHANISM_NAME = 'moguntia';

async function main(): Promise<void> {
  const mechanism = buildMechanism(spcText, eqnText);
  const settings = { activeKinds: new Set(DEFAULT_ACTIVE_KINDS), hidden: defaultHidden(mechanism) };
  const graph = buildGraph(mechanism, settings);
  byId('status', HTMLElement).textContent = 'Laying out…';
  const elk = new ELK({ workerUrl: elkWorkerUrl });
  const layout = await layoutGraph(elk, graph, measureText());
  elk.terminateWorker();
  const viewport = byId('viewport', SVGGElement);
  renderGraph(viewport, graph, layout);
  const panZoom = enablePanZoom(byId('graph', SVGSVGElement), viewport, layout);
  renderLegend(byId('legend', HTMLElement), MECHANISM_NAME, graph, settings, panZoom.fit);
  panZoom.fit();
  byId('status', HTMLElement).hidden = true;
}

function showError(error: unknown): void {
  console.error(error);
  const message = error instanceof Error ? error.message : String(error);
  const box = byId('error', HTMLElement);
  box.textContent = `Could not draw the mechanism:\n${message}`;
  box.hidden = false;
  byId('status', HTMLElement).hidden = true;
}

/** The element of index.html with this id; throws if it is missing or of another type. */
function byId<T extends Element>(id: string, type: { new (): T; prototype: T }): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`index.html has no ${type.name} with id '${id}'`);
  return element;
}

main().catch(showError);
