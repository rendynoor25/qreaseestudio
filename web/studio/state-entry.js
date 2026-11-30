import { state, camera, identity, editorContext, layoutRuntime } from './state.js';

// Legacy files keep using the same mutable objects through the global scope.
Object.assign(window, { state, camera, identity, editorContext, layoutRuntime });
