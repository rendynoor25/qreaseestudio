const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'web', 'studio', name), 'utf8');
const bundle = (name, external = []) => esbuild.buildSync({
  entryPoints: [path.join(root, 'web', 'studio', name)],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  external,
  write: false
}).outputFiles[0].text;

// Every editor subsystem is an ES module except bootstrap. Bootstrap loads
// after the context/units/i18n modules and before the feature modules; each
// bundle assigns its public API to window until the final bridge cleanup.
const output = (bundle('state-entry.js') + bundle('units-entry.js') + bundle('i18n-entry.js') + read('bootstrap.js') +
  bundle('comments-entry.js') +
  bundle('modeling-entry.js', ['../skp-import.js', '../cad-export.js']) +
  bundle('viewport-entry.js') +
  bundle('layout-entry.js'))
  .replace(/import\((['"])\.\.\/(cad-export|skp-import)\.js\1\)/g, 'import($1./$2.js$1)');
const target = path.join(root, 'web', 'studio.js');
if (process.argv.includes('--check')) {
  if (fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') !== output.replace(/\r\n/g, '\n'))
    throw new Error('web/studio.js is stale. Run npm run build:studio and commit the generated file.');
} else fs.writeFileSync(target, output);
