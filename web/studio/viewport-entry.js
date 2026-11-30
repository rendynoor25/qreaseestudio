import {
  bounds, fit, zoom, stagePoint, redraw, polygon, scene, side, overlap, shade, svg, draw,
  previewMesh, contains, pointer, pickFace, pointToPolygonEdge, infer, drawingPoint,
  drawingCandidate, shapePreview, scaleSources, applyScaleTypedFactor, commitScaleDrag,
  pullChange, addArc, lineObject, offsetOutline
} from './viewport.js';

// Replace the bootstrap boot stub with the real renderer, then request the
// first frame now that the module (and its canvas listeners) is ready.
Object.assign(window, {
  bounds, fit, zoom, stagePoint, redraw, polygon, scene, side, overlap, shade, svg, draw,
  previewMesh, contains, pointer, pickFace, pointToPolygonEdge, infer, drawingPoint,
  drawingCandidate, shapePreview, scaleSources, applyScaleTypedFactor, commitScaleDrag,
  pullChange, addArc, lineObject, offsetOutline
});
redraw();
