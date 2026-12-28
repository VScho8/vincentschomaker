// The flat six cut open through the crankshaft and seen from above: the lower half of the
// engine with all six bores. Cylinders 1 to 3 are the left bank, 4 to 6 the right one.
import * as THREE from 'three';
import * as E from './engine.js';
import { Bin, revolve, contour, split, face, disc, box, link, place } from './geometry.js';
import { Gas } from './gas.js';

const { BORE, DECK, THROW, DOME, pinAt, RIGHT, LEFT } = E, RAD = Math.PI / 180;
// `at` is the crank angle at which a cylinder fires: 1-6-2-4-3-5.
export const CYL = [
  { n: 1, side: -1, z: 0.98, at: 0 }, { n: 2, side: -1, z: -0.2, at: 240 }, { n: 3, side: -1, z: -1.38, at: 480 },
  { n: 4, side: 1, z: 1.18, at: 360 }, { n: 5, side: 1, z: 0, at: 600 }, { n: 6, side: 1, z: -1.18, at: 120 },
];
export const crown = (c, deg) => pinAt((deg - c.at) * RAD) + 0.36;

export function buildSection() {
  // The plane cuts nothing. It is there because the materials of the whole engine have one too, so
  // both engines can use the same shaders.
  const whole = E.mats, mats = E.materials([new THREE.Plane(new THREE.Vector3(0, -1, 0), 99)]), root = new THREE.Group(), bin = () => new Bin(mats);
  E.setMats(mats);
  mats.dark.side = THREE.DoubleSide;
  const half = { from: Math.PI, sweep: Math.PI, seg: 40 }, line = E.barrelLine(), b = bin();
  b.add('cast', E.trimmed(revolve(line, half), 1), { shade: (x, y, z) => 0.22 + 0.78 * Math.min(1, Math.max(0, (Math.hypot(y, z) - 0.512) / 0.113)) });
  b.add('bore', revolve([[DECK, BORE], [0.62, BORE]], { ...half, smooth: true }), { shade: (x, y) => 0.5 + (0.45 * Math.abs(y)) / BORE });
  for (const s of [1, -1]) {
    b.add('bone', face([...line.map(([x, r]) => [x, Math.min(r, E.SIDE) * s]), [DECK, (BORE + 0.02) * s], [0.62, (BORE + 0.02) * s], [0.62, 0.526 * s]], 0));
    b.add('steel', face([[0.62, BORE * s], [DECK, BORE * s], [DECK, (BORE + 0.02) * s], [0.62, (BORE + 0.02) * s]], 0.001), { shade: () => 0.5 });
  }
  const head = (x, y) => {
    let d = box(x, y, DECK, 2.5, -0.5, 0.5, 0.03);
    for (let i = 0; i < 8; i++) d = Math.min(d, box(x, y, 2.02 + i * 0.066, 2.043 + i * 0.066, -0.575, 0.575, 0.01));
    d = Math.min(d, box(x, y, 2.44, 2.52, -0.6, 0.6), box(x, y, 2.92, 2.98, -0.6, 0.6), box(x, y, 2.5, 2.95, 0.1, 0.16), box(x, y, 2.5, 2.95, -0.16, -0.1));
    d = Math.max(d, -disc(x, y, DOME.x, 0, DOME.r), -box(x, y, 2.18, 2.46, -0.06, 0.06), -box(x, y, 2.44, 3.1, -0.1, 0.1, 0.01));
    return Math.max(d, DECK - x);
  };
  for (const f of contour(head, [1.96, 3.05], [-0.62, 0.62], 0.01)) b.add('bone', face(f.outer, 0, f.holes));
  b.add('cast', revolve(Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * 1.062; return [DOME.x + DOME.r * Math.cos(a), DOME.r * Math.sin(a)]; }), { ...half, smooth: true }), { shade: (x) => 0.35 + 0.4 * Math.min(1, (2.25 - x) / 0.25) });
  b.add('dark', face([[2.5, -0.6], [2.95, -0.6], [2.95, 0.6], [2.5, 0.6]], -0.28), { shade: () => 0.5 });
  E.plug(b, [0, 0, 0]);
  const flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  for (const c of CYL) c.m = place(0, 0, c.z, c.side < 0 ? Math.PI : 0);
  b.into(root, CYL.map((c) => c.m.clone().multiply(flat)));

  // Lower half of the crankcase, with room for the barrels. Between the throws of the crank stand the
  // walls with the main bearings. They run at a slant, because the two banks are offset.
  const [z0, z1] = [-2.03, 1.83], BEARINGS = [0.49, -0.69], wall = (x, z) => {
    let d = Math.max(box(x, z, -0.86, 0.86, z0, z1, 0.12), -box(x, z, -0.74, 0.74, z0 + 0.12, z1 - 0.12, 0.06));
    for (const w of BEARINGS) d = Math.min(d, link(x, z, -0.8, w - 0.1, 0.8, w + 0.1, 0.042), box(x, z, -0.3, 0.3, w - 0.1, w + 0.1, 0.03));
    for (const c of CYL) d = Math.max(d, -box(x, z, c.side < 0 ? -1.2 : 0.4, c.side < 0 ? -0.4 : 1.2, c.z - 0.532, c.z + 0.532));
    return Math.max(d, -box(x, z, -0.19, 0.19, -3, 3));
  }, cc = bin();
  // Drawn lying down: what runs along the engine is y here, and turned round.
  const slab = (x0, x1, z0, z1) => [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]];
  for (const { outer, holes } of contour((x, y) => wall(x, -y), [-1, 1], [-2, 2.2], 0.014)) { const s = split(outer, -0.72, 0, holes); cc.add('bone', s.ends).add('cast', s.sides, { shade: () => 0.5 }); }
  for (const [a, b] of [...BEARINGS.map((w) => [w - 0.1, w + 0.1]), [z0, z0 + 0.12], [z1 - 0.12, z1]]) for (const x of [-0.19, 0.168]) cc.add('bright', face(slab(x, x + 0.022, a, b), 0.001), { shade: () => [0.85, 0.62, 0.36] });
  cc.add('dark', face(slab(-0.8, 0.8, z0 + 0.06, z1 - 0.06), -0.72), { shade: () => 0.6 });
  cc.into(root, [flat]);

  // Crank throws turn as one; pistons and rods follow the pins.
  const spin = new THREE.Group(), cr = bin();
  for (const c of CYL) if (c.side > 0) E.crankThrow(cr, c.z, c.at * RAD);
  for (const [a, b] of [[-2.3, -1.56], [-1.01, -0.38], [0.17, 0.8], [1.35, 2.2]]) cr.add('bright', revolve([[a, 0], [a, 0.165], [b, 0.165], [b, 0]], { seg: 36 }).rotateY(-Math.PI / 2));
  cr.into(spin);
  root.add(spin);
  const slots = CYL.map(() => new THREE.Matrix4()), pistons = E.piston().into(root, slots), rods = E.rod().into(root, slots);
  E.setMats(whole);
  const m = new THREE.Matrix4(), turnY = new THREE.Matrix4().makeRotationY(Math.PI);

  // One sheet of gas for every cylinder.
  const lay = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.012, 0), gases = CYL.map((c) => new Gas(root, c.m.clone().multiply(lay)));

  return {
    root,
    turn(deg) {
      spin.rotation.z = -deg * RAD;
      CYL.forEach((c, i) => {
        const r = (deg - c.at) * RAD, x = pinAt(r), px = THROW * Math.cos(r), py = -THROW * Math.sin(r) * c.side;
        m.makeTranslation(x, 0, c.side * c.z); if (c.side < 0) m.premultiply(turnY); for (const p of pistons) p.setMatrixAt(i, m);
        m.makeRotationZ(Math.atan2(-py, x - px)).setPosition(px, py, c.side * c.z); if (c.side < 0) m.premultiply(turnY); for (const p of rods) p.setMatrixAt(i, m);
      });
      for (const p of [...pistons, ...rods]) p.instanceMatrix.needsUpdate = true;
    },
    // Chamber of cylinder c on the cut plane: two corners in world space.
    chamber(c, deg) { const x = crown(c, deg) + 0.05; return [new THREE.Vector3(c.side * x, 0.02, c.z - BORE + 0.03), new THREE.Vector3(c.side * Math.max(x + 0.02, 2.1), 0.02, c.z + BORE - 0.03)]; },
    // `states` says for each of the six cylinders what its gas is doing.
    burn(states, deg, time) { CYL.forEach((c, i) => gases[i].set(states[i], crown(c, deg), time)); },
  };
}
