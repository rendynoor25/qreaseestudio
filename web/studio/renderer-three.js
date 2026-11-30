// Three.js scene backend. This is the first port from the mature Qreasee
// monorepo: one renderer controller, a real z-buffer, and one render call per
// frame instead of a Canvas painter plus shared caches.
//
// The contract still receives screen-space `QreaseeHit[]`, so section clipping,
// near clipping, and projection stay in `scene()`. The Three shader writes NDC
// positions directly; Three owns the depth buffer and compositing.

import * as THREE from 'three';
import earcut from 'earcut';

THREE.ColorManagement.enabled = false;

const FACE_VERTEX = `
attribute vec3 color;
attribute vec2 aUv;
attribute float aPattern;
attribute float aTile;
varying vec3 vColor;
varying vec2 vUv;
varying float vTile;
varying float vPattern;
void main() {
  vColor = color;
  vUv = aUv;
  vTile = max(aTile, 0.001);
  vPattern = aPattern;
  gl_Position = vec4(position.xy, position.z * 2.0 - 1.0, 1.0);
}`;

const FACE_FRAGMENT = `
precision highp float;
varying vec3 vColor;
varying vec2 vUv;
varying float vTile;
varying float vPattern;
uniform float uOpacity;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float lineAt(float x, float w) {
  float d = min(fract(x), 1.0 - fract(x));
  return 1.0 - smoothstep(0.0, w, d);
}

float patternShade(float pattern, vec2 uv) {
  float shade = 1.0;
  if (pattern < 0.5) {
    shade = 1.0;
  } else if (pattern < 1.5) {
    float row = floor(uv.y * 3.0);
    float cx = uv.x + mod(row, 2.0) * 0.5;
    float cy = uv.y * 3.0;
    float line = max(lineAt(cx, 0.035), lineAt(cy, 0.05));
    shade = 1.0 - 0.34 * line;
  } else if (pattern < 2.5) {
    float line = max(lineAt(uv.x * 1.5, 0.035), lineAt(uv.y * 1.5, 0.035));
    shade = 1.0 - 0.28 * line;
  } else if (pattern < 3.5) {
    float plank = lineAt(uv.x * 3.0, 0.04);
    float grain = hash21(floor(uv * vec2(3.0, 24.0)));
    shade = 1.0 - 0.30 * plank - 0.06 * grain;
  } else if (pattern < 4.5) {
    shade = 1.0 - 0.25 * lineAt(uv.x * 2.0, 0.035);
  } else if (pattern < 5.5) {
    float row = floor(uv.y * 1.5);
    float cx = uv.x * 1.5 + mod(row, 2.0) * 0.5;
    float cy = uv.y * 1.5;
    float line = max(lineAt(cx, 0.04), lineAt(cy, 0.04));
    shade = 1.0 - 0.32 * line;
  } else if (pattern < 9.5) {
    float cell = pattern < 7.5 ? 16.0 : pattern < 8.5 ? 24.0 : 20.0;
    float base = pattern < 7.5 ? 0.86 : pattern < 8.5 ? 0.92 : 0.90;
    float amp = pattern < 7.5 ? 0.18 : pattern < 8.5 ? 0.10 : 0.16;
    shade = base + amp * hash21(floor(uv * cell));
  } else if (pattern < 10.5) {
    shade = 0.94 + 0.06 * sin(uv.y * 60.0);
  } else if (pattern < 11.5) {
    float line = max(lineAt(uv.x * 1.5, 0.03), lineAt(uv.y * 1.5, 0.03));
    shade = 1.0 - 0.18 * line;
  } else {
    float c = mod(floor(uv.x * 3.0) + floor(uv.y * 3.0), 2.0);
    shade = 0.90 + 0.10 * c;
  }
  return shade;
}

void main() {
  vec3 base = vColor * patternShade(vPattern, vUv / vTile);
  gl_FragColor = vec4(base, uOpacity);
}`;

const EDGE_VERTEX = `
attribute vec3 color;
varying vec3 vColor;
void main() {
  vColor = color;
  gl_Position = vec4(position.xy, position.z * 2.0 - 1.0, 1.0);
}`;

const EDGE_FRAGMENT = `
precision highp float;
varying vec3 vColor;
void main() { gl_FragColor = vec4(vColor, 1.0); }`;

const BG_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, -1.0, 1.0);
}`;

const BG_FRAGMENT = `
precision highp float;
varying vec2 vUv;
uniform vec3 uTop;
uniform vec3 uBottom;
void main() { gl_FragColor = vec4(mix(uBottom, uTop, vUv.y), 1.0); }`;

const GRID_VERTEX = `
attribute vec3 color;
varying vec3 vColor;
void main() {
  vColor = color;
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}`;

const GRID_FRAGMENT = `
precision highp float;
varying vec3 vColor;
void main() { gl_FragColor = vec4(vColor, 1.0); }`;

/** @param {string} hex */
const color = hex => new THREE.Color(hex || '#d7d9db');

/** @param {number} x @param {number} width */
const ndcX = (x, width) => (x / width) * 2 - 1;
/** @param {number} y @param {number} height */
const ndcY = (y, height) => 1 - (y / height) * 2;

/** @param {QreaseeHit[]} hits */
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

/** @param {number[][]} points */
function flat(points) {
  const result = [];
  for (const point of points) result.push(point[0], point[1]);
  return result;
}

const PATTERN = {
  paint: 0, brick: 1, block: 2, timber: 3, zinc: 4, tile: 5, glass: 6,
  grass: 7, sand: 8, asphalt: 9, metal: 10, ceramic: 11, image: 12
};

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

/** @param {QreaseeHit} face @returns {[number,number][]} */
function faceUvs(face) {
  const world = face.world && face.world.length === face.points.length ? face.world : null;
  if (!world || world.length < 3) return face.points.map(point => [point[0] / 100, point[1] / 100]);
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
function pocketRimSet(hits) {  const floors = new Map(hits.filter(face => face.object.opening_id &&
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

/** @param {QreaseeHit} face @param {import('./renderer.js').RenderOptions} options */
function faceColor(face, options) {
  const showHidden = options.showHidden ?? state.showHidden;
  const inside = options.inside ?? state.inside;
  const hidden = showHidden && face.object.hidden;
  const gray = showHidden && !face.object.hidden;
  const outside = Boolean(inside) && face.object.container?.id !== inside;
  if (hidden) return color('#e8932a').multiplyScalar(Math.max(0.8, face.tone));
  if (gray || outside) return color('#aeb4ba').multiplyScalar(face.tone);
  return color(face.object.color).multiplyScalar(face.section ? 0.9 : face.tone);
}

/** @param {QreaseeHit} face @param {import('./renderer.js').RenderOptions} options */
function isGlass(face, options) {
  const showHidden = options.showHidden ?? state.showHidden;
  const inside = options.inside ?? state.inside;
  const hidden = showHidden && face.object.hidden;
  const gray = showHidden && !face.object.hidden;
  const outside = Boolean(inside) && face.object.container?.id !== inside;
  return face.object.material === 'glass' && !hidden && !gray && !outside && !face.section;
}

/**
 * @param {QreaseeHit} face
 * @param {import('./renderer.js').RenderOptions} options
 * @param {Set<string>} selected
 */
function edgeColor(face, options, selected) {
  const showHidden = options.showHidden ?? state.showHidden;
  const dark = document.body.dataset.theme !== 'light';
  if (showHidden && face.object.hidden) return color('#e8932a');
  if (face.section) return color('#c87936');
  if (showHidden) return color('#7f8a94');
  if (selected.has(targetId(face.object))) return color('#c87936');
  return color(dark ? '#aeb3b7' : '#4f5150');
}

/** @param {QreaseeHit} face @param {import('./renderer.js').RenderOptions} options @param {Set<string>} selected */
function edgeWidth(face, options, selected) {
  const showHidden = options.showHidden ?? state.showHidden;
  if (showHidden && face.object.hidden) return 1.6;
  if (face.section) return 1.35;
  return selected.has(targetId(face.object)) ? 1.65 : 0.8;
}

/** @returns {import('./renderer.js').SceneRenderer} */
export function createThreeRenderer() {
  /** @type {HTMLCanvasElement|null} */
  let canvas = null;
  /** @type {THREE.WebGLRenderer|null} */
  let renderer = null;
  /** @type {THREE.Scene|null} */
  let scene = null;
  /** @type {THREE.OrthographicCamera|null} */
  let camera = null;
  /** @type {THREE.Group|null} */
  let dynamic = null;
  /** @type {THREE.Mesh|null} */
  let background = null;
  /** @type {THREE.LineSegments|null} */
  let grid = null;
  let gridKey = '';
  const cache = { hits: null, key: '', width: 0, height: 0, dark: null };

  function ensure() {
    if (renderer) return true;
    canvas = /** @type {HTMLCanvasElement|null} */ (document.getElementById('viewport-gl'));
    if (!canvas) return false;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas, antialias: true, alpha: false,
        powerPreference: 'high-performance', preserveDrawingBuffer: false
      });
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      renderer.setClearColor(0x23272a, 1);
      scene = new THREE.Scene();
      (/** @type {any} */ (window)).__threeScene = scene;
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
      dynamic = new THREE.Group();
      scene.add(dynamic);
      (/** @type {any} */ (window)).__threeDebug = () => ({
        sceneChildren: scene?.children.length,
        sceneTypes: scene?.children.map(child => child.type),
        dynamicChildren: dynamic?.children.length,
        dynamicTypes: dynamic?.children.map(child => child.type),
        info: renderer?.info?.render,
        cache: { ...cache }
      });
      const bgGeometry = new THREE.PlaneGeometry(2, 2);
      const bgMaterial = new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: color('#23272a') },
          uBottom: { value: color('#23272a') }
        },
        vertexShader: BG_VERTEX,
        fragmentShader: BG_FRAGMENT,
        depthTest: false,
        depthWrite: false
      });
      background = new THREE.Mesh(bgGeometry, bgMaterial);
      background.frustumCulled = false;
      background.renderOrder = -2;
      scene.add(background);
      return true;
    } catch {
      renderer = null;
      return false;
    }
  }

  function resize(viewport) {
    if (!renderer || !canvas) return;
    const dpr = Math.min(2, viewport.dpr || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(viewport.width, viewport.height, false);
  }

  function clearDynamic() {
    if (!dynamic) return;
    for (const child of [...dynamic.children]) {
      dynamic.remove(child);
      const geometry = /** @type {any} */ (child).geometry;
      const material = /** @type {any} */ (child).material;
      geometry?.dispose?.();
      material?.dispose?.();
    }
  }

  function faceGeometry(hits, viewport, options) {
    const range = depthRange(hits);
    const selected = options.selected || state.selected;
    const hoverKey = options.hoverKey ?? state.hoverKey;
    const opaque = { positions: [], colors: [], uvs: [], patterns: [], tiles: [] };
    const glass = { positions: [], colors: [], uvs: [], patterns: [], tiles: [] };
    const edges = { positions: [], colors: [] };
    const rim = pocketRimSet(hits);
    const segmentKey = (a, b) => {
      const first = a.map(value => Math.round(value * 10000) / 10000);
      const second = b.map(value => Math.round(value * 10000) / 10000);
      return JSON.stringify([first, second].sort());
    };
    const add = (target, x, y, z, c, uv, pattern, tile) => {
      target.positions.push(x, y, z);
      target.colors.push(c.r, c.g, c.b);
      if (target.uvs) {
        target.uvs.push(uv?.[0] || 0, uv?.[1] || 0);
        target.patterns.push(pattern || 0);
        target.tiles.push(tile || 1);
      }
    };
    for (const face of hits) {
      if (face.points.length < 3) continue;
      const selectedFace = selected.has(targetId(face.object));
      const hovered = !selectedFace && hoverKey &&
        (hoverKey === face.key || (face.smooth && hoverKey === face.object.id));
      const c = faceColor(face, options);
      if (selectedFace) {
        // Selection is shown by the orange outline, as in the Canvas renderer.
        // Tinting the whole fill makes a selected roof look like a different
        // material.
      } else if (hovered) {
        c.lerp(color('#f0913b'), 0.08);
      }
      const glassFace = isGlass(face, options);
      const target = glassFace ? glass : opaque;
      const uvs = faceUvs(face);
      const pattern = patternFor(face);
      const tile = tileFor(face);
      const triangles = earcut(flat(face.points));
      for (const index of triangles) {
        const point = face.points[index];
        add(target, ndcX(point[0], viewport.width), ndcY(point[1], viewport.height),
          ndcDepth(point[2], range), c, uvs[index], pattern, tile);
      }
      if (face.smooth || face.quiet) continue;
      const edge = edgeColor(face, options, selected);
      const width = edgeWidth(face, options, selected);
      for (let index = 0; index < face.points.length; index += 1) {
        if (face.edges && !face.edges[index]) continue;
        if (face.hiddenEdgeIndices?.has(index)) continue;
        const next = (index + 1) % face.points.length;
        if (rim.size && face.world.length === face.points.length &&
            rim.has(segmentKey(face.world[index], face.world[next]))) continue;
        const a = face.points[index], b = face.points[next];
        const z = Math.max(0, ndcDepth((a[2] + b[2]) / 2, range) - 0.0015);
        const hides = face.edgeHides?.[index];
        const ranges = hides?.length ? hides : [[0, 1]];
        for (const [from, to] of ranges) {
          if (to - from < 1e-4) continue;
          const ax = a[0] + (b[0] - a[0]) * from, ay = a[1] + (b[1] - a[1]) * from;
          const bx = a[0] + (b[0] - a[0]) * to, by = a[1] + (b[1] - a[1]) * to;
          add(edges, ndcX(ax, viewport.width), ndcY(ay, viewport.height), z, edge);
          add(edges, ndcX(bx, viewport.width), ndcY(by, viewport.height), z, edge);
        }
        void width;
      }
    }
    return { opaque, glass, edges };
  }

  function buildGeometry(data) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
    if (data.uvs?.length) {
      geometry.setAttribute('aUv', new THREE.Float32BufferAttribute(data.uvs, 2));
      geometry.setAttribute('aPattern', new THREE.Float32BufferAttribute(data.patterns, 1));
      geometry.setAttribute('aTile', new THREE.Float32BufferAttribute(data.tiles, 1));
    }
    return geometry;
  }

  function rebuild(hits, viewport, options) {
    if (!dynamic) return;
    clearDynamic();
    const built = faceGeometry(hits, viewport, options);
    if (built.opaque.positions.length) {
      const mesh = new THREE.Mesh(buildGeometry(built.opaque), new THREE.ShaderMaterial({
        uniforms: { uOpacity: { value: 1 } },
        vertexShader: FACE_VERTEX, fragmentShader: FACE_FRAGMENT,
        depthTest: true, depthWrite: true, side: THREE.DoubleSide
      }));
      mesh.frustumCulled = false;
      mesh.renderOrder = 0;
      dynamic.add(mesh);
    }
    if (built.glass.positions.length) {
      const mesh = new THREE.Mesh(buildGeometry(built.glass), new THREE.ShaderMaterial({
        uniforms: { uOpacity: { value: 0.26 } },
        vertexShader: FACE_VERTEX, fragmentShader: FACE_FRAGMENT,
        transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide
      }));
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      dynamic.add(mesh);
    }
    if (built.edges.positions.length) {
      const lines = new THREE.LineSegments(buildGeometry(built.edges), new THREE.ShaderMaterial({
        uniforms: { uOpacity: { value: 1 } },
        vertexShader: EDGE_VERTEX, fragmentShader: EDGE_FRAGMENT,
        depthTest: true, depthWrite: false
      }));
      lines.frustumCulled = false;
      lines.renderOrder = 2;
      dynamic.add(lines);
    }
  }

  function rebuildGrid(viewport, dark) {
    const key = `${viewport.width}x${viewport.height}:${dark ? 'd' : 'l'}:${
      JSON.stringify([camera.yaw, camera.pitch, camera.center, camera.x, camera.y,
        camera.scale, camera.distance, camera.perspective])}`;
    if (grid && gridKey === key) return;
    if (grid) {
      scene?.remove(grid);
      grid.geometry.dispose();
      /** @type {any} */ (grid.material).dispose();
      grid = null;
    }
    if (typeof gridSegments !== 'function') return;
    const positions = [], colors = [];
    for (const segment of gridSegments(viewport.width, viewport.height)) {
      const c = color(segment.color);
      for (const point of [segment.a, segment.b]) {
        positions.push(ndcX(point[0], viewport.width), ndcY(point[1], viewport.height), 0);
        colors.push(c.r, c.g, c.b);
      }
    }
    if (!positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    grid = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
      vertexShader: GRID_VERTEX, fragmentShader: GRID_FRAGMENT,
      depthTest: true, depthWrite: false, transparent: false
    }));
    grid.frustumCulled = false;
    grid.renderOrder = -1;
    scene?.add(grid);
    gridKey = key;
  }

  function buildKey(hits, viewport, options) {
    const selected = options.selected || state.selected;
    return [
      options.hoverKey || '',
      [...selected].sort().join(','),
      options.showHidden ?? state.showHidden,
      options.inside ?? state.inside,
      viewport.width, viewport.height, viewport.dark ? 'd' : 'l'
    ].join('|');
  }

  return {
    id: 'three',
    label: 'Three.js',
    available: () => ensure(),
    render(hits, viewport, options = {}) {
      if (!ensure() || !renderer || !scene || !camera) throw new Error('Three.js unavailable');
      if (canvas) canvas.style.display = 'block';
      const dark = options.dark ?? viewport.dark ?? document.body.dataset.theme !== 'light';
      renderer.setClearColor(dark ? 0x23272a : 0xd4dcdd, 1);
      const key = buildKey(hits, viewport, options);
      if (cache.hits !== hits || cache.key !== key ||
          cache.width !== viewport.width || cache.height !== viewport.height || cache.dark !== dark) {
        resize(viewport);
        if (background) {
          background.material.uniforms.uTop.value = color(dark ? '#353a3d' : '#f2f4f4');
          background.material.uniforms.uBottom.value = color(dark ? '#23272a' : '#d4dcdd');
        }
        rebuildGrid(viewport, dark);
        rebuild(hits, viewport, options);
        cache.hits = hits;
        cache.key = key;
        cache.width = viewport.width;
        cache.height = viewport.height;
        cache.dark = dark;
      }
      renderer.render(scene, camera);
    },
    dispose() {
      clearDynamic();
      if (grid) {
        scene?.remove(grid);
        grid.geometry.dispose();
        /** @type {any} */ (grid.material).dispose();
        grid = null;
      }
      renderer?.dispose();
      renderer = null;
      scene = null;
      camera = null;
    }
  };
}
