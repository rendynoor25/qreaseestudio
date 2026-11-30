'use strict';

// Exercise the pure cloud delta mapper without Supabase or a browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'demo', 'cloud.js'), 'utf8');
const start = source.indexOf('function cloudChanges(payload)');
const tail = start >= 0 ? source.slice(start) : '';
const close = tail.match(/\r?\n}\r?\n/);
if (start < 0 || !close) throw new Error('cloudChanges() not found in demo/cloud.js');
const body = tail.slice(0, close.index + close[0].length);

const demoMeshes = document => ({
  meshes: document.objects.map(object => ({ vertices: [[object.x || 0, 0, 0]], faces: [], cut: false })),
  plans: document.objects.map(object => ({ vertices: [[object.x || 0, 0, 0]], faces: [], cut: false }))
});
const cloudChanges = new Function('demoMeshes', body + '; return cloudChanges;')(demoMeshes);

const full = cloudChanges({
  document: { objects: [{ id: 'a', x: 2 }], sheet: { cut_height: 1.2 } }
});
assert.equal(full.delta, undefined);
assert.equal(full.document.objects[0].id, 'a');
assert.equal(full.meshes.length, 1);
assert.equal(full.plans.length, 1);

const delta = cloudChanges({
  delta: true,
  revision: 4,
  meta: { sheet: { cut_height: 1.2 }, comments: [], sections: [], share: { role: 'edit' } },
  objects: { put: [{ id: 'a', x: 3 }], remove: ['b'] }
});
assert.equal(delta.delta, true);
assert.equal(delta.revision, 4);
assert.equal(delta.objects.put[0].id, 'a');
assert.deepEqual(delta.objects.remove, ['b']);
assert.deepEqual(delta.meshes.put.map(item => item.id), ['a']);
assert.deepEqual(delta.plans.put.map(item => item.id), ['a']);
assert.deepEqual(delta.meshes.remove, ['b']);
assert.deepEqual(delta.plans.remove, ['b']);

const metadataOnly = cloudChanges({
  delta: true, revision: 5, meta: { sheet: { cut_height: 2 } },
  objects: { put: [], remove: [] }
});
assert.equal(metadataOnly.delta, true);
assert.deepEqual(metadataOnly.meshes.put, []);
assert.deepEqual(metadataOnly.plans.put, []);
assert.equal(cloudChanges(null), null);
assert.equal(cloudChanges({}), null);

console.log('Cloud delta mapping passed');

const vm = require('node:vm');
const cloudSource = fs.readFileSync(path.join(__dirname, '..', 'demo', 'cloud.js'), 'utf8');
const response = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body
});

function loadCloud(fetchImpl) {
  const context = {
    window: { qreaseeCloudConfig: { url: 'https://example.test', key: 'key' } },
    document: { querySelector: () => ({}) },
    fetch: fetchImpl,
    AbortSignal,
    console
  };
  context.window.qreaseeAuth = null;
  context.demoMeshes = document => ({
    meshes: document.objects.map(object => ({ vertices: [[object.x || 0, 0, 0]], faces: [], cut: false })),
    plans: document.objects.map(object => ({ vertices: [[object.x || 0, 0, 0]], faces: [], cut: false }))
  });
  vm.createContext(context);
  vm.runInContext(cloudSource, context);
  return context;
}

(async () => {
  const calls = [];
  const fallbackCloud = loadCloud(async url => {
    calls.push(url);
    if (url.endsWith('/qreasee_exchange_delta')) {
      return response(404, { message: 'Could not find the function public.qreasee_exchange_delta in the schema cache' });
    }
    return response(200, { document: { revision: 1, objects: [{ id: 'a', x: 1 }], sheet: { cut_height: 1.2 } } });
  });
  const request = {
    client: '00000000-0000-0000-0000-000000000001', name: 'Uji',
    revision: 0, edit: null, cursor: null
  };
  const full = await fallbackCloud.window.qreaseeDemoPost(
    '/api/rooms/00000000-0000-0000-0000-000000000002', request);
  assert.equal(full.code, 200);
  assert.equal(full.data.changes.document.revision, 1);
  assert.deepEqual(calls.map(url => url.split('/').at(-1)),
    ['qreasee_exchange_delta', 'qreasee_exchange']);
  await fallbackCloud.window.qreaseeDemoPost(
    '/api/rooms/00000000-0000-0000-0000-000000000002', request);
  assert.equal(calls.length, 3, 'fallback is remembered after the missing function');

  const deltaCloud = loadCloud(async url => {
    assert.ok(url.endsWith('/qreasee_exchange_delta'));
    return response(200, {
      delta: true, revision: 2, meta: { sheet: { cut_height: 1.2 } },
      objects: { put: [{ id: 'a', x: 2 }], remove: [] }
    });
  });
  const delta = await deltaCloud.window.qreaseeDemoPost(
    '/api/rooms/00000000-0000-0000-0000-000000000003', request);
  assert.equal(delta.code, 200);
  assert.equal(delta.data.changes.delta, true);
  assert.deepEqual(delta.data.changes.meshes.put.map(item => item.id), ['a']);

  const errorCloud = loadCloud(async () => response(500, { message: 'boom' }));
  const failed = await errorCloud.window.qreaseeDemoPost(
    '/api/rooms/00000000-0000-0000-0000-000000000004', request);
  assert.equal(failed.code, 503);
  console.log('Cloud delta fallback and adapter passed');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

