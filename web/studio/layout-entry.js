import {
  sheetLayout, grids, modelGridAt, drawModelGrids, saveSheetLayout, exitLayoutView,
  drawSheet, drawLayoutCursors
} from './layout.js';

// Importing layout.js installs its listeners and collaboration poll. Routing
// runs after the layout globals are on window so openRoom() can call
// exitLayoutView(), grids(), and the sheet helpers during the first paint.
Object.assign(window, {
  sheetLayout, grids, modelGridAt, drawModelGrids, saveSheetLayout, exitLayoutView,
  drawSheet, drawLayoutCursors
});
window.initI18n?.();
if (roomFromHash()) openRoom();
else {
  renderHomeAccount();
  if (window.qreaseeAuth) window.qreaseeAuth.ready.then(() => renderProjectHome())
    .catch(() => renderProjectHome());
  else renderProjectHome();
}
