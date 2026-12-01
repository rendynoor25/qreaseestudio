// Browser end-to-end test for the editor shell, numeric input, and renderer
// switch. It boots the real Rust server against a temporary data directory, so
// it exercises the same embedded bundle a local user runs.

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer-core');
const { create: createSkp } = require('openskp');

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
  const { DwgReader } = await import('@node-projects/acad-ts');
  const binary = path.join(root, 'target', 'debug', process.platform === 'win32'
    ? 'qreasee-studio.exe' : 'qreasee-studio');
  if (!fs.existsSync(binary)) throw new Error('Missing ' + binary + '. Run cargo build --locked first.');
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'qreasee-e2e-'));
  const skpPath = process.env.QREASEE_TEST_SKP_PATH || path.join(data, 'sample.skp');
  if (!process.env.QREASEE_TEST_SKP_PATH) {
    const builder = createSkp();
    builder.addFace([[0, 0, 0], [100, 0, 0], [100, 100, 0], [0, 100, 0]]);
    fs.writeFileSync(skpPath, builder.toBytes());
  }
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
    const downloadSession = await page.createCDPSession();
    await downloadSession.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: data });
    const errors = [];
    let editConflicts = 0;
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() === 409 && response.url().includes('/api/rooms/'))
        editConflicts += 1;
    });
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

    // A selected object must be removable from the Project Browser or canvas.
    const circleTarget = await page.evaluate(() => {
      setTool('select');
      const object = objects().find(item => item.name === 'Bidang lingkaran');
      const point = stagePoint([object.x, object.y, object.z]);
      const rect = canvas.getBoundingClientRect();
      return { id: object.id, x: rect.left + point[0], y: rect.top + point[1] };
    });
    await page.mouse.click(circleTarget.x, circleTarget.y);
    const selected = await page.evaluate(id => state.selected.has(id), circleTarget.id);
    assert(selected, 'Canvas click should select the circle before Delete.');
    await page.keyboard.press('Delete');
    await page.waitForFunction(id => !objects().some(object => object.id === id),
      { timeout: 15000 }, circleTarget.id);
    await page.waitForFunction(() => !state.busy, { timeout: 15000 });
    const afterDelete = await page.evaluate(() => objects().length);
    assert(afterDelete === beforeUndo - 1,
      'Delete should remove the selected circle, got ' + afterDelete);

    // A face inferred from four edges must also be removable without reappearing.
    const faceId = await page.evaluate(() => {
      const face = objects().find(object => object.name === 'Bidang dari garis');
      select(face.id);
      return face.id;
    });
    await page.keyboard.press('Delete');
    await page.waitForFunction(id => !objects().some(object => object.id === id),
      { timeout: 15000 }, faceId);
    await sleep(500);
    const faceDelete = await page.evaluate(id => ({
      exists: objects().some(object => object.id === id),
      faces: objects().filter(object => object.name === 'Bidang dari garis').length,
      selected: [...state.selected]
    }), faceId);
    assert(!faceDelete.exists && faceDelete.faces === 0,
      'Delete should not regenerate an inferred face, got ' + JSON.stringify(faceDelete));

    // Another editor may change the same object after this client selects it.
    // Delete should refresh that object and retry once with its latest version.
    const concurrent = await page.evaluate(() => {
      const object = objects().find(item => item.shape === 'line');
      select(object.id);
      return { before: object, revision: state.doc.revision };
    });
    await page.waitForFunction(() => !state.polling, { timeout: 15000 });
    await page.evaluate(() => { state.polling = true; });
    const collaborator = await fetch(`${base}/api/rooms/${room}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client: '00000000-0000-0000-0000-000000000099', name: 'Kolaborator',
        revision: concurrent.revision, cursor: null,
        edit: { type: 'object', before: concurrent.before,
          after: { ...concurrent.before, name: 'Garis kolaborator' } }
      })
    });
    assert(collaborator.ok, 'The concurrent edit must be saved.');
    await page.keyboard.press('Delete');
    await page.waitForFunction(id => !objects().some(object => object.id === id),
      { timeout: 15000 }, concurrent.before.id);
    await sleep(400);
    const conflictDelete = await page.evaluate(id => ({
      exists: objects().some(object => object.id === id),
      status: document.querySelector('#status')?.textContent,
      busy: state.busy
    }), concurrent.before.id);
    assert(!conflictDelete.exists && !conflictDelete.busy,
      'Delete should recover after a collaborator changes the selected line.');
    assert(editConflicts >= 1, 'The two-client test must actually trigger a 409 conflict.');
    await page.evaluate(() => { state.polling = false; });

    // Draw a connected line loop through the canvas and verify its face.
    const lineLoop = await page.evaluate(() => {
      fit(); setTool('line');
      const rect = canvas.getBoundingClientRect();
      const points = [[.72, .7], [.82, .7], [.82, .52], [.72, .7]]
        .map(([x, y]) => ({ x: rect.left + rect.width * x,
          y: rect.top + rect.height * y }));
      return { points, bounds: { left: rect.left, top: rect.top,
        right: rect.right, bottom: rect.bottom }, before: objects().length };
    });
    for (const point of lineLoop.points) {
      assert(point.x > lineLoop.bounds.left && point.x < lineLoop.bounds.right &&
        point.y > lineLoop.bounds.top && point.y < lineLoop.bounds.bottom,
      'Line loop point must be inside the canvas.');
    }
    await page.mouse.click(lineLoop.points[0].x, lineLoop.points[0].y);
    for (let index = 1; index < lineLoop.points.length; index += 1) {
      const point = lineLoop.points[index];
      await page.mouse.move(point.x, point.y, { steps: 3 });
      await page.mouse.click(point.x, point.y);
      await page.waitForFunction(count => objects().length > count,
        { timeout: 15000 }, lineLoop.before + index - 1);
    }
    const lineLoopResult = await page.evaluate(before => ({
      added: objects().length - before,
      faces: objects().filter(object => object.shape === 'polygon').length,
      pending: Boolean(state.linePending)
    }), lineLoop.before);
    assert(lineLoopResult.added === 4 && lineLoopResult.faces === 1 && !lineLoopResult.pending,
      'Three connected lines should close a plane, got ' + JSON.stringify(lineLoopResult));

    // A comment on a model face must save and appear to another client.
    const commentTarget = await page.evaluate(() => {
      const face = objects().find(object => object.shape === 'polygon');
      const point = stagePoint([face.x, face.y, face.z]);
      const rect = canvas.getBoundingClientRect();
      return { id: face.id, x: rect.left + point[0], y: rect.top + point[1] };
    });
    await page.mouse.click(commentTarget.x, commentTarget.y, { button: 'right' });
    await page.waitForSelector('#object-menu-comment:not([hidden])');
    await page.click('#object-menu-comment');
    await page.type('#comment-text', 'Periksa bidang ini.');
    await page.click('#comment-send');
    await page.waitForFunction(target => state.doc.comments.some(comment =>
      comment.target === target && comment.text === 'Periksa bidang ini.'),
    { timeout: 15000 }, commentTarget.id);
    const commentResult = await fetch(`${base}/api/rooms/${room}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client: '00000000-0000-0000-0000-000000000077',
        name: 'Pembaca', revision: null, edit: null, cursor: null })
    });
    const remoteComments = (await commentResult.json()).changes?.document?.comments || [];
    assert(remoteComments.some(comment => comment.target === commentTarget.id),
      'A second client must receive the saved comment.');

    // A collaborator can edit the project while the comment composer is open.
    await page.click('#comments-toggle');
    await page.waitForSelector('.comment-action');
    await page.evaluate(() => document.querySelector('.comment-action').click());
    await page.type('#comment-text', 'Komentar setelah revisi bersama.');
    await page.waitForFunction(() => !state.polling, { timeout: 15000 });
    await page.evaluate(() => { state.polling = true; });
    const concurrentComment = await page.evaluate(() => ({
      revision: state.doc.revision,
      object: objects().find(object => object.id !== state.doc.comments[0].target)
    }));
    const collaboratorComment = await fetch(`${base}/api/rooms/${room}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client: '00000000-0000-0000-0000-000000000099',
        name: 'Kolaborator', revision: concurrentComment.revision, cursor: null,
        edit: { type: 'object', before: concurrentComment.object,
          after: { ...concurrentComment.object, name: 'Objek diperbarui' } } })
    });
    assert(collaboratorComment.ok, 'The collaborator edit before comment submit must save.');
    await page.click('#comment-send');
    await page.waitForFunction(() => state.doc.comments.some(comment =>
      comment.text === 'Komentar setelah revisi bersama.'), { timeout: 15000 });
    await page.evaluate(() => { state.polling = false; });

    // Rectangle and circle outlines are lightweight cursors visible to peers.
    const previewPoints = await page.evaluate(() => {
      const rect = canvas.getBoundingClientRect();
      setTool('rectangle');
      return { a: { x: rect.left + rect.width * .3, y: rect.top + rect.height * .72 },
        b: { x: rect.left + rect.width * .38, y: rect.top + rect.height * .6 } };
    });
    await page.mouse.click(previewPoints.a.x, previewPoints.a.y);
    await page.mouse.move(previewPoints.b.x, previewPoints.b.y, { steps: 3 });
    const rectangleOutline = await page.evaluate(() => state.cursor?.outline?.length ?? 0);
    assert(rectangleOutline === 4, 'Rectangle cursor should have four preview corners.');
    await page.evaluate(() => setTool('circle'));
    await page.mouse.click(previewPoints.a.x, previewPoints.a.y);
    await page.mouse.move(previewPoints.b.x, previewPoints.b.y, { steps: 3 });
    const circleCursor = await page.evaluate(() => ({ ...state.cursor }));
    assert(circleCursor.outline?.length === 24, 'Circle cursor should have a compact preview ring.');
    assert(Buffer.byteLength(JSON.stringify(circleCursor)) < 1000,
      'Circle cursor must fit the cloud collaboration limit.');
    const peerCursor = await fetch(`${base}/api/rooms/${room}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client: '00000000-0000-0000-0000-000000000088',
        name: 'Penggambar', revision: null, edit: null, cursor: circleCursor })
    });
    assert(peerCursor.ok, 'The server should accept the circle preview cursor.');
    await page.waitForFunction(() => state.peers.some(peer =>
      peer.name === 'Penggambar' && peer.cursor?.outline?.length === 24),
    { timeout: 15000 });
    const livePreview = { rectangleOutline, circleOutline: circleCursor.outline.length };

    // Use the actual file picker, worker, save operation, and DWG download.
    await page.evaluate(() => setTool('select'));
    const skpInput = await page.$('#skp-file');
    await skpInput.uploadFile(skpPath);
    await page.waitForFunction(() => objects().some(object => object.shape === 'mesh') && !state.busy,
      { timeout: 180000 });
    const skpImport = await page.evaluate(() => ({
      objects: objects().filter(object => object.shape === 'mesh').length,
      triangles: objects().filter(object => object.shape === 'mesh')
        .reduce((sum, object) => sum + object.geometry.faces.length, 0),
      status: document.querySelector('#status')?.textContent
    }));
    assert(skpImport.objects > 0 && skpImport.triangles > 0,
      'SKP upload should create editable model geometry.');
    await page.evaluate(() => document.querySelector('#export-dwg').click());
    const deadline = Date.now() + 30000;
    let dwgPath;
    while (Date.now() < deadline) {
      dwgPath = fs.readdirSync(data).find(file => file.endsWith('.dwg'));
      if (dwgPath) break;
      await sleep(100);
    }
    assert(dwgPath, 'The DWG export button must download a file.');
    const dwgBytes = fs.readFileSync(path.join(data, dwgPath));
    const dwgBuffer = dwgBytes.buffer.slice(dwgBytes.byteOffset,
      dwgBytes.byteOffset + dwgBytes.byteLength);
    const exported = DwgReader.readFromStream(dwgBuffer);
    const dwgFaces = [...exported.modelSpace.entities]
      .filter(entity => entity.constructor.name === 'Face3D').length;
    assert(dwgFaces >= skpImport.triangles,
      'The DWG should contain the imported faces and existing model geometry.');
    const dwgExport = { bytes: dwgBytes.length, faces: dwgFaces };

    await page.click('#layout-tab');
    await page.waitForFunction(() => state.layout && document.querySelector('#sheet')?.children.length,
      { timeout: 15000 });
    await page.evaluate(() => document.querySelector('#export-layout-dwg').click());
    let layoutPath;
    const layoutDeadline = Date.now() + 30000;
    while (Date.now() < layoutDeadline) {
      layoutPath = fs.readdirSync(data).find(file => file.endsWith('-layout.dwg'));
      if (layoutPath) break;
      await sleep(100);
    }
    assert(layoutPath, 'The Layout DWG button must download a file.');
    const layoutBytes = fs.readFileSync(path.join(data, layoutPath));
    const layoutBuffer = layoutBytes.buffer.slice(layoutBytes.byteOffset,
      layoutBytes.byteOffset + layoutBytes.byteLength);
    const layoutDwg = DwgReader.readFromStream(layoutBuffer);
    const layoutEntities = [...layoutDwg.modelSpace.entities];
    const layoutExport = { bytes: layoutBytes.length,
      lines: layoutEntities.filter(entity => entity.constructor.name === 'Line').length,
      texts: layoutEntities.filter(entity => entity.constructor.name === 'TextEntity').length };
    assert(layoutExport.lines > 0 && layoutExport.texts > 0,
      'The Layout DWG should preserve drawing lines and title text.');

    assert(errors.length === 0, 'Page errors: ' + errors.join(' | '));
    const metrics = await page.evaluate(async () => (await fetch('/metrics')).json());
    assert(metrics.rooms >= 1, 'Metrics must report the active room.');
    console.log(JSON.stringify({ ok: true, chrome, drawn, circleWidth, gl, back, undone, redone, afterDelete, faceDelete, conflictDelete, editConflicts, lineLoopResult, comments: remoteComments.length, livePreview, skpImport, dwgExport, layoutExport, metrics }, null, 2));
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
