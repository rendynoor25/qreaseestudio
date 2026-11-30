const path = require('node:path');
const fs = require('node:fs');
const esbuild = require('esbuild');

const outfile = path.resolve(__dirname, '..', 'web', 'benchmark.js');
const output = esbuild.buildSync({
  entryPoints: [path.resolve(__dirname, '..', 'web', 'studio', 'benchmark-entry.js')],
  outfile,
  write: false,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022'
}).outputFiles[0].text;
if (process.argv.includes('--check')) {
  if (fs.readFileSync(outfile, 'utf8').replace(/\r\n/g, '\n') !== output.replace(/\r\n/g, '\n'))
    throw new Error('web/benchmark.js is stale. Run npm run build:benchmark and commit the generated file.');
} else fs.writeFileSync(outfile, output);
