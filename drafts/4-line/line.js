// The production line itself: one roller conveyor from the first letter to the last gate.
// Only the stretch in front of the camera exists; it is re-dealt as the camera travels.
import * as THREE from 'three';
import { Build, C, METAL, box, cyl, toy, roll } from './toy.js';

export const DECK = 1.02;            // height the pallet slides on
const PITCH = 0.5, BAY = 5;

export class Line {
  constructor(scene, floor, from, to) {
    Object.assign(this, { from, to });
    const b = new Build();
    // Side frames run the whole length.
    const len = to - from, mid = (from + to) / 2;
    for (const s of [-1, 1]) {
      b.box(C.white, mid, 0.7, s * 1.42, len, 0.44, 0.2, { r: 0.05 });
      b.box(C.blue, mid, 0.8, s * 1.53, len, 0.13, 0.05, { r: 0.02 });
      b.box(C.charcoal, mid, 1.14, s * 1.42, len, 0.05, 0.12, { r: 0.02 });
    }
    b.box(C.charcoal, mid, 0.56, 0, len, 0.06, 2.6, { r: 0.02 }); // drip tray, so the floor does not show through
    this.rails = b.mesh(); this.rails.frustumCulled = false; scene.add(this.rails);

    // One roller: steel tube with two rubber sleeves and a painted mark, so you can see it turn.
    const r = 0.17;
    b.barZ(C.steel, 0, 0, 0, r, 2.62, { seg: 12, b: 0.02, ...METAL });
    for (const s of [-1, 1]) b.barZ(C.rubber, 0, 0, s * 0.78, r + 0.012, 0.34, { seg: 12, b: 0.01 });
    for (const a of [0, Math.PI]) b.add(box(0.05, 0.03, 2.5, 0.01), C.blue, Math.cos(a) * r, Math.sin(a) * r, 0, { rz: a - Math.PI / 2 });
    this.rollers = new THREE.InstancedMesh(b.geometry(), toy({ spin: true }), 240);
    this.rollers.receiveShadow = true; this.rollers.castShadow = false;

    // One bay of the understructure: legs, feet, cross tie, a sensor and a drive now and then.
    for (const s of [-1, 1]) {
      b.box(C.charcoal, 0, 0.06, s * 1.36, 0.26, 0.68, 0.26, { r: 0.04 }); b.box(C.steel, 0, 0, s * 1.36, 0.56, 0.08, 0.56, { r: 0.03, ...METAL });
      b.box(C.charcoal, 0, 0.72, s * 1.56, 0.34, 0.4, 0.1, { r: 0.03 });
      for (const x of [-0.08, 0.08]) b.barZ(C.steel, x, 0.84, s * 1.62, 0.035, 0.05, { seg: 6, b: 0.01, ...METAL });
    }
    b.box(C.charcoal, 0, 0.26, 0, 0.14, 0.14, 2.6, { r: 0.03 });
    b.box(C.charcoal, 2.5, 1.18, 1.44, 0.16, 0.3, 0.12, { r: 0.03 }).box(C.lamp, 2.5, 1.36, 1.38, 0.08, 0.08, 0.06, { r: 0.02, glow: 0.9 });
    b.barZ(C.blue, 1.2, 0.42, 1.0, 0.2, 0.7, { seg: 16 }).box(C.charcoal, 1.2, 0.36, 0.55, 0.3, 0.26, 0.24, { r: 0.04 });
    this.bays = new THREE.InstancedMesh(b.geometry(), toy(), 30);
    this.bays.castShadow = this.bays.receiveShadow = true;
    for (const m of [this.rollers, this.bays]) { m.frustumCulled = false; scene.add(m); }

    floor.blob(mid, 0, len, 2.5, { soft: 0.9, dark: 0.62 });
    this.at = new THREE.Matrix4();
  }

  // Deals rollers and bays around x, half a view to each side.
  follow(x, half) {
    const deal = (mesh, pitch, y) => {
      const a = Math.max(Math.ceil(this.from / pitch), Math.floor((x - half) / pitch)), b = Math.min(Math.floor(this.to / pitch), Math.ceil((x + half) / pitch));
      const key = a * 4096 + b; if (mesh.userData.key === key) return; mesh.userData.key = key;
      let n = 0;
      for (let i = a; i <= b && n < mesh.instanceMatrix.count; i++) mesh.setMatrixAt(n++, this.at.makeTranslation(i * pitch, y, 0));
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
    };
    deal(this.rollers, PITCH, DECK - 0.17); deal(this.bays, BAY, 0);
  }
  turn(distance) { roll.value -= distance / 0.17; }
}

// The carrier the car rides on.
export function pallet() {
  const b = new Build();
  b.box(C.charcoal, 0, 0, 0, 3.9, 0.12, 2.3, { r: 0.05 });
  b.box(C.white, 0, 0.12, 0, 3.7, 0.12, 2.14, { r: 0.05 });
  b.box(C.blue, 0, 0.235, 0, 3.1, 0.02, 0.62, { r: 0.008 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) { b.post(C.steel, x * 1.7, 0.22, z * 0.92, 0.07, 0.16, { seg: 10, ...METAL }); b.box(C.red, x * 1.7, 0.2, z * 0.92, 0.26, 0.06, 0.26, { r: 0.02 }); }
  const m = b.mesh();
  m.userData.top = 0.24;
  return m;
}
