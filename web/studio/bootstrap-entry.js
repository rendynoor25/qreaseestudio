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

// Keep the last browser errors available to support and the status bar. A UI
// renderer throwing must not hide a model change; the viewport redraws
// independently, and this list makes the failure visible in the console.
const errors = [];
window.qreaseeErrors = errors;
window.addEventListener('error', event => {
  errors.push(String(event.message || 'unknown error'));
  if (errors.length > 20) errors.shift();
  console.error('[qreasee]', event.error || event.message);
});
window.addEventListener('unhandledrejection', event => {
  const reason = event.reason?.message || event.reason || 'unhandled rejection';
  errors.push('promise: ' + String(reason));
  if (errors.length > 20) errors.shift();
  console.error('[qreasee]', event.reason);
});
