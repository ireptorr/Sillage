// Builds dist/sillage.zip, one package that installs in Chrome, Edge, Brave, Opera and Firefox,
// plus store-ready variants in dist/store/ (Chrome Web Store and addons.mozilla.org).
// Usage : node scripts/build.mjs   (nécessite la commande `zip`)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const files = ['background.js', 'src', 'popup', 'options', 'icons', 'ui', 'fonts', '_locales'];
const base = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));

const targets = {
  universal: (m) => m,
  chrome: (m) => { delete m.background.scripts; delete m.browser_specific_settings; return m; },
  firefox: (m) => { delete m.background.service_worker; delete m.key; return m; },
};

rmSync(dist, { recursive: true, force: true });
for (const [name, transform] of Object.entries(targets)) {
  const dir = join(dist, name);
  mkdirSync(dir, { recursive: true });
  for (const f of files) cpSync(join(root, f), join(dir, f), { recursive: true });
  const manifest = transform(structuredClone(base));
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const zip = name === 'universal' ? 'sillage.zip' : `store/sillage-${name}.zip`;
  mkdirSync(join(dist, 'store'), { recursive: true });
  execFileSync('zip', ['-qr', join(dist, zip), '.'], { cwd: dir });
  console.log(`dist/${zip}`);
}
