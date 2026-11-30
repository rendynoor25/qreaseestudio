import { qreaseeBindings } from './bootstrap.js';

// Install live getters/setters. Mutable bootstrap lets (frame, sceneCache,
// section/comment state) stay single-owner: modules read and write the same
// binding through this bridge instead of copying values.
for (const [name, binding] of Object.entries(qreaseeBindings)) {
  Object.defineProperty(window, name, {
    configurable: true,
    enumerable: true,
    get: binding.get,
    set: binding.set
  });
}
