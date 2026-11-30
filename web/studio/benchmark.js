// Synthetic scene benchmark for the renderer contract.
//
// The benchmark builds screen-space `QreaseeHit[]` arrays that the Canvas
// backend and the future WebGL2 backend both consume. It measures submission
// time per frame (the cost the editor controls), not vsync, so results compare
// GPUs and backends without a 60 Hz ceiling.

/** @typedef {{width: number, height: number, dpr?: number, dark?: boolean}} BenchmarkViewport */

export const BENCHMARK_SIZES = Object.freeze([2000, 10000, 20000]);

const PALETTE = ['#c9d2da', '#d8c7b2', '#b9c9bf', '#cfc4d6'];

/**
 * Build a facade of `count` quads covering the viewport. Colors, tone, and
 * depth vary so the painter pass cannot take a single fast path.
 * @param {number} count
 * @param {BenchmarkViewport} [viewport]
 * @returns {QreaseeHit[]}
 */
export function buildBenchmarkScene(count, viewport = { width: 1280, height: 720 }) {
  const width = Math.max(1, viewport.width);
  const height = Math.max(1, viewport.height);
  const total = Math.max(1, Math.round(count));
  const columns = Math.max(1, Math.round(Math.sqrt(total * width / height)));
  const rows = Math.max(1, Math.ceil(total / columns));
  const cellWidth = width / columns;
  const cellHeight = height / rows;
  const pad = Math.min(cellWidth, cellHeight) * 0.12;
  /** @type {QreaseeHit[]} */
  const hits = [];
  for (let index = 0; index < total; index += 1) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const left = column * cellWidth + pad;
    const top = row * cellHeight + pad;
    const right = column * cellWidth + cellWidth - pad;
    const bottom = row * cellHeight + cellHeight - pad;
    const depth = (index % 101) / 101;
    const points = [
      [left, top, depth],
      [right, top, depth],
      [right, bottom, depth],
      [left, bottom, depth]
    ];
    const id = 'bench-' + (index % 512);
    hits.push({
      object: {
        id,
        name: 'Bench ' + id,
        color: PALETTE[index % PALETTE.length],
        material: null,
        shape: 'rectangle',
        surface_role: 'side',
        height: 3,
        hidden: false,
        z: 0,
        x: 0,
        y: 0,
        rotation: 0,
        width: 1,
        depth: 1
      },
      points,
      world: points.map(point => /** @type {QreaseePoint} */ ([point[0], point[1], point[2]])),
      edges: null,
      top: false,
      tone: 0.72 + 0.22 * ((index % 7) / 7),
      cut: false,
      depth,
      smooth: false,
      quiet: false,
      section: false,
      hidden: false,
      key: 'bench:' + index
    });
  }
  return hits;
}

/**
 * @param {number[]} samples
 * @param {number} total
 */
function summarize(samples, total) {
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, value) => acc + value, 0);
  const avg = sum / Math.max(1, sorted.length);
  const at = ratio => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * ratio)))];
  return {
    faces: total,
    frames: sorted.length,
    minMs: Number(sorted[0].toFixed(3)),
    medianMs: Number(at(0.5).toFixed(3)),
    p95Ms: Number(at(0.95).toFixed(3)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(3)),
    averageMs: Number(avg.toFixed(3)),
    theoreticalFps: Number((1000 / Math.max(0.0001, avg)).toFixed(1))
  };
}

/** @returns {number|null} */
function heapBytes() {
  const memory = (/** @type {any} */ (performance)).memory;
  return memory && Number.isFinite(memory.usedJSHeapSize) ? memory.usedJSHeapSize : null;
}
/**
 * Run the active renderer over each scene size.
 * @param {Object} [options]
 * @param {number[]} [options.sizes]
 * @param {number} [options.frames]
 * @param {number} [options.warmup]
 * @param {number} [options.width]
 * @param {number} [options.height]
 * @param {number} [options.dpr]
 * @param {boolean} [options.grid]
 * @param {boolean} [options.guides]
 * @returns {Promise<any>}
 */
export async function runBenchmark(options = {}) {
  const api = window.qreaseeRenderer;
  if (!api) throw new Error('qreaseeRenderer is not ready.');
  const sizes = Array.isArray(options.sizes) && options.sizes.length ? options.sizes : [...BENCHMARK_SIZES];
  const frames = Math.max(1, options.frames || 30);
  const warmup = Math.max(0, options.warmup ?? 5);
  const width = Math.max(1, options.width || 1280);
  const height = Math.max(1, options.height || 720);
  const dpr = options.dpr || 1;
  /** @type {BenchmarkViewport} */
  const viewport = { width, height, dpr, dark: true };
  const renderOptions = {
    grid: options.grid ?? false,
    guides: options.guides ?? false,
    dark: true,
    selected: new Set(),
    hoverKey: null,
    showHidden: false,
    inside: null
  };
  const probe = api.probeWebGL2();
  const heapBefore = heapBytes();
  api.resetStats();
  /** @type {any[]} */
  const results = [];
  for (const size of sizes) {
    const buildStart = performance.now();
    const hits = buildBenchmarkScene(size, viewport);
    const buildMs = performance.now() - buildStart;
    for (let index = 0; index < warmup; index += 1) api.renderScene(hits, viewport, renderOptions);
    const samples = [];
    for (let index = 0; index < frames; index += 1) {
      const frameStart = performance.now();
      api.renderScene(hits, viewport, renderOptions);
      samples.push(performance.now() - frameStart);
    }
    results.push({
      ...summarize(samples, hits.length),
      buildMs: Number(buildMs.toFixed(3)),
      heapBytes: heapBytes()
    });
    // Let the browser breathe between scene sizes.
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  const stats = api.stats();
  const report = {
    contract: api.contract,
    renderer: stats.renderer,
    label: stats.label,
    preference: api.preference,
    available: api.available(),
    viewport,
    frames,
    warmup,
    webgl2: probe,
    heapBefore,
    heapAfter: heapBytes(),
    fallback: stats.fallback,
    results
  };
  if (typeof (/** @type {any} */ (window)).redraw === 'function') (/** @type {any} */ (window)).redraw();
  return report;
}

/**
 * Convenience for the headless runner and the browser console.
 * Exposed as `window.qreaseeBenchmark`.
 */
export const benchmark = { run: runBenchmark, buildScene: buildBenchmarkScene, sizes: BENCHMARK_SIZES };
