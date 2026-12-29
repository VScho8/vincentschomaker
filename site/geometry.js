// Building blocks for the engine: turned parts, rounded outlines, sweeps, and a bin that
// merges everything of one material into one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;

// A turned part about the x axis. `profile` is a list of [x, r]; walking it with the metal
// on the right gives normals that point out of the metal. Each step is flat, as if cut on
// a lathe, unless `smooth` is set. Angle 0 is +y, 90 degrees is +z.
export function revolve(profile, { seg = 40, from = 0, sweep = TAU, smooth = false } = {}) {
  const pos = [], nor = [], idx = [];
  const ring = (x, r, nx, nr) => {
    for (let i = 0; i <= seg; i++) {
      const a = from + (sweep * i) / seg, c = Math.cos(a), s = Math.sin(a);
      pos.push(x, r * c, r * s);
      nor.push(nx, nr * c, nr * s);
    }
  };
  const normal = (a, b) => {
    const dx = b[0] - a[0], dr = b[1] - a[1], l = Math.hypot(dx, dr) || 1;
    return [-dr / l, dx / l];
  };
  let rows = 0;
  const stitch = () => {
    const a = (rows - 2) * (seg + 1), b = a + seg + 1;
    for (let i = 0; i < seg; i++) idx.push(a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i);
  };
  if (smooth) {
    profile.forEach((p, i) => {
      const n0 = i ? normal(profile[i - 1], p) : normal(p, profile[1]);
      const n1 = i < profile.length - 1 ? normal(p, profile[i + 1]) : n0;
      const l = Math.hypot(n0[0] + n1[0], n0[1] + n1[1]) || 1;
      ring(p[0], p[1], (n0[0] + n1[0]) / l, (n0[1] + n1[1]) / l);
      if (++rows > 1) stitch();
    });
  } else {
    for (let i = 1; i < profile.length; i++) {
      const n = normal(profile[i - 1], profile[i]);
      ring(...profile[i - 1], ...n);
      ring(...profile[i], ...n);
      rows += 2;
      stitch();
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// Rounds the corners of a polygon. Points are [x, y] or [x, y, radius].
export function rounded(points, radius, closed = true, steps = 5) {
  const out = [], n = points.length;
  points.forEach((p, i) => {
    const r = p[2] ?? radius;
    if (!r || (!closed && (i === 0 || i === n - 1))) return out.push([p[0], p[1]]);
    const a = points[(i + n - 1) % n], b = points[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(r, la / 2) / la, rb = Math.min(r, lb / 2) / lb;
    const s = [p[0] + (a[0] - p[0]) * ra, p[1] + (a[1] - p[1]) * ra];
    const e = [p[0] + (b[0] - p[0]) * rb, p[1] + (b[1] - p[1]) * rb];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, u = 1 - t;
      out.push([u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]]);
    }
  });
  return out;
}

export const arc = (cx, cy, r, from, to, steps = 24) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / steps;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });

export function shape(points, holes = []) {
  const v = (list) => list.map(([x, y]) => new THREE.Vector2(x, y));
  const s = new THREE.Shape(v(points));
  s.holes = holes.map((h) => new THREE.Path(v(h)));
  return s;
}

// A flat face at height z, looking towards +z.
export function face(points, z, holes) {
  const g = new THREE.ShapeGeometry(shape(points, holes));
  g.translate(0, 0, z);
  return g;
}

// A plate or bar: an outline pushed along z from z0 to z1, with softened edges.
// Rounds corners that are flatter than `angle`. Every face counts by its size, so a long straight wall
// stays flat right up to the small faces of the curve that it runs into, and reflects as one piece.
export function creased(geometry, angle) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = new Float32Array(p.count * 3), least = Math.cos(angle) - 1e-3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), faces = [], at = new Map(), keys = [];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    const normal = c.clone().sub(b).cross(a.clone().sub(b)), size = normal.length();
    if (size) normal.divideScalar(size);
    faces.push({ normal, size });
    for (const v of [a, b, c]) { const key = `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`; keys.push(key); if (!at.has(key)) at.set(key, []); at.get(key).push(faces.length - 1); }
  }
  for (let i = 0; i < p.count; i++) {
    const own = faces[(i / 3) | 0].normal; a.set(0, 0, 0);
    for (const f of at.get(keys[i])) if (own.dot(faces[f].normal) > least) a.addScaledVector(faces[f].normal, faces[f].size);
    a.normalize().toArray(n, i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return g;
}
export function bar(points, z0, z1, { bevel = 0, holes = [], crease = 0.7 } = {}) {
  let g = new THREE.ExtrudeGeometry(shape(points, holes), {
    depth: z1 - z0 - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel,
    bevelOffset: -bevel, bevelSegments: 2, curveSegments: 8,
  });
  g.translate(0, 0, z0 + bevel);
  // Round the corners, but keep the two large faces truly flat.
  const flat = g.attributes.normal.array.slice();
  g = creased(g, crease);
  const n = g.attributes.normal.array;
  for (let i = 0; i < n.length; i += 3) if (Math.abs(flat[i + 2]) > 0.999) n.set([0, 0, Math.sign(flat[i + 2])], i);
  return g;
}

// Splits an unbevelled bar into its two end faces and its side walls.
export function split(points, z0, z1, holes = []) {
  const g = new THREE.ExtrudeGeometry(shape(points, holes), { depth: z1 - z0, bevelEnabled: false });
  g.translate(0, 0, z0);
  const part = ({ start, count }) => {
    const p = new THREE.BufferGeometry();
    for (const name of ['position', 'normal']) p.setAttribute(name, new THREE.BufferAttribute(g.attributes[name].array.slice(start * 3, (start + count) * 3), 3));
    return p;
  };
  return { ends: part(g.groups[0]), sides: creased(part(g.groups[1]), 0.7) };
}

// A pipe along a list of points.
export const pipe = (points, radius, seg = 36, round = 14) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), seg, radius, round);

// The far half of a channel that was cut open along the plane z = `z`: what you see when
// you look into a sectioned port. `path(t)` gives the centre line and the wall radius.
export function gutter(path, z, steps = 22, round = 10) {
  const pos = [], nor = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const { x, y, nx, ny, r } = path(i / steps);
    for (let j = 0; j <= round; j++) {
      const a = (Math.PI * j) / round, c = Math.cos(a), s = Math.sin(a);
      pos.push(x + nx * r * c, y + ny * r * c, z - r * s);
      nor.push(-nx * c, -ny * c, s);
    }
    if (i) for (let j = 0; j < round; j++) {
      const a = (i - 1) * (round + 1) + j, b = a + round + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// A mirror image of a finished geometry, with the triangles turned to face out again.
export function mirrored(g) {
  g = g.clone().scale(-1, 1, 1);
  for (const { array } of Object.values(g.attributes)) {
    for (let i = 0; i < array.length; i += 9) for (let k = 0; k < 3; k++) [array[i + 3 + k], array[i + 6 + k]] = [array[i + 6 + k], array[i + 3 + k]];
  }
  return g;
}

// Reduces any geometry to position, normal and colour so that parts can be merged.
// `shade(x, y, z, nx, ny, nz)` returns a brightness or an [r, g, b]; it stands in for the
// ambient shadow that image lighting does not give, such as the dark roots of the fins.
function plain(geo, shade) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  g.clearGroups();
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = shade ? shade(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)) : 1;
    if (typeof v === 'number') c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v;
    else c.set(v, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

export class Bin {
  constructor(materials) {
    this.materials = materials;
    this.parts = new Map();
  }
  add(material, geo, { at, turn, shade } = {}) {
    if (turn || at) {
      geo = geo.clone();
      if (turn) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)));
      if (at) geo.translate(...at);
    }
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(plain(geo, shade));
    return this;
  }
  geometry(material) {
    return mergeGeometries(this.parts.get(material));
  }
  // One instanced mesh per material, also where there is only one place: this way all parts can use
  // the same shaders.
  into(parent, places = [new THREE.Matrix4()]) {
    const made = [];
    for (const name of this.parts.keys()) {
      const mesh = new THREE.InstancedMesh(this.geometry(name), this.materials[name], places.length);
      places.forEach((p, i) => mesh.setMatrixAt(i, p));
      mesh.frustumCulled = places.length === 1;
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      made.push(mesh);
    }
    return made;
  }
}

export const place = (x, y, z, turnY = 0) => new THREE.Matrix4().makeRotationY(turnY).setPosition(x, y, z);

// ---- Signed distances. Negative is inside. They describe the sectioned castings, whose
// outlines are unions and cuts of simple shapes; `contour` turns the result into polygons. They
// are asked for many thousand points, and Math.sqrt is several times faster than Math.hypot.
export const disc = (x, y, cx, cy, r) => Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) - r;
export function box(x, y, x0, x1, y0, y1, r = 0) {
  const dx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r, dy = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
  return (dx > 0 && dy > 0 ? Math.sqrt(dx * dx + dy * dy) : Math.max(dx, dy)) - r;
}
// A thick line from a to b whose radius runs from ra to rb.
export function link(x, y, ax, ay, bx, by, ra, rb = ra) {
  const dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  const u = x - ax - dx * t, w = y - ay - dy * t;
  return Math.sqrt(u * u + w * w) - (ra + (rb - ra) * t);
}
// Union with a fillet of size k where the two shapes meet.
export function blend(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
}

// Marching squares: the outlines of the area where f(x, y) < 0, as [{ outer, holes }]. Where f is a
// distance, blocks of points that are far from any outline are not looked at one by one.
export function contour(f, [x0, x1], [y0, y1], step = 0.01, distance = true) {
  const nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step), row = nx + 1;
  const v = new Float32Array(row * (ny + 1)), B = 4;
  for (let b = 0; b <= ny; b += B) for (let a = 0; a <= nx; a += B) {
    const right = Math.min(nx, a + B - 1), top = Math.min(ny, b + B - 1);
    const middle = distance ? f(x0 + ((a + right) / 2) * step, y0 + ((b + top) / 2) * step) : 0, far = Math.abs(middle) > (Math.hypot(right - a, top - b) * 0.7 + 2) * step;
    for (let j = b; j <= top; j++) for (let i = a; i <= right; i++) v[j * row + i] = far ? middle : f(x0 + i * step, y0 + j * step) || 1e-9;
  }
  const points = new Map(), next = new Map();
  // Every crossing sits on one grid edge: even ids are horizontal edges, odd ones vertical.
  const cross = (i, j, up) => {
    const k = j * row + i, id = k * 2 + up;
    if (!points.has(id)) {
      const a = v[k], b = v[up ? k + row : k + 1], t = a / (a - b);
      points.set(id, [x0 + (i + (up ? 0 : t)) * step, y0 + (j + (up ? t : 0)) * step]);
    }
    return id;
  };
  // For each corner pattern, the segments to draw with the inside on the left.
  const cases = ['', 'BL', 'RB', 'RL', 'TR', 'BLTR', 'TB', 'TL', 'LT', 'BT', 'RBLT', 'RT', 'LR', 'BR', 'LB', ''];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * row + i, c = (v[k] < 0) + (v[k + 1] < 0) * 2 + (v[k + row + 1] < 0) * 4 + (v[k + row] < 0) * 8;
    if (c === 0 || c === 15) continue;
    const edge = { B: () => cross(i, j, 0), T: () => cross(i, j + 1, 0), L: () => cross(i, j, 1), R: () => cross(i + 1, j, 1) };
    for (let s = 0; s < cases[c].length; s += 2) next.set(edge[cases[c][s]](), edge[cases[c][s + 1]]());
  }
  const loops = [];
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    const loop = [];
    for (let id = start; next.has(id); ) {
      loop.push(points.get(id));
      const to = next.get(id);
      next.delete(id);
      id = to;
    }
    loops.push(thin(loop, step * 0.05));
  }
  const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const inside = ([x, y], l) => l.reduce((c, a, i) => { const b = l[(i + 1) % l.length]; return (a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
  const solid = loops.filter((l) => area(l) > step * step).map((outer) => ({ outer, holes: [] }));
  for (const l of loops) if (area(l) < -step * step) solid.find((s) => inside(l[0], s.outer))?.holes.push(l);
  return solid;
}

// Drops the points of a loop that lie on the line between their neighbours.
function thin(loop, eps) {
  const out = [];
  for (let i = 0; i < loop.length; i++) {
    const a = out.length ? out[out.length - 1] : loop[loop.length - 1], p = loop[i], b = loop[(i + 1) % loop.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    if (Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / l > eps) out.push(p);
  }
  return out.length > 2 ? out : loop;
}

// A skin over cross-sections, listed from front (+z) to back. Each is a rounded box
// { z, y, w, h, n }: n = 2 is an ellipse, larger n is squarer.
export function loft(sections, round = 64) {
  const pos = [], idx = [];
  sections.forEach(({ z, y, w, h, n }, k) => {
    for (let i = 0; i <= round; i++) {
      const a = (TAU * i) / round, c = Math.cos(a), s = Math.sin(a);
      pos.push(Math.sign(c) * Math.abs(c) ** (2 / n) * w, y + Math.sign(s) * Math.abs(s) ** (2 / n) * h, z);
    }
    if (k) for (let i = 0; i < round; i++) {
      const a = (k - 1) * (round + 1) + i, b = a + round + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The first and last points of a ring are the same place, so they share one normal.
  const m = g.attributes.normal;
  sections.forEach((_, k) => {
    const a = k * (round + 1), b = a + round, v = new THREE.Vector3(m.getX(a) + m.getX(b), m.getY(a) + m.getY(b), m.getZ(a) + m.getZ(b)).normalize();
    m.setXYZ(a, v.x, v.y, v.z);
    m.setXYZ(b, v.x, v.y, v.z);
  });
  return g;
}
