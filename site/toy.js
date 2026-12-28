// The toy box: colours, bevelled shapes, and the one matte material nearly everything is made of.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const C = {
  floor: '#ffc21a',
  ink: '#17181b',
  white: '#f8f4ea',
  bone: '#e4dfd2',
  charcoal: '#30333b',
  rubber: '#1b1c20',
  blue: '#1d3da3',
  navy: '#152a70',
  red: '#ef4218',
  steel: '#b4bac3',
  brass: '#d9a52e',
  wood: '#e2ac6e',
  card: '#c98d4e',
  pink: '#f4b9b3',
  yarn: '#ec1c8e',
  lamp: '#ffe9a8',
  green: '#1fa463',
};

const V = THREE.Vector3;

// A geometry from plain arrays. Triangles are flipped where needed so they face the way their normals do.
function solid(pos, nor, tris) {
  const idx = [];
  const a = new V(), b = new V(), c = new V(), n = new V();
  for (const [i, j, k] of tris) {
    a.fromArray(pos, i * 3); b.fromArray(pos, j * 3); c.fromArray(pos, k * 3);
    b.sub(a); c.sub(a); b.cross(c);
    n.set(nor[i * 3] + nor[j * 3] + nor[k * 3], nor[i * 3 + 1] + nor[j * 3 + 1] + nor[k * 3 + 1], nor[i * 3 + 2] + nor[j * 3 + 2] + nor[k * 3 + 2]);
    b.dot(n) < 0 ? idx.push(i, k, j) : idx.push(i, j, k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// A box with one bevel per edge. The flat faces keep flat normals and the bevels blend
// between them, so 44 triangles light like a rounded, moulded edge.
export function box(w, h, d, r = 0.06) {
  const H = [w / 2, h / 2, d / 2];
  r = Math.min(r, H[0] * 0.95, H[1] * 0.95, H[2] * 0.95);
  const pos = [], nor = [], tris = [];
  for (let c = 0; c < 8; c++) {
    const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
    for (let a = 0; a < 3; a++) {
      for (let k = 0; k < 3; k++) { pos.push(s[k] * (H[k] - (k === a ? 0 : r))); nor.push(k === a ? s[k] : 0); }
    }
    tris.push([c * 3, c * 3 + 1, c * 3 + 2]);
  }
  const quad = (a, b, c, d2) => tris.push([a, b, c], [a, c, d2]);
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3, B = 1 << b, D = 1 << c;
    for (const side of [0, 1 << a]) quad((side) * 3 + a, (side | B) * 3 + a, (side | B | D) * 3 + a, (side | D) * 3 + a);
    for (const e of [0, B, D, B | D]) { const p = e, q = e | (1 << a); quad(p * 3 + b, q * 3 + b, q * 3 + c, p * 3 + c); }
  }
  return solid(pos, nor, tris);
}

// A turned part: rings of [radius, height, normal radius, normal height].
function turned(rings, seg) {
  const pos = [], nor = [], tris = [];
  for (const [r, y, nr, ny] of rings) {
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      pos.push(r * c, y, r * s); nor.push(nr * c, ny, nr * s);
    }
  }
  const n = seg + 1;
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < seg; i++) {
      const a = k * n + i, b = a + 1, c = a + n, d = c + 1;
      if (rings[k][0] > 1e-5) tris.push([a, b, c]);
      if (rings[k + 1][0] > 1e-5) tris.push([b, d, c]);
    }
  }
  return solid(pos, nor, tris);
}

// Cylinder or cone frustum along Y, centred, with bevelled ends.
export function cyl(r, h, { top = r, b = Math.min(0.05, r * 0.3, h * 0.3), seg = 20 } = {}) {
  const y = h / 2;
  return turned([
    [0, y, 0, 1], [Math.max(0, top - b), y, 0, 1], [top, y - b, 1, 0],
    [r, -y + b, 1, 0], [Math.max(0, r - b), -y, 0, -1], [0, -y, 0, -1],
  ], seg);
}

// Hollow tube along Y (bores, rings, tyres).
export function pipe(R, r, h, { b = Math.min(0.04, (R - r) * 0.3), seg = 24 } = {}) {
  const y = h / 2;
  return turned([
    [r, -y + b, -1, 0], [r, y - b, -1, 0], [r + b, y, 0, 1], [R - b, y, 0, 1], [R, y - b, 1, 0],
    [R, -y + b, 1, 0], [R - b, -y, 0, -1], [r + b, -y, 0, -1], [r, -y + b, -1, 0],
  ], seg);
}

// Any turned outline, smooth all the way (domes, bells, hoppers). Points run from bottom to top.
export function lathe(points, seg = 24) {
  const rings = points.map(([r, y], i) => {
    const p = points[Math.max(0, i - 1)], q = points[Math.min(points.length - 1, i + 1)];
    const dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1;
    return [r, y, dy / l, -dr / l];
  });
  return turned(rings, seg);
}

export const ball = (r, seg = 14) => strip(new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.6))));
export const dome = (r, squash = 1, seg = 20) => lathe(Array.from({ length: 7 }, (_, i) => { const t = (i / 6) * Math.PI / 2; return [r * Math.cos(t), r * squash * Math.sin(t)]; }), seg);

export function hose(points, r, { seg = 24, rad = 8, closed = false, tension = 0.5 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new V(...p)), closed, 'catmullrom', tension);
  return strip(new THREE.TubeGeometry(curve, seg, r, rad, closed));
}

// A flat outline [[x, z], ...] raised to a height, with rounded corners and bevelled edges, sitting on y = 0.
export function plate(points, h, { round = 0.08, bevel = 0.04, steps = 2, holes = [] } = {}) {
  const shape = rounded(points, round);
  // a hole is a circle [x, z, r] or another outline
  for (const c of holes) { if (Array.isArray(c[0])) { shape.holes.push(rounded(c, round)); continue; } const p = new THREE.Path(); p.absarc(c[0], -c[1], c[2], 0, Math.PI * 2, true); shape.holes.push(p); }
  const g = new THREE.ExtrudeGeometry(shape, { depth: h - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: steps, curveSegments: 5 });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0);
  return smoothEdges(strip(g));
}

export function rounded(points, r) {
  const shape = new THREE.Shape(), n = points.length;
  const at = (i) => new THREE.Vector2(points[(i + n) % n][0], -points[(i + n) % n][1]);
  for (let i = 0; i < n; i++) {
    const p = at(i), a = at(i - 1).sub(p), b = at(i + 1).sub(p);
    const k = Math.min(points[i][2] ?? r, a.length() * 0.48, b.length() * 0.48);
    a.setLength(k).add(p); b.setLength(k).add(p);
    i ? shape.lineTo(a.x, a.y) : shape.moveTo(a.x, a.y);
    shape.quadraticCurveTo(p.x, p.y, b.x, b.y);
  }
  shape.closePath();
  return shape;
}

// Averages normals of touching faces that meet at a shallow angle.
function smoothEdges(g, limit = Math.cos(0.9)) {
  const p = g.attributes.position, n = g.attributes.normal, map = new Map(), out = new Float32Array(n.count * 3);
  const key = (i) => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); map.has(k) ? map.get(k).push(i) : map.set(k, [i]); }
  for (const ids of map.values()) {
    for (const i of ids) {
      let x = 0, y = 0, z = 0;
      for (const j of ids) {
        if (n.getX(i) * n.getX(j) + n.getY(i) * n.getY(j) + n.getZ(i) * n.getZ(j) < limit) continue;
        x += n.getX(j); y += n.getY(j); z += n.getZ(j);
      }
      const l = Math.hypot(x, y, z) || 1;
      out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
    }
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

// Bends a shape through fn(x, y, z) -> [x, y, z] and turns its normals to match.
export function warp(g, fn) {
  g = g.clone();
  const p = g.attributes.position, n = g.attributes.normal, e = 1e-3;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), o = fn(x, y, z), a = fn(x + e, y, z), b = fn(x, y + e, z), c = fn(x, y, z + e);
    const A = [a[0] - o[0], a[1] - o[1], a[2] - o[2]], B = [b[0] - o[0], b[1] - o[1], b[2] - o[2]], D = [c[0] - o[0], c[1] - o[1], c[2] - o[2]];
    // normals follow the cofactor matrix of the local stretch
    const cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const BD = cr(B, D), DA = cr(D, A), AB = cr(A, B), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const q = [0, 1, 2].map((k) => BD[k] * nx + DA[k] * ny + AB[k] * nz), l = Math.hypot(...q) || 1;
    p.setXYZ(i, ...o); n.setXYZ(i, q[0] / l, q[1] / l, q[2] / l);
  }
  return g;
}

// A side view [[x, y], ...] given a thickness along z, centred on z = 0.
export function slab(points, thick, o = {}) {
  return plate(points.map(([x, y, r]) => (r === undefined ? [x, -y] : [x, -y, r])), thick, o).rotateX(Math.PI / 2).translate(0, 0, -thick / 2);
}

// The bar between two joints: the hull of two discs, standing along +y.
export function link(len, r1, r2, thick, { bevel = 0.07, steps = 2, seg = 9 } = {}) {
  const out = [];
  for (let i = 0; i <= seg; i++) { const a = Math.PI + (i / seg) * Math.PI; out.push([Math.cos(a) * r1, Math.sin(a) * r1, 0]); }
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI; out.push([Math.cos(a) * r2, len + Math.sin(a) * r2, 0]); }
  return slab(out, thick, { bevel, steps, round: 0 });
}

function strip(g) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  g.clearGroups();
  return g;
}

// Collects coloured parts and welds them into one mesh. surf = roughness, metalness, glow.
export class Build {
  constructor() { this.parts = []; this.base = new THREE.Matrix4(); this.stack = []; }

  // Everything added inside fn is moved and turned together.
  at(x, y, z, fn, { ry = 0, rx = 0, rz = 0, s = 1 } = {}) {
    this.stack.push(this.base.clone());
    this.base.multiply(new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V(s, s, s)));
    fn(this);
    this.base = this.stack.pop();
    return this;
  }

  add(geo, color, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = 1, rough = 0.62, metal = 0, glow = 0 } = {}) {
    const g = geo.clone();
    const m = new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new V(...s) : new V(s, s, s));
    g.applyMatrix4(m.premultiply(this.base));
    const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), surf = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; surf[i * 3] = rough; surf[i * 3 + 1] = metal; surf[i * 3 + 2] = glow; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('surf', new THREE.BufferAttribute(surf, 3));
    this.parts.push(g);
    return this;
  }

  // Box standing on y: centre x and z, underside y.
  box(color, x, y, z, w, h, d, o = {}) { return this.add(box(w, h, d, o.r), color, x, y + h / 2, z, o); }
  // Upright cylinder standing on y.
  post(color, x, y, z, r, h, o = {}) { return this.add(cyl(r, h, o), color, x, y + h / 2, z, o); }
  // Lying cylinders, centred on the point.
  barX(color, x, y, z, r, len, o = {}) { return this.add(cyl(r, len, o), color, x, y, z, { ...o, rz: Math.PI / 2 }); }
  barZ(color, x, y, z, r, len, o = {}) { return this.add(cyl(r, len, o), color, x, y, z, { ...o, rx: Math.PI / 2 }); }

  geometry() { const g = mergeGeometries(this.parts, false); this.parts.length = 0; g.computeBoundingSphere(); return g; }

  mesh(material = toy(), { cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  }
}

export const METAL = { rough: 0.34, metal: 0.75 };
export const SHINE = { rough: 0.3 };
export const DULL = { rough: 0.85 };
export const GLOW = (g = 1) => ({ rough: 0.5, glow: g });

export const clock = { value: 0 };     // seconds, shared by every shader that moves
export const roll = { value: 0 };      // angle of the conveyor rollers

// Matte plastic, painted steel, rubber and lamps in a single shader: colour and finish come from the vertices.
// Low down, everything picks up the yellow of the floor, as a real object standing on it would.
const cache = new Map();
export function toy({ spin = false, side = THREE.FrontSide } = {}) {
  const key = `${spin}${side}`;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side });
  m.onBeforeCompile = (s) => {
    s.uniforms.roll = roll;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 surf; varying vec3 vSurf; varying float vHeight; uniform float roll;
        mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${spin ? 'objectNormal.xy = turn(roll) * objectNormal.xy;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${spin ? 'transformed.xy = turn(roll) * transformed.xy;' : ''}
        vSurf = surf;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 atWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          atWorld = instanceMatrix * atWorld;
        #endif
        vHeight = (modelMatrix * atWorld).y;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurf; varying float vHeight;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(0.90, 0.81, 0.66), vec3(1.0), smoothstep(-0.2, 1.4, vHeight));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vSurf.z;');
  };
  m.customProgramCacheKey = () => key;
  cache.set(key, m);
  return m;
}

// A soft photo studio for reflections: white light panels over a yellow floor.
export function studio(renderer) {
  const s = new THREE.Scene();
  const flat = (color, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), flat('#dedcd6', 0.8)));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(19, 32), flat('#ffc84a', 0.55)); ground.rotation.x = -Math.PI / 2; ground.position.y = -3; s.add(ground);
  for (const [x, y, z, w, h, k] of [[-9, 11, 4, 9, 9, 5.2], [5, 7, 13, 14, 7, 1.5], [2, 13, -10, 12, 3, 2.4]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat('#fffaf0', k)); p.position.set(x, y, z); p.lookAt(0, 0, 0); s.add(p);
  }
  const gen = new THREE.PMREMGenerator(renderer), map = gen.fromScene(s, 0.05).texture;
  gen.dispose();
  return map;
}
