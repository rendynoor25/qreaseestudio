import {
  renderTree, selectModelGrid, updateGrid, renameGrid, removeGrid, select, selectBox,
  selectConnected, toggleHideTarget, toggleHideSelection, removeObject, moveSources,
  movePreview, moveBaseZ, moveSupportZ, eraseLinesAt, eraseLinesAlong, eraseLineTargets,
  moveDestination, updateRotatePreview, commitRotate, applyRotateValue, offsetHostAt,
  offsetNormal, updateOffsetPreview, commitOffset, applyOffsetValue, addObject, addLineObject,
  surfaceNormal, surfaceCenter, dotPoint, offsetPoint, shiftSurface, placePlanarFace,
  insertRectangle, pullPreview, commitPull, pushThroughOpening, enterContainer, exitContainer,
  createContainer, download, basis, cameraAxes
} from './modeling.js';

// Keep the legacy bootstrap/viewport/layout scope working while modeling is a
// real module. All functions still operate on the shared state module.
Object.assign(window, {
  renderTree, selectModelGrid, updateGrid, renameGrid, removeGrid, select, selectBox,
  selectConnected, toggleHideTarget, toggleHideSelection, removeObject, moveSources,
  movePreview, moveBaseZ, moveSupportZ, eraseLinesAt, eraseLinesAlong, eraseLineTargets,
  moveDestination, updateRotatePreview, commitRotate, applyRotateValue, offsetHostAt,
  offsetNormal, updateOffsetPreview, commitOffset, applyOffsetValue, addObject, addLineObject,
  surfaceNormal, surfaceCenter, dotPoint, offsetPoint, shiftSurface, placePlanarFace,
  insertRectangle, pullPreview, commitPull, pushThroughOpening, enterContainer, exitContainer,
  createContainer, download, basis, cameraAxes
});
