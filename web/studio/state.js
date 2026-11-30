// Single owner of the editor's mutable context. The legacy files still read
// these identifiers from window, but they all point at the same objects.

/** @returns {string} */
export const identity = () => {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bits = crypto.getRandomValues(new Uint8Array(16));
  bits[6] = (bits[6] & 15) | 64;
  bits[8] = (bits[8] & 63) | 128;
  const hex = [...bits].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
};

const storedName = (localStorage.getItem('qreasee-name') || 'Tamu')
  .replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,32) || 'Tamu';

/** @type {QreaseeState} */
export const state = {
  room: '', client: identity(), name: storedName,
  doc: null, meshes: [], plans: [], selected: new Set(), inside: null, tool: 'select', layout: false, busy: false,
  snapping: true, inference: null,
  undo: [], redo: [], drag: null, arcPending:null, linePending:null, linePress:null, drawPending:null,
  movePending:null, rotatePending:null, offsetPending:null, offsetHover:null, measurePending:null,
  sectionPending:null, sectionHover:null, hits: [], hoverKey: null, epoch: 0, polling: false,
  syncFailures:0, peers:[], cursor:null, canManageShare:!window.qreaseeCloudPost,
  shareRole:'edit', showHidden:false
};

/** @type {QreaseeCamera} */
export const camera = {
  yaw: .62, pitch: .48, axes:null, scale: 40, base: 40, baseDistance:22,
  x: 0, y: 0, center:[0,0,0], distance:22, perspective:true
};

/** @type {import('./editor-context').EditorContext} */
export const editorContext = {
  state,
  camera,
  layout: {
    tool:'select',selected:null,drag:null,dimensionStart:null,activeViewId:null,
    gridPending:null,gridHover:null,selectedGridId:null,hoverGridId:null,zoom:1
  }
};

export const layoutRuntime = editorContext.layout;
