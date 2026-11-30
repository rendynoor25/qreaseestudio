'use strict';

// Guard the two hand-written document contracts against silent drift.
// The Rust struct is the storage authority; the TypeScript interface is the
// browser view of the same JSON. Field names must stay identical.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const rust = fs.readFileSync(path.join(root, 'src', 'model.rs'), 'utf8');
const types = fs.readFileSync(path.join(root, 'web', 'qreasee-generated.d.ts'), 'utf8');

function body(source, start) {
  const end = source.indexOf('\n}', start);
  if (end < 0) throw new Error('Unterminated block at ' + start);
  return source.slice(start, end);
}

function rustFields(name) {
  const start = rust.indexOf('pub struct ' + name + ' {');
  if (start < 0) throw new Error('Rust struct not found: ' + name);
  const block = body(rust, start);
  return [...block.matchAll(/^\s*pub\s+([A-Za-z_][A-Za-z0-9_]*)\s*:/gm)]
    .map(match => match[1]);
}

function typescriptFields(name) {
  const start = types.indexOf('interface ' + name + ' {');
  if (start < 0) throw new Error('TypeScript interface not found: ' + name);
  const block = body(types, start);
  return [...block.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)\??\s*:/gm)]
    .map(match => match[1]);
}

const pairs = [
  ['Document', 'QreaseeDocument'],
  ['Object', 'QreaseeObject']
];
let failed = false;

for (const [rustName, typesName] of pairs) {
  const rustSet = new Set(rustFields(rustName));
  const typeSet = new Set(typescriptFields(typesName));
  const missing = [...rustSet].filter(field => !typeSet.has(field));
  const extra = [...typeSet].filter(field => !rustSet.has(field));
  if (!missing.length && !extra.length) {
    console.log(rustName + ' ↔ ' + typesName + ': ' + rustSet.size + ' fields match');
    continue;
  }
  failed = true;
  console.error('Contract mismatch: ' + rustName + ' ↔ ' + typesName);
  if (missing.length) console.error('  missing in TypeScript: ' + missing.join(', '));
  if (extra.length) console.error('  missing in Rust: ' + extra.join(', '));
}

if (failed) process.exit(1);
