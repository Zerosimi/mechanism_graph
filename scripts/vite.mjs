// Runs Vite for one mechanism: `node scripts/vite.mjs dev|build <stem>`, called by
// `npm run dev <stem>` and `npm run build <stem>`. See scripts/mechanismFiles.mjs for the stem.
import { build, createServer } from 'vite';
import { findMechanism, mechanismPlugin } from './mechanismFiles.mjs';

const [command, stem, ...extra] = process.argv.slice(2);
let files;
try {
  if (command !== 'dev' && command !== 'build') throw new Error(`unknown command '${command}': expected dev or build`);
  if (extra.length > 0) throw new Error(`unexpected arguments after the stem: ${extra.join(' ')}`);
  files = findMechanism(stem);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

console.log(`mechanism ${files.name}: ${[files.spc, files.eqn, files.desc ?? '(no .desc.csv)'].join(', ')}`);
// Relative asset paths, so that dist/ also works from a subfolder of a site, as on GitHub Pages.
const config = { configFile: false, base: './', plugins: [mechanismPlugin(files)] };
if (command === 'dev') {
  const server = await createServer(config);
  await server.listen();
  server.printUrls();
  server.bindCLIShortcuts({ print: true });
} else {
  await build(config);
}
