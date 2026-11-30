// Renderer contract shared by the Canvas fallback and the WebGL2 backend.
//
// The contract is intentionally screen-space: `scene()` already applies
// section clipping, near-plane clipping, and projection, so every backend
// receives the same `QreaseeHit[]` array. That keeps Canvas and WebGL2 at
// feature parity and lets one benchmark exercise both.
//
// 5A.1 ships this contract, the Canvas fallback, the feature flag, and the
// benchmark. The WebGL2 backend registers itself through the same API in 5A.2
// without touching call sites.

export const RENDERER_CONTRACT_VERSION = 1;
export const RENDERER_STORAGE_KEY = 'qreasee-renderer';
/** @type {ReadonlyArray<RendererMode>} */
export const RENDERER_MODES = Object.freeze(['canvas', 'webgl2', 'three', 'auto']);

/** @typedef {'canvas'|'webgl2'|'three'|'auto'} RendererMode */

/**
 * @typedef {Object} RendererViewport
 * @property {number} width CSS pixels
 * @property {number} height CSS pixels
 * @property {number} [dpr] device pixel ratio
 * @property {boolean} [dark] dark theme active
 */

/**
 * @typedef {Object} RenderOptions
 * @property {Set<string>} [selected]
 * @property {string|null} [hoverKey]
 * @property {boolean} [showHidden]
 * @property {string|null} [inside]
 * @property {boolean} [guides] Draw section planes and model grids.
 * @property {boolean} [grid] Draw the ground grid.
 * @property {boolean} [dark]
 * @property {any} [offsetHover] Offset-tool edge highlight.
 */

/**
 * @typedef {Object} SceneRenderer
 * @property {string} id
 * @property {string} label
 * @property {() => boolean} available
 * @property {() => string} [reason]
 * @property {(hits: QreaseeHit[], viewport: RendererViewport, options: RenderOptions) => void} render
 * @property {(viewport: RendererViewport) => void} [resize]
 * @property {() => void} [dispose]
 */

/**
 * @typedef {Object} RendererStats
 * @property {number} contract
 * @property {string} renderer
 * @property {string} label
 * @property {number} frames
 * @property {number} faces
 * @property {number} lastMs
 * @property {number} averageMs
 * @property {number} maxMs
 * @property {number} fps
 * @property {{from:string,to:string,reason:string}|null} fallback
 */

/** @type {Map<string, SceneRenderer>} */
const registry = new Map();
/** @type {Set<string>} */
const disabled = new Set();
/** @type {RendererMode|null} */
let cachedPreference = null;
/** @type {SceneRenderer|null} */
let cachedRenderer = null;

const stats = {
  contract: RENDERER_CONTRACT_VERSION,
  renderer: 'canvas',
  label: 'Canvas 2D',
  frames: 0,
  faces: 0,
  lastMs: 0,
  averageMs: 0,
  maxMs: 0,
  totalMs: 0,
  /** @type {{from:string,to:string,reason:string}|null} */
  fallback: null
};

/** @param {unknown} value @returns {value is RendererMode} */
export function isRendererMode(value) {
  return value === 'canvas' || value === 'webgl2' || value === 'three' || value === 'auto';
}

/** @param {string} value */
function readStoredPreference(value) {
  try {
    return localStorage.getItem(RENDERER_STORAGE_KEY) || value;
  } catch {
    return value;
  }
}

/**
 * Resolve the requested backend without touching the registry.
 * Precedence: URL `?renderer=` > localStorage > `canvas`.
 * @returns {RendererMode}
 */
export function rendererPreference() {
  if (cachedPreference) return cachedPreference;
  /** @type {string|null} */
  let requested = null;
  try {
    requested = new URLSearchParams(location.search).get('renderer');
  } catch { /* No location outside the browser. */ }
  if (!isRendererMode(requested)) {
    try {
      requested = localStorage.getItem(RENDERER_STORAGE_KEY);
    } catch { /* Storage can be disabled. */ }
  }
  cachedPreference = isRendererMode(requested) ? requested : 'canvas';
  return cachedPreference;
}

/**
 * Persist the requested backend. `auto` tries WebGL2 first, then Canvas.
 * @param {RendererMode|string} mode
 * @returns {RendererMode}
 */
export function setRendererPreference(mode) {
  if (!isRendererMode(mode)) throw new Error('Unknown renderer mode: ' + mode);
  cachedPreference = mode;
  cachedRenderer = null;
  stats.fallback = null;
  try {
    localStorage.setItem(RENDERER_STORAGE_KEY, mode);
  } catch { /* The in-memory preference still applies. */ }
  const redraw = /** @type {any} */ (globalThis).redraw;
  if (typeof redraw === 'function') redraw();
  return mode;
}

/**
 * Register a backend. The last registration for an id wins, which makes hot
 * reload and the 5A.2 WebGL2 backend trivial to attach.
 * @param {SceneRenderer} renderer
 */
export function registerRenderer(renderer) {
  if (!renderer || typeof renderer.id !== 'string' || !renderer.id)
    throw new Error('Renderer needs a non-empty id.');
  if (typeof renderer.render !== 'function')
    throw new Error('Renderer ' + renderer.id + ' needs render(hits, viewport, options).');
  registry.set(renderer.id, renderer);
  disabled.delete(renderer.id);
  cachedRenderer = null;
}

/** @param {string} id */
export function getRenderer(id) {
  return registry.get(id) || null;
}

/** @returns {string[]} */
export function availableRenderers() {
  return [...registry.values()].filter(item => isAvailable(item)).map(item => item.id);
}

/** @param {SceneRenderer} renderer */
function isAvailable(renderer) {
  if (disabled.has(renderer.id)) return false;
  try {
    return Boolean(renderer.available());
  } catch {
    return false;
  }
}

/**
 * Pick a backend, preferring the requested one and always falling back to
 * Canvas. A missing or unavailable WebGL2 backend never blanks the viewport.
 * @returns {SceneRenderer}
 */
export function resolveRenderer() {
  if (cachedRenderer && isAvailable(cachedRenderer)) return cachedRenderer;
  const preference = rendererPreference();
  /** @type {string[]} */
  const order = preference === 'auto' ? ['three', 'webgl2', 'canvas'] : [preference, 'canvas'];
  for (const id of order) {
    const renderer = registry.get(id);
    if (renderer && isAvailable(renderer)) {
      const fallback = preference === id ? null : {
        from: preference,
        to: id,
        reason: id === 'canvas'
          ? (registry.has(preference) ? 'unavailable' : 'not-registered')
          : 'fallback'
      };
      if (fallback && !stats.fallback) stats.fallback = fallback;
      cachedRenderer = renderer;
      return renderer;
    }
  }
  const canvas = registry.get('canvas');
  if (!canvas) throw new Error('No renderer registered.');
  cachedRenderer = canvas;
  return canvas;
}

/**
 * The single dispatch point used by the viewport. A backend that throws is
 * disabled and the frame is replayed on Canvas so a bad WebGL2 build cannot
 * leave the editor blank.
 * @param {QreaseeHit[]} hits
 * @param {RendererViewport} viewport
 * @param {RenderOptions} [options]
 * @returns {SceneRenderer}
 */
export function renderScene(hits, viewport, options) {
  const faces = Array.isArray(hits) ? hits : [];
  let renderer = resolveRenderer();
  const start = performance.now();
  try {
    renderer.render(faces, viewport, options || {});
  } catch (error) {
    if (renderer.id === 'canvas') throw error;
    disabled.add(renderer.id);
    cachedRenderer = null;
    stats.fallback = {
      from: renderer.id,
      to: 'canvas',
      reason: 'runtime-error: ' + (/** @type {Error} */ (error)?.message || error)
    };
    renderer = resolveRenderer();
    renderer.render(faces, viewport, options || {});
  }
  const elapsed = performance.now() - start;
  stats.frames += 1;
  stats.faces = faces.length;
  stats.lastMs = elapsed;
  stats.totalMs += elapsed;
  stats.maxMs = Math.max(stats.maxMs, elapsed);
  stats.averageMs = stats.frames ? stats.totalMs / stats.frames : 0;
  stats.renderer = renderer.id;
  stats.label = renderer.label || renderer.id;
  stats.fps = 1000 / Math.max(0.0001, stats.lastMs);
  return renderer;
}

/** @returns {RendererStats} */
export function rendererStats() {
  return {
    contract: RENDERER_CONTRACT_VERSION,
    renderer: stats.renderer,
    label: stats.label,
    frames: stats.frames,
    faces: stats.faces,
    lastMs: stats.lastMs,
    averageMs: stats.averageMs,
    maxMs: stats.maxMs,
    fps: stats.fps,
    fallback: stats.fallback
  };
}

export function resetRendererStats() {
  stats.frames = 0;
  stats.faces = 0;
  stats.totalMs = 0;
  stats.lastMs = 0;
  stats.averageMs = 0;
  stats.maxMs = 0;
  stats.fps = 0;
  stats.fallback = null;
  return rendererStats();
}

/**
 * Canvas backend adapter. The viewport passes its existing face painter, so
 * 5A.1 preserves the production picture exactly while the contract is proven.
 * @param {(hits: QreaseeHit[], viewport: RendererViewport, options: RenderOptions) => void} paint
 * @returns {SceneRenderer}
 */
export function createCanvasRenderer(paint) {
  return {
    id: 'canvas',
    label: 'Canvas 2D',
    available: () => typeof paint === 'function' && typeof document !== 'undefined',
    render: (hits, viewport, options) => paint(hits, viewport, options)
  };
}

/**
 * Probe WebGL2 without creating the long-lived context. 5A.2 uses this to
 * decide whether the backend can register.
 * @returns {{supported: boolean, vendor?: string, renderer?: string, version?: string,
 *   maxTextureSize?: number, timerQuery?: boolean, reason?: string}}
 */
export function probeWebGL2() {
  if (typeof document === 'undefined') return { supported: false, reason: 'no-document' };
  /** @type {HTMLCanvasElement|null} */
  let probe = null;
  try {
    probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2', { antialias: false, depth: true });
    if (!gl) return { supported: false, reason: 'webgl2-unavailable' };
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const info = {
      supported: true,
      vendor: String(gl.getParameter(gl.VENDOR)),
      renderer: String(debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
      version: String(gl.getParameter(gl.VERSION)),
      maxTextureSize: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
      timerQuery: Boolean(gl.getExtension('EXT_disjoint_timer_query_webgl2'))
    };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return info;
  } catch (error) {
    return { supported: false, reason: /** @type {Error} */ (error)?.message || String(error) };
  } finally {
    probe = null;
  }
}
