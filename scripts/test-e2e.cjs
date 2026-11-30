// Browser end-to-end test for the editor shell, numeric input, and renderer
// switch. It boots the real Rust server against a temporary data directory, so
// it exercises the same embedded bundle a local user runs.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const root = path.resolve(__dirname, '..');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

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

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch { /* Server is still starting. */ }
    await sleep(150);
  }
  throw new Error('Server did not start at ' + url);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

(async () => {
  const binary = path.join(root, 'target', 'debug', process.platform === 'win32'
    ? 'qreasee-studio.exe' : 'qreasee-studio');
  if (!fs.existsSync(binary)) throw new Error('Missing ' + binary + '. Run cargo build --locked first.');
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'qreasee-e2e-'));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(binary, [], {
    cwd: root,
    env: { ...process.env, QREASEE_ADDR: `127.0.0.1:${port}`, QREASEE_DATA: data },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverLog = '';
  server.stdout.on('data', chunk => { serverLog += chunk.toString(); });
  server.stderr.on('data', chunk => { serverLog += chunk.toString(); });
  let browser = null;
  try {
    await waitForServer(base);
    const created = await fetch(base + '/api/rooms', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blank: true })
    });
    const room = (await created.json()).room;
    browser = await puppeteer.launch({
      executablePath: chromePath(),
      headless: true,
      args: ['--no-sandbox', '--ignore-gpu-blocklist', '--enable-webgl']
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/#${room}`, { waitUntil: 'networkidle2', timeout: 60000 });
    await page.waitForFunction(() => typeof state === 'object' && state.doc &&
      !document.body.classList.contains('landing'), { timeout: 30000 });

    const chrome = await page.evaluate(() => ({
      identityTag: document.querySelector('.identity')?.tagName,
      identityHref: document.querySelector('.identity')?.getAttribute('href'),
      wordmark: document.querySelector('.home-brand')?.textContent?.trim(),
      renderers: window.qreaseeRenderer.available()
    }));
    assert(chrome.identityTag === 'A', 'Studio logo must be a link back to the dashboard.');
    assert(chrome.identityHref === './', 'Studio logo link must point at the dashboard.');
    assert((chrome.wordmark || '').includes('Qreasee'), 'Landing brand must include the Qreasee wordmark.');
    assert(chrome.renderers.includes('canvas'), 'Canvas renderer must be registered.');
    assert(chrome.renderers.includes('three'), 'Three.js renderer must be registered.');
    const defaultRenderer = await page.evaluate(() => window.qreaseeRenderer.stats().renderer);
    assert(defaultRenderer === 'canvas', 'Canvas must remain the default renderer, got ' + defaultRenderer);

    // Draw a rectangle with typed dimensions and Enter.
    const geometry = await page.evaluate(() => {
      fit(); setTool('rectangle');
      const rect = canvas.getBoundingClientRect();
      return { left: rect.left, top: rect.top, a: stagePoint([0, 0, 0]), b: stagePoint([1.2, 0.8, 0]) };
    });
    const ax = geometry.left + geometry.a[0], ay = geometry.top + geometry.a[1];
    const bx = geometry.left + geometry.b[0], by = geometry.top + geometry.b[1];
    await page.mouse.move(ax, ay);
    await page.mouse.click(ax, ay);
    await page.mouse.move(bx, by, { steps: 5 });
    await page.keyboard.type('3x2', { delay: 10 });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => objects().some(object => object.name === 'Bidang dari garis'), { timeout: 15000 });
    const drawn = await page.evaluate(() => {
      const face = objects().find(object => object.name === 'Bidang dari garis');
      const mesh = previewMesh(face);
      const xs = mesh.vertices.map(point => point[0]);
      const ys = mesh.vertices.map(point => point[1]);
      return {
        width: +(Math.max(...xs) - Math.min(...xs)).toFixed(2),
        depth: +(Math.max(...ys) - Math.min(...ys)).toFixed(2),
        lines: objects().filter(object => object.shape === 'line').length,
        face: Boolean(face)
      };
    });
    assert(drawn.width === 3 && drawn.depth === 2, 'Numeric rectangle must be 3 x 2, got ' + JSON.stringify(drawn));
    assert(drawn.lines === 4 && drawn.face, 'Rectangle must create four edges and one inferred face, got ' + JSON.stringify(drawn));

    // The canvas Enter shortcut commits a typed size even when the input lost focus.
    await page.evaluate(() => {
      fit(); setTool('circle');
    });
    const circle = await page.evaluate(() => {
      const rect = canvas.getBoundingClientRect();
      return { left: rect.left, top: rect.top, center: [rect.width * 0.12, rect.height * 0.18] };
    });
    await page.mouse.move(circle.left + circle.center[0], circle.top + circle.center[1]);
    await page.mouse.click(circle.left + circle.center[0], circle.top + circle.center[1]);
    await page.mouse.move(circle.left + circle.center[0] + 60, circle.top + circle.center[1] + 30, { steps: 4 });
    await page.evaluate(() => {
      const input = document.querySelector('#line-length');
      input.value = '1.5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.blur();
      canvas.focus();
    });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => objects().some(object => object.name === 'Bidang lingkaran'), { timeout: 15000 });
    const circleWidth = await page.evaluate(() => {
      const circle = objects().filter(object => object.name === 'Bidang lingkaran').at(-1);
      return +circle.width.toFixed(2);
    });
    assert(Math.abs(circleWidth - 3) < 0.05, 'Typed radius 1.5 must produce a 3 m circle, got ' + circleWidth);

    // Renderer switch and fallback.
    const gl = await page.evaluate(async () => {
      window.qreaseeRenderer.setPreference('three');
      await new Promise(resolve => setTimeout(resolve, 900));
      const canvasGl = document.querySelector('#viewport-gl');
      return {
        renderer: window.qreaseeRenderer.stats().renderer,
        width: canvasGl.width, height: canvasGl.height
      };
    });
    assert(gl.renderer === 'three', 'Three.js preference did not activate, got ' + gl.renderer);
    assert(gl.width > 0 && gl.height > 0, 'WebGL2 canvas has no backing size.');
    await page.evaluate(async () => {
      window.qreaseeRenderer.setPreference('canvas');
      await new Promise(resolve => setTimeout(resolve, 500));
    });
    const back = await page.evaluate(() => window.qreaseeRenderer.stats().renderer);
    assert(back === 'canvas', 'Canvas fallback did not restore, got ' + back);

    // Undo and redo still work with the renderer contract in place.
    const beforeUndo = await page.evaluate(() => objects().length);
    await page.keyboard.down('Control');
    await page.keyboard.press('z');
    await page.keyboard.up('Control');
    await sleep(600);
    const undone = await page.evaluate(() => objects().length);
    assert(undone < beforeUndo, 'Undo should remove the circle edit, got ' + undone);
    await page.keyboard.down('Control');
    await page.keyboard.press('y');
    await page.keyboard.up('Control');
    await sleep(600);
    const redone = await page.evaluate(() => objects().length);
    assert(redone === beforeUndo, 'Redo should restore the circle edit, got ' + redone);

    assert(errors.length === 0, 'Page errors: ' + errors.join(' | '));
    const metrics = await page.evaluate(async () => (await fetch('/metrics')).json());
    assert(metrics.rooms >= 1, 'Metrics must report the active room.');
    console.log(JSON.stringify({ ok: true, chrome, drawn, circleWidth, gl, back, undone, redone, metrics }, null, 2));
  } catch (error) {
    console.error(error?.stack || error);
    if (serverLog) console.error(serverLog);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill();
    await sleep(300);
    fs.rmSync(data, { recursive: true, force: true });
  }
})();
