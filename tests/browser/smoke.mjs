// Smoke test of the whole app in headless Chrome, on a copy of the example mechanism. Starts
// `npm run dev` on the copy, drives Chrome over the DevTools protocol (Node's built-in WebSocket,
// no extra dependencies) and compares the panel texts with the expected values: the first view,
// a selected species, a path and a reaction, more kinds, split hubs, 2D, and a reload after the .eqn is
// edited, first with a new reaction and then with an error. Chrome draws WebGL in software
// (SwiftShader), so no graphics card is needed. Expected numbers are those of tests/*.test.ts.
//
// Usage, from the repository root:
//   npm run test:browser -- <chrome-executable> [screenshot-folder]
// On macOS the executable is usually "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome".
import { spawn } from 'node:child_process';
import { appendFileSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const WINDOW = { width: 1600, height: 1000 };
const SETTLE_TIMEOUT_MS = 60_000;
const RELOAD_TIMEOUT_MS = 30_000;
const DETAILS_WAIT_MS = 1500;

const text = (id) => `document.getElementById('${id}').textContent`;
const value = (id) => `document.getElementById('${id}').value`;
const hidden = (id) => `document.getElementById('${id}').hidden`;
const click = (id) => `document.getElementById('${id}').click()`;
const setValue = (id, v) => `(() => { const el = document.getElementById('${id}'); el.value = '${v}'; el.dispatchEvent(new Event('change')); })()`;
const kind = (k) => `document.querySelector('#kinds input[value="${k}"]').click()`;
const followLink = (label) => `[...document.querySelectorAll('#details .link')].find((e) => e.textContent === '${label}').click()`;
const ESCAPE = `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`;
const TWO_D = `document.querySelector('input[name="dims"][value="2"]').click()`;
const SUMMARY = `[...document.querySelectorAll('#summary h1, #summary p')].map((e) => e.textContent).join(' | ')`;
const KINDS = `[...document.querySelectorAll('#kinds label')].map((e) => e.textContent.trim() + (e.querySelector('input').checked ? '*' : '')).join(' ')`;
const BLOCKS = `[...document.querySelectorAll('#details h2, #details h3, #details p')].map((e) => e.textContent).join(' | ')`;
const LINKS = `[...document.querySelectorAll('#details .link')].map((e) => e.textContent).join(' ')`;

const EXAMPLE_EQN_LINES = readFileSync('mechanisms/example.eqn', 'utf8').split('\n').length - 1;
const NEW_REACTION = '<R999> CH4 + OH = HCHO : K_TEST ;\n';
const BAD_REACTION = '<R998> CH4 + XYZ = HCHO : K_TEST ;\n';

async function main() {
  const [chromePath, screenshots] = process.argv.slice(2);
  if (!chromePath) throw new Error('usage: npm run test:browser -- <chrome-executable> [screenshot-folder]');
  const folder = mkdtempSync(join(tmpdir(), 'mechanism_graph-smoke-'));
  for (const ext of ['spc', 'eqn', 'desc.csv']) copyFileSync(`mechanisms/example.${ext}`, join(folder, `example.${ext}`));
  const server = spawn('node', ['scripts/vite.mjs', 'dev', join(folder, 'example')]);
  const profile = mkdtempSync(join(tmpdir(), 'mechanism_graph-smoke-chrome-'));
  const chrome = spawn(chromePath, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--no-default-browser-check', 'about:blank']);
  const results = [];
  try {
    const page = await connect(await pageSocketUrl(chrome));
    const check = async (label, expectations) => {
      for (const [expression, expected] of Object.entries(expectations)) {
        results.push({ check: `${label}: ${expression}`, expected, actual: await evaluate(page, expression) });
      }
      if (screenshots) await screenshot(page, join(screenshots, `${label}.png`));
    };
    const errors = await open(page, await serverUrl(server));

    await waitForSettled(page);
    await check('1-start', {
      [SUMMARY]: 'example | 19 species · 29 reactions · 49 edges | Not drawn: 3 reactions with only hidden species',
      [KINDS]: 'J (7)* R (25)* H (1) E (6) D (4) TI (3) TO (3)',
      ['document.title']: 'example · mechanism_graph',
      [value('hidden')]: 'H2O, H2, O2, CO2, M, EMISSION, DEPOSITION, TRANSPORT, OH, HO2, NO, NO2, NO3, O3',
      [value('hubs')]: 'CH3O2, HCHO, CO, CH3CO3',
      [text('selection')]: 'Nothing selected.',
      [hidden('details')]: true,
      ["!!document.createElement('canvas').getContext('webgl2')"]: true,
    });

    await act(page, setValue('search', 'CH4'), DETAILS_WAIT_MS);
    await check('2-ch4', {
      [text('selection')]: 'CH4: 2 species nodes and 1 reaction lit (both, 1 step).',
      [BLOCKS]: 'CH4 | CH₄ · methane | 16.04 g/mol · 1 C · O:C 0.00 · OSc −4.00 | alkane · anthropogenic and natural | SMILES C '
        + '| start species | Lost in 1 reaction | with OH (1) | Produced in 0 reactions | Not drawn (unticked kinds): E 1',
      [LINKS]: 'R101',
    });

    await act(page, setValue('path-to', 'hcho'), DETAILS_WAIT_MS);
    await check('2b-path', {
      [text('selection')]: 'CH4 → HCHO: 2 steps, 1 route.',
      [LINKS]: 'CH4 R101 CH3O2 R102 HCHO',
    });

    await act(page, followLink('R101'), DETAILS_WAIT_MS);
    await check('3-r101', {
      [text('selection')]: 'R101: 2 species nodes and 3 reactions lit (both, 1 step).',
      [BLOCKS]: 'R101 | CH4 + OH = CH3O2 | kind R · line 31 of the .eqn · rate K_CH4_OH',
      [LINKS]: 'CH4 CH3O2',
    });

    await act(page, `${ESCAPE}; ${kind('E')}; ${kind('D')}`);
    await waitForSettled(page);
    await act(page, setValue('search', 'ch4'), DETAILS_WAIT_MS);
    await check('4-emission-deposition', {
      [value('search')]: 'CH4',
      [hidden('details')]: false,
      [SUMMARY]: 'example | 19 species · 37 reactions · 57 edges | Not drawn: 5 reactions with only hidden species',
      [LINKS]: 'R101 E001',
      [`[...document.querySelectorAll('#details > p:not(.summary)')].at(-1).textContent`]: 'other species',
    });

    await act(page, `${ESCAPE}; ${click('split')}`);
    await waitForSettled(page);
    await check('5-split', { [hidden('key-copy')]: false, [text('hub-error')]: '' });

    await act(page, TWO_D);
    await waitForSettled(page);
    await check('6-2d', { [hidden('error')]: true });
    results.push({ check: 'console errors before the bad edit', expected: [], actual: [...errors] });

    const before = await evaluate(page, SUMMARY);
    appendFileSync(join(folder, 'example.eqn'), NEW_REACTION);
    await waitFor(page, `${SUMMARY} !== ${JSON.stringify(before)}`);
    await waitForSettled(page);
    await check('7-reloaded', {
      [SUMMARY]: 'example | 19 species · 30 reactions · 51 edges | Not drawn: 3 reactions with only hidden species',
      [KINDS]: 'J (7)* R (26)* H (1) E (6) D (4) TI (3) TO (3)',
    });

    appendFileSync(join(folder, 'example.eqn'), BAD_REACTION);
    await waitFor(page, `!${hidden('error')}`);
    await check('8-error', {
      [text('error')]: `Could not draw the mechanism:\n.eqn: line ${EXAMPLE_EQN_LINES + 2}: species 'XYZ' in <R998> is not declared in the .spc file (declare it there; a placeholder such as a sink goes under #DEFFIX)`,
    });
    page.close();
  } finally {
    const exited = new Promise((resolve) => (chrome.exitCode === null ? chrome.once('exit', resolve) : resolve()));
    chrome.kill();
    await exited;
    server.kill();
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    rmSync(folder, { recursive: true, force: true });
  }
  report(results);
}

async function act(page, expression, waitMs = 300) {
  await evaluate(page, expression);
  await sleep(waitMs);
}

function report(results) {
  let failed = 0;
  for (const { check, expected, actual } of results) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${check}${ok ? '' : `\n     expected ${JSON.stringify(expected)}\n     actual   ${JSON.stringify(actual)}`}`);
  }
  console.log(`${results.length - failed} of ${results.length} browser checks passed`);
  if (failed) process.exitCode = 1;
}

/** Opens the page and collects its uncaught exceptions and console errors. */
async function open(page, url) {
  const errors = [];
  page.onEvent((event) => {
    if (event.method === 'Runtime.exceptionThrown') errors.push(event.params.exceptionDetails.exception?.description ?? event.params.exceptionDetails.text);
    if (event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error') errors.push(JSON.stringify(event.params.args.map((a) => a.value ?? a.description)));
    if (event.method === 'Log.entryAdded' && event.params.entry.level === 'error') errors.push(`${event.params.entry.text} ${event.params.entry.url ?? ''}`);
  });
  await page.send('Runtime.enable');
  await page.send('Log.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { ...WINDOW, deviceScaleFactor: 1, mobile: false });
  await page.send('Page.navigate', { url });
  return errors;
}

/** Waits until the status line says the layout settled, then for the camera to finish fitting. */
async function waitForSettled(page) {
  const started = Date.now();
  await sleep(300);
  while ((await evaluate(page, "document.getElementById('status')?.textContent ?? ''")) !== 'Layout: settled') {
    if (await evaluate(page, "!document.getElementById('error').hidden")) throw new Error(await evaluate(page, text('error')));
    if (Date.now() - started > SETTLE_TIMEOUT_MS) throw new Error('the layout did not settle in time');
    await sleep(250);
  }
  await sleep(1200);
}

async function waitFor(page, condition) {
  const started = Date.now();
  while (!(await evaluate(page, `(() => { try { return ${condition}; } catch { return false; } })()`))) {
    if (Date.now() - started > RELOAD_TIMEOUT_MS) throw new Error(`timed out waiting for ${condition}`);
    await sleep(250);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function screenshot(page, path) {
  writeFileSync(path, Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
}

/** The URL that the dev server prints. */
function serverUrl(server) {
  return new Promise((resolve, reject) => {
    let output = '';
    server.stdout.on('data', (chunk) => {
      output += chunk;
      const match = output.replace(/\x1b\[[0-9;]*m/g, '').match(/Local:\s+(http:\/\/\S+)/);
      if (match) resolve(match[1]);
    });
    server.stderr.on('data', (chunk) => { output += chunk; });
    server.on('exit', (code) => reject(new Error(`the dev server exited (${code}):\n${output}`)));
  });
}

async function pageSocketUrl(chrome) {
  const port = await new Promise((resolve, reject) => {
    let output = '';
    chrome.stderr.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
      if (match) resolve(match[1]);
    });
    chrome.on('exit', (code) => reject(new Error(`Chrome exited (${code}) before DevTools started:\n${output}`)));
  });
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((target) => target.type === 'page');
  if (!page) throw new Error('Chrome has no page target');
  return page.webSocketDebuggerUrl;
}

function connect(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  const listeners = [];
  let nextId = 1;
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const waiting = pending.get(message.id);
    if (!waiting) return listeners.forEach((listener) => listener(message));
    pending.delete(message.id);
    if (message.error) waiting.reject(new Error(`${waiting.method}: ${message.error.message}`));
    else waiting.resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { method, resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  return new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve({ send, onEvent: (l) => listeners.push(l), close: () => socket.close() }));
    socket.addEventListener('error', () => reject(new Error(`cannot connect to ${url}`)));
  });
}

async function evaluate(page, expression) {
  const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, returnByValue: true });
  if (exceptionDetails) throw new Error(`in page: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
  return result.value;
}

await main();
