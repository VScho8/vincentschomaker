// What the plant of the Ingenics scene builds, and who builds it: a coupe that no maker has ever made,
// scale figures as architects put them into their models, and robot arms.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cyl, lathe, ball } from './toy.js';
import { clamp, smooth } from './kit.js';

const plain = (g) => { g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n); g.clearGroups(); return g; };
export const join = (list) => mergeGeometries(list.map(plain));
export const B = (w, h, d, x = 0, y = 0, z = 0, r = 0.03) => box(w, h, d, Math.min(r, w * 0.45, h * 0.45, d * 0.45)).translate(x, y, z);
export const C = (r, h, x = 0, y = 0, z = 0, turn, seg = 16) => { const g = cyl(r, h, { seg, b: Math.min(0.02, r * 0.3) }); if (turn === 'x') g.rotateZ(Math.PI / 2); if (turn === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z); };

// An outline in the x-y plane with a width along z. `fit` narrows it at any point.
function hull(shape, width, bevel, fit) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 9 }).translate(0, 0, -width / 2 + bevel), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * fit(p.getX(i), p.getY(i)));
  g.deleteAttribute('uv');
  // The sides are nearly flat but made of long triangles, so their shading comes from the shape and not from these.
  const flat = Array.from({ length: p.count }, (_, i) => Math.sign(Math.round(g.attributes.normal.getZ(i)))), out = toCreasedNormals(g, 0.6), q = out.attributes.position, n = out.attributes.normal, v = new THREE.Vector3(), e = 0.02;
  flat.forEach((side, i) => { if (!side || Math.abs(n.getZ(i)) < 0.8) return; const x = q.getX(i), y = q.getY(i), w = width / 2; v.set((-w * (fit(x + e, y) - fit(x - e, y))) / (2 * e), (-w * (fit(x, y + e) - fit(x, y - e))) / (2 * e), side).normalize(); n.setXYZ(i, v.x, v.y, v.z); });
  return out;
}

// The coupe is 4.4 long and points along x; y = 0 is the road. `cabin` goes on top of the body in one piece.
export const AXLES = [1.36, -1.3], TYRE = 0.34, TRACK = 0.79;
export function coupe() {
  const s = new THREE.Shape(), R = 0.42, V = (x, y) => new THREE.Vector3(x, y, 0);
  s.moveTo(-2.1, 0.32); s.lineTo(AXLES[1] - R, 0.25); s.absarc(AXLES[1], 0.33, R, Math.PI + 0.18, -0.18, true); s.lineTo(AXLES[0] - R, 0.23); s.absarc(AXLES[0], 0.33, R, Math.PI + 0.18, -0.18, true); s.lineTo(2.08, 0.28);
  s.quadraticCurveTo(2.24, 0.36, 2.2, 0.55); s.bezierCurveTo(2.1, 0.76, 1.6, 0.85, 0.95, 0.9); s.lineTo(-1.3, 0.96); s.bezierCurveTo(-1.8, 0.95, -2.14, 0.88, -2.2, 0.7); s.quadraticCurveTo(-2.24, 0.45, -2.1, 0.32);
  const body = hull(s, 1.86, 0.09, (x, y) => (1 - 0.13 * (Math.abs(x) / 2.2) ** 5) * (1 - 0.1 * smooth(0.55, 1, y)));
  const line = new THREE.CurvePath(); line.add(new THREE.CubicBezierCurve3(V(1.02, 0.86), V(0.7, 1.05), V(0.42, 1.27), V(-0.1, 1.29))); line.add(new THREE.CubicBezierCurve3(V(-0.1, 1.29), V(-0.8, 1.32), V(-1.4, 1.16), V(-1.95, 0.9)));
  const pts = line.getPoints(9).filter((v, i, a) => !i || v.distanceTo(a[i - 1]) > 1e-4), taper = (x, y) => 1 - 0.34 * clamp((y - 0.88) / 0.44), skin = pts.filter((v) => v.x < 0.34);
  return {
    body, glass: hull(new THREE.Shape(pts.map((v) => new THREE.Vector2(v.x, v.y))), 1.56, 0.05, taper),
    roof: hull(new THREE.Shape([...skin.map((v) => new THREE.Vector2(v.x, v.y + 0.022)), ...skin.slice().reverse().map((v) => new THREE.Vector2(v.x, v.y - 0.03))]), 1.5, 0.012, taper),
    tyre: C(TYRE, 0.23, 0, 0, 0, 'z', 26), rim: C(0.215, 0.235, 0, 0, 0, 'z', 20),
    lamps: join([-1, 1].flatMap((q) => [ball(0.105, 10).scale(1.1, 0.75, 1.15).translate(1.93, 0.66, q * 0.62), B(0.05, 0.05, 0.5, -2.185, 0.74, q * 0.42, 0.02)])),
    pan: join([B(3.9, 0.09, 1.5, 0, 0.3, 0, 0.03), B(3.7, 0.12, 0.12, 0, 0.36, 0.62), B(3.7, 0.12, 0.12, 0, 0.36, -0.62), B(0.12, 0.1, 1.5, AXLES[0], TYRE, 0), B(0.12, 0.1, 1.5, AXLES[1], TYRE, 0)]),
    // The engine at the back, two seats and a tank, on a frame of their own.
    guts: join([B(0.75, 0.4, 0.7, -1.5, 0.59, 0, 0.06), B(3.2, 0.05, 0.3, -0.1, 0.4, 0, 0.02), ...[-0.36, 0.36].flatMap((z) => [B(0.5, 0.14, 0.46, 0.1, 0.46, z, 0.05), B(0.14, 0.3, 0.44, -0.2, 0.62, z, 0.05)]), B(0.5, 0.2, 1.0, 1.4, 0.5, 0, 0.05)]),
  };
}

// 1.78 tall, standing with a little weight on one leg.
export const figure = () => {
  const limb = (r0, r1, l, x, y, z, side, front = 0) => lathe([[0.001, -l], [r0 * 0.8, -l], [r0, -l + 0.03], [r1, -0.05], [r1 * 0.7, 0], [0.001, 0.01]], 8).rotateZ(side).rotateX(front).translate(x, y, z);
  return join([
    limb(0.045, 0.085, 0.9, 0.075, 0.92, 0, 0.03), limb(0.045, 0.085, 0.9, -0.075, 0.92, 0, -0.07, -0.04), B(0.09, 0.06, 0.24, 0.1, 0.03, 0.04, 0.025), B(0.09, 0.06, 0.24, -0.135, 0.03, 0.08, 0.025),
    lathe([[0.001, 0.8], [0.15, 0.82], [0.165, 0.92], [0.145, 1.08], [0.185, 1.32], [0.19, 1.4], [0.12, 1.48], [0.055, 1.52], [0.05, 1.6], [0.001, 1.6]], 12).scale(1, 1, 0.62),
    limb(0.035, 0.055, 0.62, 0.2, 1.42, 0, 0.1, -0.12), limb(0.035, 0.05, 0.32, -0.2, 1.42, 0, -0.12, 0.1), limb(0.032, 0.042, 0.3, -0.238, 1.12, -0.03, 0.25, -1.45), ball(0.105, 10).scale(0.88, 1.15, 1).translate(0, 1.66, 0.01),
  ]);
};

// Robot arms with two links, all drawn at once. An arm stands at a frame whose x axis is the way it looks.
const LOWER = 1.15, UPPER = 1.1, SHOULDER = 0.55, UP = new THREE.Vector3(0, 1, 0), OUT = new THREE.Vector3(0, 0, 1);
export const TIP = 0.3;                                   // how far the end of the tool is from the wrist
export class Arms {
  constructor(parent, n, size, white, dark) {
    const part = (g, m) => { const o = new THREE.InstancedMesh(g.scale(size, size, size), m, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; parent.add(o); return o; };
    this.size = size;
    this.foot = part(C(0.34, 0.16, 0, 0.08, 0, null, 22), dark);
    this.column = part(join([C(0.25, 0.36, 0, 0.32, 0, null, 18), C(0.2, 0.44, 0, SHOULDER, 0, 'z', 18)]), white);
    this.lower = part(join([B(LOWER, 0.24, 0.2, LOWER / 2, 0, 0, 0.09), C(0.17, 0.36, LOWER, 0, 0, 'z', 18)]), white);
    this.upper = part(B(1, 0.18, 0.17, 0.5, 0, 0, 0.07), white);
    this.tool = part(join([C(0.09, 0.3, 0, -0.1, 0, null, 12), B(0.3, 0.06, 0.3, 0, -0.27, 0, 0.02)]), dark);
    this.m = new THREE.Matrix4(); this.q = new THREE.Matrix4(); this.v = new THREE.Vector3();
  }
  // Puts the wrist of arm i at a distance x and a height y, `yaw` away from where the arm looks. `tilt` is 0
  // for a tool that points down and a quarter turn for one that points forwards.
  pose(i, frame, yaw, x, y, tilt = 0) {
    const { m, q, size } = this, L = LOWER * size, U = UPPER * size, h = y - SHOULDER * size, d = clamp(Math.hypot(x, h), 0.2 * size, (L + U) * 0.998), up = Math.atan2(h, x);
    const a = up + Math.acos(clamp((L * L + d * d - U * U) / (2 * L * d), -1, 1)), b = Math.acos(clamp((L * L + U * U - d * d) / (2 * L * U), -1, 1)) - Math.PI;
    this.foot.setMatrixAt(i, frame); m.copy(frame).multiply(q.makeRotationAxis(UP, yaw)); this.column.setMatrixAt(i, m);
    m.multiply(q.makeRotationAxis(OUT, a).setPosition(0, SHOULDER * size, 0)); this.lower.setMatrixAt(i, m);
    m.multiply(q.makeRotationAxis(OUT, b).setPosition(L, 0, 0)); this.upper.setMatrixAt(i, m);
    m.multiply(q.makeRotationAxis(OUT, tilt - a - b).setPosition(U, 0, 0)); this.tool.setMatrixAt(i, m);
  }
  done() { for (const o of [this.foot, this.column, this.lower, this.upper, this.tool]) o.instanceMatrix.needsUpdate = true; }
}
