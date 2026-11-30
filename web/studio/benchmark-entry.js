import { benchmark, runBenchmark, buildBenchmarkScene, BENCHMARK_SIZES } from './benchmark.js';

// Loaded on demand by scripts/benchmark-renderer.cjs. Keeping the benchmark
// out of studio.js means production never pays for it.
Object.assign(window, {
  qreaseeBenchmark: { ...benchmark, run: runBenchmark, buildScene: buildBenchmarkScene, sizes: BENCHMARK_SIZES }
});
