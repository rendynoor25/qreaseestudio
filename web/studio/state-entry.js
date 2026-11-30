import { state, camera, identity, editorContext, layoutRuntime } from './state.js';

// Legacy files keep using the same mutable objects through the global scope.
Object.assign(window, { state, camera, identity, editorContext, layoutRuntime });

// Bootstrap runs before the viewport bundle and calls redraw() during its
// initial setTool('select'). The viewport entry replaces this with the real
// renderer and requests the first frame once it is loaded.
if (typeof (/** @type {any} */ (window)).redraw !== 'function')
  (/** @type {any} */ (window)).redraw = () => {};
