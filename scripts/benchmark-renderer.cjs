// Headless renderer benchmark.
//
// Serves web/ statically, opens the studio, injects the on-demand benchmark
// bundle, and measures the active renderer over the requested face counts.
// The unit test suite never runs this; it needs a real browser paint pipeline.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const root = path.resolve(__dirname, '..');
const web = path.join(root, 'web');
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const item = args.find(value => value === `--${name}` || value.startsWith(`--${name}=`));
  if (!item) return fallback;
  const index = item.indexOf('=');
  return index < 0 ? true : item.slice(index + 1);
};
const numberList = value => String(value).split(',').map(Number).filter(Number.isFinite);

const renderer = String(flag('renderer', 'canvas'));
const frames = Number(flag('frames', 30));
const warmup = Number(flag('warmup', 5));
const width = Number(flag('width', 1280));
const height = Number(flag('height', 720));
const dpr = Number(flag('dpr', 1));
const sizes = numberList(flag('sizes', '2000,10000,20000'));

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((request, response) => {
  const url = new URL(request.url || '/', 'http://127.0.0.1');
  const relative = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const file = path.resolve(web, relative);
  if (!file.startsWith(web + path.sep) && file !== path.join(web, 'index.html')) {
    response.writeHead(403); response.end('forbidden'); return;
  }
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404); response.end('not found'); return; }
    response.writeHead(200, {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    response.end(data);
  });
});

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  ].filter(Boolean);
  const found = candidates.find(candidate => fs.existsSync(candidate));
  if (!found) throw new Error('Chrome/Edge not found. Set CHROME_PATH to a browser executable.');
  return found;
}

function table(report) {
  const rows = report.results.map(row => ({
    faces: row.faces,
    frames: row.frames,
    'median ms': row.medianMs,
    'p95 ms': row.p95Ms,
    'avg ms': row.averageMs,
    'theoretical fps': row.theoreticalFps
  }));
  console.table(rows);
  console.log(`renderer=${report.renderer} (${report.label}) preference=${report.preference} contract=${report.contract}`);
  if (report.webgl2?.supported) console.log(`webgl2 probe: ${report.webgl2.renderer}`);
  else console.log(`webgl2 probe: unsupported (${report.webgl2?.reason})`);
  if (report.fallback) console.log(`fallback: ${report.fallback.from} -> ${report.fallback.to} (${report.fallback.reason})`);
}

(async () => {
  const bundle = path.join(web, 'benchmark.js');
  if (!fs.existsSync(bundle)) throw new Error('web/benchmark.js is missing. Run npm run build:benchmark.');
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  let browser = null;
  try {
    browser = await puppeteer.launch({
      executablePath: chromePath(),
      headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage']
    });
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: dpr });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle2', timeout: 60000 });
    await page.waitForFunction(() => Boolean(window.qreaseeRenderer), { timeout: 60000 });
    await page.addScriptTag({ url: '/benchmark.js' });
    await page.waitForFunction(() => Boolean(window.qreaseeBenchmark), { timeout: 30000 });
    await page.evaluate(mode => window.qreaseeRenderer.setPreference(mode), renderer);
    const report = await page.evaluate(async options => {
      return window.qreaseeBenchmark.run(options);
    }, { sizes, frames, warmup, width, height, dpr, grid: false, guides: false });
    report.errors = errors;
    const output = path.join(root, 'target', 'renderer-benchmark.json');
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, JSON.stringify(report, null, 2));
    table(report);
    console.log(`report: ${path.relative(root, output)}`);
    if (errors.length) {
      console.error('page errors:');
      for (const error of errors) console.error('  ' + error);
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
