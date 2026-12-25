// Six-axis arms. Every arm in the plant shares five meshes; each one is posed by solving its joints from where the tool should be.
import * as THREE from 'three';
import { Build, C, METAL, SHINE, box, cyl, pipe, slab, link, hose, warp, toy } from './toy.js';
import { clamp, damp } from './shared/kit.js';

const L1 = 3, L2 = 2.9, S = { r: 0.38, y: 1.75 }, HAND = 0.62;

function pieces() {
  const paint = C.red, dark = C.charcoal, b = new Build(), out = {};

  // Foot: bolted plate and collar.
  b.box(dark, 0, 0, 0, 2.1, 0.16, 2.1, { r: 0.06 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.post(C.steel, x * 0.86, 0.15, z * 0.86, 0.11, 0.09, { seg: 6, ...METAL });
  b.add(cyl(0.92, 0.5, { top: 0.78, seg: 28, b: 0.06 }), paint, 0, 0.4, 0);
  b.box(dark, -1.0, 0.16, 0, 0.42, 0.42, 0.62, { r: 0.06 });
  out.foot = b.geometry();

  // Turret with two cheeks that hold the upper arm.
  b.post(dark, 0, 0.64, 0, 0.8, 0.12, { seg: 28 });
  b.post(paint, 0, 0.74, 0, 0.84, 0.42, { seg: 28, b: 0.08 });
  for (const s of [-1, 1]) b.add(slab([[-0.62, 1.0, 0.1], [0.9, 1.0, 0.12], [0.86, 1.95, 0.4], [0.38, 2.24, 0.5], [-0.12, 1.95, 0.4]], 0.24, { bevel: 0.06 }), paint, 0, 0, s * 0.5);
  b.box(paint, -0.1, 1.0, 0, 0.9, 0.42, 0.9, { r: 0.08 });
  b.barZ(dark, S.r, S.y, 0, 0.36, 1.44, { seg: 22, b: 0.05 });
  b.barZ(C.steel, S.r, S.y, 0, 0.17, 1.52, { seg: 14, ...METAL });
  b.barZ(dark, S.r - 0.02, S.y, -0.95, 0.27, 0.62, { seg: 18 }); // motor
  b.box(dark, -0.62, 1.08, 0, 0.5, 0.5, 0.56, { r: 0.09 });
  b.add(hose([[-0.8, 1.45, 0.16], [-0.95, 1.9, 0.16], [-0.6, 2.3, 0.16], [-0.12, 2.2, 0.16]], 0.055, { seg: 14 }), C.rubber, 0, 0, 0);
  out.turret = b.geometry();

  // Upper arm, standing along +y from the shoulder.
  b.add(link(L1, 0.5, 0.42, 0.56, { bevel: 0.09 }), paint);
  b.add(link(L1 * 0.52, 0.2, 0.17, 0.62, { bevel: 0.03, seg: 7 }), dark, 0, L1 * 0.24, 0);
  b.barZ(dark, 0, L1, 0, 0.3, 0.94, { seg: 20, b: 0.05 });
  b.barZ(C.steel, 0, L1, 0, 0.15, 1.02, { seg: 14, ...METAL });
  b.add(hose([[-0.52, 0.45, 0.1], [-0.72, 1.1, 0.1], [-0.68, 2.0, 0.1], [-0.42, 2.75, 0.1]], 0.055, { seg: 14 }), C.rubber);
  for (const y of [0.75, 1.9]) b.add(pipe(0.12, 0.05, 0.1, { seg: 10 }), C.steel, -0.6, y, 0.1, METAL);
  out.upper = b.geometry();

  // Forearm along +x from the elbow, with the wrist drive on its back.
  for (const s of [-1, 1]) b.add(slab([[-0.42, -0.36, 0.2], [0.55, -0.34, 0.14], [0.55, 0.36, 0.14], [-0.42, 0.4, 0.2]], 0.17, { bevel: 0.05 }), paint, 0, 0.02, s * 0.375);
  b.add(box(0.5, 0.66, 0.6, 0.1), paint, 0.42, 0.02, 0);
  b.barX(dark, -0.62, 0.1, 0, 0.24, 0.5, { seg: 18 });
  b.barX(dark, 0.8, 0.02, 0, 0.33, 0.16, { seg: 22 });
  b.add(cyl(0.3, 1.5, { top: 0.23, seg: 22, b: 0.05 }), paint, 1.6, 0.02, 0, { rz: -Math.PI / 2 });
  b.barX(C.white, 1.5, 0.02, 0, 0.285, 0.12, { seg: 22 });
  for (const s of [-1, 1]) b.add(slab([[2.2, -0.2, 0.08], [2.72, -0.2, 0.16], [3.1, 0, 0.2], [2.72, 0.22, 0.16], [2.2, 0.22, 0.08]], 0.1, { bevel: 0.03 }), paint, 0, 0, s * 0.21);
  b.barZ(dark, L2, 0, 0, 0.17, 0.6, { seg: 16 });
  b.add(hose([[-0.35, 0.42, 0.12], [0.3, 0.68, 0.12], [1.2, 0.6, 0.12], [2.1, 0.42, 0.12], [2.55, 0.3, 0.08]], 0.05, { seg: 16 }), C.rubber);
  out.fore = b.geometry();

  // Wrist and flange along +x.
  b.add(box(0.4, 0.34, 0.3, 0.09), dark, 0.05, 0, 0);
  b.barX(paint, 0.33, 0, 0, 0.21, 0.2, { seg: 20 });
  b.barX(C.steel, 0.5, 0, 0, 0.2, 0.12, { seg: 20, ...METAL });
  out.hand = b.geometry();
  return out;
}

const ORDER = ['foot', 'turret', 'upper', 'fore', 'hand'];
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

export class Fleet {
  constructor(scene, max = 14) {
    const g = pieces();
    this.arms = [];
    this.meshes = ORDER.map((k) => { const m = new THREE.InstancedMesh(g[k], toy(), max); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
  }
  add(o) { const a = new Arm(o); this.arms.push(a); return a; }
  // Only arms near the camera are drawn.
  draw(x, reach) {
    let n = 0;
    for (const a of this.arms) {
      const near = Math.abs(a.x - x) < reach; a.near = near;
      if (a.tool) a.tool.visible = near && !a.hidden;
      if (!near || a.hidden) continue;
      a.solve();
      for (let i = 0; i < 5; i++) a.frames[i].toArray(this.meshes[i].instanceMatrix.array, n * 16);
      n++;
    }
    for (const m of this.meshes) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; }
  }
}

const T = new THREE.Matrix4(), R = new THREE.Matrix4();

export class Arm {
  constructor({ x = 0, y = 0, z = 0, scale = 1, face = 0, tool = null, reach = 0.4 }) {
    Object.assign(this, { x, y, z, scale, face, tool, reach });
    // tip: where the tool end is now; goal: where it should go. lean: angle of the tool in the arm's plane, straight down by default.
    this.tip = new THREE.Vector3(x + 3 * scale, y + 3 * scale, z); this.goal = this.tip.clone(); this.lean = -Math.PI / 2; this.leanGoal = this.lean; this.spin = 0;
    this.frames = ORDER.map(() => new THREE.Matrix4());
    if (tool) tool.matrixAutoUpdate = false;
  }
  to(x, y, z, lean = -Math.PI / 2) { this.goal.set(x, y, z); this.leanGoal = lean; return this; }
  move(dt, speed = 5) {
    this.tip.x = damp(this.tip.x, this.goal.x, speed, dt); this.tip.y = damp(this.tip.y, this.goal.y, speed, dt); this.tip.z = damp(this.tip.z, this.goal.z, speed, dt);
    this.lean = damp(this.lean, this.leanGoal, speed, dt);
  }
  jump() { this.tip.copy(this.goal); this.lean = this.leanGoal; }

  solve() {
    const k = 1 / this.scale, dx = (this.tip.x - this.x) * k, dy = (this.tip.y - this.y) * k, dz = (this.tip.z - this.z) * k;
    const yaw = Math.atan2(-dz, dx), r = Math.hypot(dx, dz), t = this.lean, tool = HAND + this.reach;
    // Wrist centre: step back from the tip along the tool.
    let wr = r - Math.cos(t) * tool - S.r, wy = dy - Math.sin(t) * tool - S.y;
    let d = Math.hypot(wr, wy); const far = L1 + L2 - 0.02;
    if (d > far) { wr *= far / d; wy *= far / d; d = far; }
    d = Math.max(d, 0.9);
    const lift = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const a = Math.atan2(wy, wr) + lift, ex = Math.cos(a) * L1, ey = Math.sin(a) * L1, b = Math.atan2(wy - ey, wr - ex);
    const f = this.frames;
    f[0].makeRotationY(this.face).setPosition(this.x, this.y, this.z).scale(this.v(this.scale));
    f[1].makeRotationY(yaw).setPosition(this.x, this.y, this.z).scale(this.v(this.scale));
    f[2].copy(f[1]).multiply(T.makeTranslation(S.r, S.y, 0)).multiply(R.makeRotationZ(a - Math.PI / 2));
    f[3].copy(f[2]).multiply(T.makeTranslation(0, L1, 0)).multiply(R.makeRotationZ(b - a + Math.PI / 2));
    f[4].copy(f[3]).multiply(T.makeTranslation(L2, 0, 0)).multiply(R.makeRotationZ(t - b)).multiply(R.makeRotationX(this.spin));
    if (this.tool) this.tool.matrix.copy(f[4]).multiply(T.makeTranslation(HAND - 0.06, 0, 0));
  }
  v(s) { return (this._v ||= new THREE.Vector3()).setScalar(s); }
}
export { X, Y, Z };

// Two-finger gripper along +x; returns a group with .open(0..1).
export function gripper() {
  const g = new THREE.Group(), b = new Build();
  b.barX(C.charcoal, 0.1, 0, 0, 0.17, 0.2, { seg: 16 });
  b.add(box(0.16, 0.24, 0.74, 0.04), C.charcoal, 0.26, 0, 0);
  g.add(b.mesh());
  const jaw = (s) => { b.add(box(0.44, 0.2, 0.09, 0.03), C.white, 0.54, 0, 0).add(box(0.14, 0.22, 0.05, 0.015), C.rubber, 0.68, 0, -s * 0.05); const m = b.mesh(); g.add(m); return m; };
  const a = jaw(1), c = jaw(-1);
  g.open = (v) => { a.position.z = 0.09 + v * 0.24; c.position.z = -0.09 - v * 0.24; };
  g.open(1);
  return g;
}

// Suction plate for flat parts and boards.
export function sucker(w = 0.8, d = 0.8) {
  const g = new THREE.Group(), b = new Build();
  b.barX(C.charcoal, 0.12, 0, 0, 0.12, 0.24, { seg: 14 });
  b.add(box(0.1, w, d, 0.04), C.steel, 0.28, 0, 0, METAL);
  for (const y of [-1, 1]) for (const z of [-1, 1]) b.add(cyl(0.12, 0.1, { top: 0.06, seg: 12 }), C.rubber, 0.38, y * w * 0.36, z * d * 0.36, { rz: Math.PI / 2 });
  g.add(b.mesh());
  return g;
}
