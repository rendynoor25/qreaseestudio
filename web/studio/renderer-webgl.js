// WebGL2 scene backend for the renderer contract (5A.2-5A.4).
//
// `scene()` hands every backend screen-space `QreaseeHit[]` with per-vertex
// depth. That lets WebGL2 use a real z-buffer without re-implementing camera
// projection, near clipping, or section clipping. Canvas stays the default
// until this backend matches texture, selection, and section output; the
// feature flag opts in per browser.

import earcut from 'earcut';

const FACE_STRIDE = 13; // position3 + color3 + uv2 + meta4 + glass1
const EDGE_STRIDE = 6;  // position3 + color3
const GRID_STRIDE = 6;

const PATTERN = {
  paint: 0, brick: 1, block: 2, timber: 3, zinc: 4, tile: 5, glass: 6,
  grass: 7, sand: 8, asphalt: 9, metal: 10, ceramic: 11, image: 12
};

const FACE_VERTEX = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aColor;
layout(location=2) in vec2 aUv;
layout(location=3) in vec4 aMeta; // pattern, tile, selected, hover
layout(location=4) in float aGlass;
out vec3 vColor;
out vec2 vUv;
out float vTile;
flat out int vPattern;
flat out vec3 vFlags;
void main() {
  vColor = aColor;
  vUv = aUv;
  vTile = max(aMeta.y, 0.001);
  vPattern = int(aMeta.x + 0.5);
  vFlags = vec3(aMeta.z, aMeta.w, aGlass);
  gl_Position = vec4(aPosition, 1.0);
}`;

const FACE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColor;
in vec2 vUv;
in float vTile;
flat in int vPattern;
flat in vec3 vFlags;
out vec4 outColor;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float gridLine(vec2 f, float w) {
  vec2 d = min(f, 1.0 - f);
  float m = min(d.x, d.y);
  return 1.0 - smoothstep(w * 0.5, w, m);
}

float lineAt(float x, float px) {
  float w = max(px * 1.2, 1e-5);
  float d = min(fract(x), 1.0 - fract(x));
  return 1.0 - smoothstep(0.0, w, d);
}

float patternShade(int pattern, vec2 uv) {
  vec2 px = fwidth(uv);
  float shade = 1.0;
  if (pattern == 1) { // brick
    float row = floor(uv.y * 3.0);
    float cx = uv.x + mod(row, 2.0) * 0.5;
    float cy = uv.y * 3.0;
    float line = max(lineAt(cx, px.x), lineAt(cy, px.y * 3.0));
    shade = 1.0 - 0.34 * line;
  } else if (pattern == 2) { // block / AAC
    float line = max(lineAt(uv.x * 1.5, px.x * 1.5), lineAt(uv.y * 1.5, px.y * 1.5));
    shade = 1.0 - 0.28 * line;
  } else if (pattern == 3) { // timber planks
    float plank = lineAt(uv.x * 3.0, px.x * 3.0);
    float grain = hash21(floor(uv * vec2(3.0, 24.0)));
    shade = 1.0 - 0.30 * plank - 0.06 * grain;
  } else if (pattern == 4) { // zinc seams
    shade = 1.0 - 0.25 * lineAt(uv.x * 2.0, px.x * 2.0);
  } else if (pattern == 5) { // roof tiles
    float row = floor(uv.y * 1.5);
    float cx = uv.x * 1.5 + mod(row, 2.0) * 0.5;
    float cy = uv.y * 1.5;
    float line = max(lineAt(cx, px.x * 1.5), lineAt(cy, px.y * 1.5));
    shade = 1.0 - 0.32 * line;
  } else if (pattern == 7 || pattern == 8 || pattern == 9) {
    float cell = pattern == 7 ? 16.0 : pattern == 8 ? 24.0 : 20.0;
    float base = pattern == 7 ? 0.86 : pattern == 8 ? 0.92 : 0.90;
    float amp = pattern == 7 ? 0.18 : pattern == 8 ? 0.10 : 0.16;
    shade = base + amp * hash21(floor(uv * cell));
    shade = mix(shade, 1.0, smoothstep(0.12, 0.40, max(px.x, px.y)));
  } else if (pattern == 10) {
    shade = 0.94 + 0.06 * sin(uv.y * 60.0);
  } else if (pattern == 11) {
    float line = max(lineAt(uv.x * 1.5, px.x * 1.5), lineAt(uv.y * 1.5, px.y * 1.5));
    shade = 1.0 - 0.18 * line;
  } else if (pattern == 12) { // uploaded image placeholder until the atlas lands
    float c = mod(floor(uv.x * 3.0) + floor(uv.y * 3.0), 2.0);
    shade = 0.90 + 0.10 * c;
  }
  return shade;
}

void main() {
  vec3 base = vColor;
  float shade = patternShade(vPattern, vUv / vTile);
  base *= shade;
  if (vFlags.x > 0.5) {
    float stripe = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) * 0.08));
    base = mix(base, vec3(0.78, 0.47, 0.21), 0.22 + 0.18 * stripe);
  } else if (vFlags.y > 0.5) {
    base = mix(base, vec3(0.94, 0.57, 0.23), 0.14);
  }
  float alpha = vFlags.z > 0.5 ? 0.26 : 1.0;
  outColor = vec4(base, alpha);
}`;

const EDGE_VERTEX = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aColor;
out vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = vec4(aPosition, 1.0);
}`;

const EDGE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColor;
out vec4 outColor;
void main() { outColor = vec4(vColor, 1.0); }`;

const BG_VERTEX = `#version 300 es
layout(location=0) in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const BG_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop;
uniform vec3 uBottom;
out vec4 outColor;
void main() { outColor = vec4(mix(uBottom, uTop, vUv.y), 1.0); }`;

class FloatMesh {
  /** @param {number} stride */
  constructor(stride) {
    this.stride = stride;
    this.data = new Float32Array(1024 * stride);
    this.vertices = 0;
  }
  reset() { this.vertices = 0; }
  /** @param {number} count */
  ensure(count) {
    const needed = (this.vertices + count) * this.stride;
    if (needed <= this.data.length) return;
    let size = this.data.length * 2;
    while (size < needed) size *= 2;
    const next = new Float32Array(size);
    next.set(this.data.subarray(0, this.vertices * this.stride));
    this.data = next;
  }
  view() { return this.data.subarray(0, this.vertices * this.stride); }
}

/** @param {string} hex @returns {[number,number,number]} */
function hexRgb(hex) {
  const value = parseInt(String(hex || '#d7d9db').slice(1), 16);
  if (!Number.isFinite(value)) return [0.84, 0.85, 0.86];
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

/** @param {string} hex @param {number} multiplier */
function shadeRgb(hex, multiplier) {
  const [r, g, b] = hexRgb(hex);
  return [r * multiplier, g * multiplier, b * multiplier];
}

/** @param {number} x @param {number} width */
const ndcX = (x, width) => (x / width) * 2 - 1;
/** @param {number} y @param {number} height */
const ndcY = (y, height) => 1 - (y / height) * 2;

/**
 * @param {QreaseeHit[]} hits
 * @returns {{min:number, span:number}}
 */
function depthRange(hits) {
  let min = Infinity, max = -Infinity;
  for (const face of hits) {
    for (const point of face.points) {
      const depth = point[2];
      if (!Number.isFinite(depth)) continue;
      if (depth < min) min = depth;
      if (depth > max) max = depth;
    }
  }
  if (!Number.isFinite(min)) return { min: 0, span: 1 };
  const span = max - min;
  return { min, span: span > 1e-7 ? span : 1 };
}

/** @param {number} depth @param {{min:number,span:number}} range */
function ndcDepth(depth, range) {
  if (!Number.isFinite(depth)) return 0;
  return Math.max(0, Math.min(1, (depth - range.min) / range.span));
}

/** @param {QreaseeHit} face @returns {[number,number][]} */
function faceUvs(face) {
  const world = face.world && face.world.length === face.points.length ? face.world : null;
  if (!world || world.length < 3) {
    return face.points.map(point => [point[0] / 100, point[1] / 100]);
  }
  const origin = world[0];
  let u = null;
  for (let index = 1; index < world.length; index += 1) {
    const delta = [world[index][0] - origin[0], world[index][1] - origin[1], world[index][2] - origin[2]];
    const length = Math.hypot(delta[0], delta[1], delta[2]);
    if (length > 1e-6) { u = delta.map(value => value / length); break; }
  }
  const normal = u ? faceNormal(world) : null;
  if (!u || !normal) return face.points.map(point => [point[0] / 100, point[1] / 100]);
  const cross = [
    normal[1] * u[2] - normal[2] * u[1],
    normal[2] * u[0] - normal[0] * u[2],
    normal[0] * u[1] - normal[1] * u[0]
  ];
  const crossLength = Math.hypot(cross[0], cross[1], cross[2]);
  if (crossLength < 1e-6) return face.points.map(point => [point[0] / 100, point[1] / 100]);
  const v = cross.map(value => value / crossLength);
  return world.map(point => {
    const delta = [point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]];
    return [dotPoint(delta, u), dotPoint(delta, v)];
  });
}

/** @param {QreaseeHit[]} hits */
function pocketRimSet(hits) {
  const floors = new Map(hits.filter(face => face.object.opening_id &&
    face.object.surface_role === 'pocket').map(face => [face.object.opening_id, face.object]));
  const rim = new Set();
  if (!floors.size) return rim;
  const key = (a, b) => {
    const first = a.map(value => Math.round(value * 10000) / 10000);
    const second = b.map(value => Math.round(value * 10000) / 10000);
    return JSON.stringify([first, second].sort());
  };
  for (const face of hits) {
    const object = face.object;
    const floor = floors.get(object?.opening_id);
    if (!floor || object.surface_role !== 'side' || face.world.length < 2) continue;
    const origin = object.opening_origin || floor.opening_origin || [floor.x, floor.y, floor.z];
    const normal = surfaceNormal(floor);
    const onPlane = point => Math.abs(dotPoint([
      point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]
    ], normal)) < 1e-4;
    for (let index = 0; index < face.world.length; index += 1) {
      const next = (index + 1) % face.world.length;
      if (onPlane(face.world[index]) && onPlane(face.world[next]))
        rim.add(key(face.world[index], face.world[next]));
    }
  }
  return rim;
}

/**
 * @param {QreaseeHit} face
 * @param {import('./renderer.js').RenderOptions} options
 */
function faceColor(face, options) {
  const showHidden = options.showHidden ?? state.showHidden;
  const inside = options.inside ?? state.inside;
  const hiddenFace = showHidden && face.object.hidden;
  const grayFace = showHidden && !face.object.hidden;
  const outside = Boolean(inside) && face.object.container?.id !== inside;
  if (hiddenFace) return shadeRgb('#e8932a', Math.max(0.8, face.tone));
  if (grayFace || outside) return shadeRgb('#aeb4ba', face.tone);
  return shadeRgb(face.object.color, face.section ? 0.9 : face.tone);
}

/**
 * @param {QreaseeHit} face
 * @param {import('./renderer.js').RenderOptions} options
 */
function isGlass(face, options) {
  const showHidden = options.showHidden ?? state.showHidden;
  const inside = options.inside ?? state.inside;
  const hiddenFace = showHidden && face.object.hidden;
  const grayFace = showHidden && !face.object.hidden;
  const outside = Boolean(inside) && face.object.container?.id !== inside;
  return face.object.material === 'glass' && !hiddenFace && !grayFace && !outside && !face.section;
}

/** @param {QreaseeHit} face */
function patternFor(face) {
  const preset = face.object.material ? materialById.get(face.object.material) : null;
  return PATTERN[preset?.pattern] ?? 0;
}

/** @param {QreaseeHit} face */
function tileFor(face) {
  const preset = face.object.material ? materialById.get(face.object.material) : null;
  const meters = (preset?.tileCm ?? face.object.material_scale ?? 30) / 100;
  return meters > 0.001 ? meters : 0.3;
}

/**
 * @param {QreaseeHit} face
 * @param {import('./renderer.js').RenderOptions} options
 * @param {Set<string>} selected
 */
function edgeColor(face, options, selected, dark) {
  const showHidden = options.showHidden ?? state.showHidden;
  if (showHidden && face.object.hidden) return '#e8932a';
  if (face.section) return '#c87936';
  if (showHidden) return '#7f8a94';
  if (selected.has(targetId(face.object))) return '#c87936';
  return dark ? '#aeb3b7' : '#4f5150';
}

/** @param {QreaseeHit} face @param {import('./renderer.js').RenderOptions} options @param {Set<string>} selected */
function edgeWidth(face, options, selected) {
  const showHidden = options.showHidden ?? state.showHidden;
  if (showHidden && face.object.hidden) return 1.6;
  if (face.section) return 1.35;
  return selected.has(targetId(face.object)) ? 1.65 : 0.8;
}

/** @param {number[]} points @returns {number[]} */
function flatPoints(points) {
  const flat = [];
  for (const point of points) flat.push(point[0], point[1]);
  return flat;
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    throw new Error('Shader compile failed: ' + gl.getShaderInfoLog(shader));
  return shader;
}

function link(gl, vertex, fragment) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error('Program link failed: ' + gl.getProgramInfoLog(program));
  return program;
}

function buffer(gl, data) {
  const handle = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, handle);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  return handle;
}

/**
 * @param {WebGL2RenderingContext} gl
 * @param {WebGLProgram} program
 * @param {WebGLBuffer} handle
 * @param {{location:number,size:number,offset:number}[]} attributes
 * @param {number} stride
 */
function vao(gl, program, handle, attributes, stride) {
  const vertexArray = gl.createVertexArray();
  gl.bindVertexArray(vertexArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, handle);
  for (const attribute of attributes) {
    gl.enableVertexAttribArray(attribute.location);
    gl.vertexAttribPointer(attribute.location, attribute.size, gl.FLOAT, false,
      stride * 4, attribute.offset * 4);
  }
  gl.bindVertexArray(null);
  return vertexArray;
}

/** @returns {import('./renderer.js').SceneRenderer} */
export function createWebGL2Renderer() {
  /** @type {HTMLCanvasElement|null} */
  let canvas = null;
  /** @type {WebGL2RenderingContext|null} */
  let gl = null;
  /** @type {WebGLProgram|null} */
  let faceProgram = null, edgeProgram = null, bgProgram = null;
  /** @type {WebGLBuffer|null} */
  let faceBuffer = null, edgeBuffer = null, gridBuffer = null, bgBuffer = null;
  /** @type {WebGLVertexArrayObject|null} */
  let faceVao = null, edgeVao = null, gridVao = null, bgVao = null;
  let bgTop = null, bgBottom = null;
  const faces = new FloatMesh(FACE_STRIDE);
  const glass = new FloatMesh(FACE_STRIDE);
  const edges = new FloatMesh(EDGE_STRIDE);
  const grid = new FloatMesh(GRID_STRIDE);
  const cache = { hits: null, key: '', faceVerts: 0, glassVerts: 0, edgeVerts: 0, gridKey: '' };
  let lastWidth = 0, lastHeight = 0, lastDpr = 0;

  function ensure() {
    if (gl) return true;
    canvas = /** @type {HTMLCanvasElement|null} */ (document.getElementById('viewport-gl'));
    if (!canvas) return false;
    gl = /** @type {WebGL2RenderingContext|null} */ (canvas.getContext('webgl2', {
      alpha: false, antialias: true, depth: true, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: false
    }));
    if (!gl) return false;
    faceProgram = link(gl, FACE_VERTEX, FACE_FRAGMENT);
    edgeProgram = link(gl, EDGE_VERTEX, EDGE_FRAGMENT);
    bgProgram = link(gl, BG_VERTEX, BG_FRAGMENT);
    bgTop = gl.getUniformLocation(bgProgram, 'uTop');
    bgBottom = gl.getUniformLocation(bgProgram, 'uBottom');
    faceBuffer = buffer(gl, new Float32Array(FACE_STRIDE * 4));
    edgeBuffer = buffer(gl, new Float32Array(EDGE_STRIDE * 4));
    gridBuffer = buffer(gl, new Float32Array(GRID_STRIDE * 4));
    bgBuffer = buffer(gl, new Float32Array([-1, -1, 3, -1, -1, 3]));
    faceVao = vao(gl, faceProgram, faceBuffer, [
      { location: 0, size: 3, offset: 0 },
      { location: 1, size: 3, offset: 3 },
      { location: 2, size: 2, offset: 6 },
      { location: 3, size: 4, offset: 8 },
      { location: 4, size: 1, offset: 12 }
    ], FACE_STRIDE);
    edgeVao = vao(gl, edgeProgram, edgeBuffer, [
      { location: 0, size: 3, offset: 0 },
      { location: 1, size: 3, offset: 3 }
    ], EDGE_STRIDE);
    gridVao = vao(gl, edgeProgram, gridBuffer, [
      { location: 0, size: 3, offset: 0 },
      { location: 1, size: 3, offset: 3 }
    ], GRID_STRIDE);
    bgVao = vao(gl, bgProgram, bgBuffer, [{ location: 0, size: 2, offset: 0 }], 2);
    return true;
  }

  function resize(viewport) {
    const dpr = viewport.dpr || 1;
    const width = Math.max(1, Math.round(viewport.width * dpr));
    const height = Math.max(1, Math.round(viewport.height * dpr));
    if (!canvas || width !== lastWidth || height !== lastHeight || dpr !== lastDpr) {
      if (canvas) { canvas.width = width; canvas.height = height; }
      lastWidth = width; lastHeight = height; lastDpr = dpr;
    }
    if (gl) gl.viewport(0, 0, width, height);
  }

  function build(hits, options, viewport) {
    faces.reset();
    glass.reset();
    edges.reset();
    const width = viewport.width, height = viewport.height;
    const dark = options.dark ?? viewport.dark ?? document.body.dataset.theme !== 'light';
    const selected = options.selected || state.selected;
    const hoverKey = options.hoverKey ?? state.hoverKey;
    const range = depthRange(hits);
    const rim = pocketRimSet(hits);
    const segmentKey = (a, b) => {
      const first = a.map(value => Math.round(value * 10000) / 10000);
      const second = b.map(value => Math.round(value * 10000) / 10000);
      return JSON.stringify([first, second].sort());
    };
    for (const face of hits) {
      if (face.points.length < 3) continue;
      const color = faceColor(face, options);
      const glassFace = isGlass(face, options);
      const pattern = patternFor(face);
      const tile = tileFor(face);
      const uvs = faceUvs(face);
      const isSelected = selected.has(targetId(face.object));
      const hovered = !isSelected && hoverKey &&
        (hoverKey === face.key || (face.smooth && hoverKey === face.object.id));
      const target = glassFace ? glass : faces;
      const triangles = earcut(flatPoints(face.points));
      if (triangles.length) {
        target.ensure(triangles.length);
        for (const index of triangles) {
          const point = face.points[index];
          const uv = uvs[index] || [0, 0];
          const offset = target.vertices * FACE_STRIDE;
          const data = target.data;
          data[offset] = ndcX(point[0], width);
          data[offset + 1] = ndcY(point[1], height);
          data[offset + 2] = ndcDepth(point[2], range);
          data[offset + 3] = color[0];
          data[offset + 4] = color[1];
          data[offset + 5] = color[2];
          data[offset + 6] = uv[0];
          data[offset + 7] = uv[1];
          data[offset + 8] = pattern;
          data[offset + 9] = tile;
          data[offset + 10] = isSelected ? 1 : 0;
          data[offset + 11] = hovered ? 1 : 0;
          data[offset + 12] = glassFace ? 1 : 0;
          target.vertices += 1;
        }
      }
      if (face.smooth || face.quiet) continue;
      const stroke = hexRgb(edgeColor(face, options, selected, dark));
      const thickness = Math.max(0.7, edgeWidth(face, options, selected));
      const world = face.world;
      for (let index = 0; index < face.points.length; index += 1) {
        if (face.edges && !face.edges[index]) continue;
        if (face.hiddenEdgeIndices?.has(index)) continue;
        const next = (index + 1) % face.points.length;
        if (rim.size && world.length === face.points.length &&
            rim.has(segmentKey(world[index], world[next]))) continue;
        const a = face.points[index], b = face.points[next];
        const hides = face.edgeHides?.[index];
        const ranges = hides?.length
          ? hides.map(rangeItem => [Math.max(0, rangeItem[0]), Math.min(1, rangeItem[1])])
          : [[0, 1]];
        for (const [from, to] of ranges) {
          if (to - from < 1e-4) continue;
          const ax = a[0] + (b[0] - a[0]) * from, ay = a[1] + (b[1] - a[1]) * from;
          const bx = a[0] + (b[0] - a[0]) * to, by = a[1] + (b[1] - a[1]) * to;
          const az = a[2] + (b[2] - a[2]) * from, bz = a[2] + (b[2] - a[2]) * to;
          pushEdge(edges, ax, ay, az, bx, by, bz, stroke, thickness,
            width, height, range);
        }
      }
    }
    cache.faceVerts = faces.vertices;
    cache.glassVerts = glass.vertices;
    cache.edgeVerts = edges.vertices;
  }

  function pushEdge(mesh, ax, ay, az, bx, by, bz, color, thickness, width, height, range) {
    const dx = bx - ax, dy = by - ay;
    const length = Math.hypot(dx, dy);
    if (length < 1e-6) return;
    const half = thickness * 0.5;
    const nx = (-dy / length) * half, ny = (dx / length) * half;
    const z1 = ndcDepth(az, range) - 0.0002;
    const z2 = ndcDepth(bz, range) - 0.0002;
    const ax1 = ndcX(ax + nx, width), ay1 = ndcY(ay + ny, height);
    const ax2 = ndcX(ax - nx, width), ay2 = ndcY(ay - ny, height);
    const bx1 = ndcX(bx + nx, width), by1 = ndcY(by + ny, height);
    const bx2 = ndcX(bx - nx, width), by2 = ndcY(by - ny, height);
    const quad = [
      [ax1, ay1, z1], [bx1, by1, z2], [bx2, by2, z2],
      [ax1, ay1, z1], [bx2, by2, z2], [ax2, ay2, z1]
    ];
    mesh.ensure(6);
    for (const [x, y, z] of quad) {
      const offset = mesh.vertices * EDGE_STRIDE;
      const data = mesh.data;
      data[offset] = x; data[offset + 1] = y; data[offset + 2] = z;
      data[offset + 3] = color[0]; data[offset + 4] = color[1]; data[offset + 5] = color[2];
      mesh.vertices += 1;
    }
  }

  function buildGrid(viewport, dark) {
    const key = viewport.width + 'x' + viewport.height + (dark ? 'd' : 'l');
    if (cache.gridKey === key) return;
    cache.gridKey = key;
    grid.reset();
    const segments = gridSegments(viewport.width, viewport.height);
    for (const segment of segments) {
      const color = hexRgb(segment.color);
      const a = segment.a, b = segment.b;
      grid.ensure(2);
      for (const point of [a, b]) {
        const offset = grid.vertices * GRID_STRIDE;
        const data = grid.data;
        data[offset] = ndcX(point[0], viewport.width);
        data[offset + 1] = ndcY(point[1], viewport.height);
        data[offset + 2] = 0;
        data[offset + 3] = color[0]; data[offset + 4] = color[1]; data[offset + 5] = color[2];
        grid.vertices += 1;
      }
    }
    cache.gridVerts = grid.vertices;
  }

  function upload(mesh, handle) {
    if (!mesh.vertices) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, handle);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.view(), gl.DYNAMIC_DRAW);
  }

  return {
    id: 'webgl2',
    label: 'WebGL2',
    available: () => ensure(),
    render(hits, viewport, options = {}) {
      if (!ensure() || !gl) throw new Error('WebGL2 unavailable');
      resize(viewport);
      if (canvas) canvas.style.display = 'block';
      const dark = options.dark ?? viewport.dark ?? document.body.dataset.theme !== 'light';
      const key = [
        options.hoverKey || '',
        [...(options.selected || state.selected)].sort().join(','),
        options.showHidden ?? state.showHidden,
        options.inside ?? state.inside,
        viewport.width, viewport.height
      ].join('|');
      if (cache.hits !== hits || cache.key !== key) {
        build(hits, options, viewport);
        cache.hits = hits;
        cache.key = key;
      }
      if (options.grid !== false) buildGrid(viewport, dark);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // Background gradient.
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.useProgram(bgProgram);
      gl.uniform3fv(bgTop, dark ? [0.208, 0.227, 0.239] : [0.949, 0.957, 0.957]);
      gl.uniform3fv(bgBottom, dark ? [0.137, 0.153, 0.165] : [0.831, 0.863, 0.867]);
      gl.bindVertexArray(bgVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // Ground grid.
      if (grid.vertices) {
        upload(grid, gridBuffer);
        gl.useProgram(edgeProgram);
        gl.bindVertexArray(gridVao);
        gl.drawArrays(gl.LINES, 0, grid.vertices);
      }
      // Opaque faces.
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1, 1);
      gl.disable(gl.BLEND);
      gl.useProgram(faceProgram);
      if (faces.vertices) {
        upload(faces, faceBuffer);
        gl.bindVertexArray(faceVao);
        gl.drawArrays(gl.TRIANGLES, 0, faces.vertices);
      }
      // Glass faces.
      if (glass.vertices) {
        upload(glass, faceBuffer);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.bindVertexArray(faceVao);
        gl.drawArrays(gl.TRIANGLES, 0, glass.vertices);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      }
      // Edges, pulled slightly toward the camera.
      if (edges.vertices) {
        upload(edges, edgeBuffer);
        gl.useProgram(edgeProgram);
        gl.polygonOffset(-1, -1);
        gl.depthFunc(gl.LEQUAL);
        gl.bindVertexArray(edgeVao);
        gl.drawArrays(gl.TRIANGLES, 0, edges.vertices);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindVertexArray(null);
    },
    dispose() {
      if (!gl) return;
      gl.deleteProgram(faceProgram);
      gl.deleteProgram(edgeProgram);
      gl.deleteProgram(bgProgram);
      gl.deleteBuffer(faceBuffer);
      gl.deleteBuffer(edgeBuffer);
      gl.deleteBuffer(gridBuffer);
      gl.deleteBuffer(bgBuffer);
      gl.deleteVertexArray(faceVao);
      gl.deleteVertexArray(edgeVao);
      gl.deleteVertexArray(gridVao);
      gl.deleteVertexArray(bgVao);
      gl = null;
    }
  };
}
