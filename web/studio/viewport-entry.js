import {
  bounds, fit, zoom, stagePoint, redraw, polygon, scene, side, overlap, shade, svg, draw,
  previewMesh, contains, pointer, pickFace, pointToPolygonEdge, infer, drawingPoint,
  drawingCandidate, shapePreview, scaleSources, applyScaleTypedFactor, commitScaleDrag,
  pullChange, addArc, lineObject, offsetOutline, gridSegments, forceDraw, revealObjects
} from './viewport.js';
import {
  RENDERER_CONTRACT_VERSION, RENDERER_MODES, RENDERER_STORAGE_KEY,
  availableRenderers, getRenderer, isRendererMode, probeWebGL2,
  registerRenderer, rendererPreference, rendererStats,
  resetRendererStats, renderScene, resolveRenderer, setRendererPreference
} from './renderer.js';

// Replace the bootstrap boot stub with the real renderer, then request the
// first frame now that the module (and its canvas listeners) is ready.
Object.assign(window, {
  bounds, fit, zoom, stagePoint, redraw, polygon, scene, side, overlap, shade, svg, draw,
  previewMesh, contains, pointer, pickFace, pointToPolygonEdge, infer, drawingPoint,
  drawingCandidate, shapePreview, scaleSources, applyScaleTypedFactor, commitScaleDrag,
  pullChange, addArc, lineObject, offsetOutline, gridSegments,
  forceDraw, revealObjects,
  // Public renderer contract. 5A.2 registers `webgl2` here; Canvas remains the
  // default until the WebGL2 pass matches texture, selection, and section.
  qreaseeRenderer: {
    contract: RENDERER_CONTRACT_VERSION,
    modes: RENDERER_MODES,
    storageKey: RENDERER_STORAGE_KEY,
    get preference() { return rendererPreference(); },
    setPreference: setRendererPreference,
    isMode: isRendererMode,
    available: availableRenderers,
    active: resolveRenderer,
    get: getRenderer,
    register: registerRenderer,
    renderScene,
    stats: rendererStats,
    resetStats: resetRendererStats,
    probeWebGL2
  }
});
redraw();
