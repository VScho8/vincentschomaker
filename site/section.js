// The flat six cut open through the crankshaft and seen from above: the lower half of the
// engine with all six bores. Cylinders 1 to 3 are the left bank, 4 to 6 the right one.
import * as THREE from 'three';
import * as E from './engine.js';
import { Bin, bar, revolve, contour, split, face, disc, box, link, place } from './geometry.js';

const { BORE, DECK, THROW, DOME, pinAt, RIGHT, LEFT } = E, RAD = Math.PI / 180;
// `at` is the crank angle at which a cylinder fires: 1-6-2-4-3-5.
export const CYL = [
  { n: 1, side: -1, z: 0.98, at: 0 }, { n: 2, side: -1, z: -0.2, at: 240 }, { n: 3, side: -1, z: -1.38, at: 480 },
  { n: 4, side: 1, z: 1.18, at: 360 }, { n: 5, side: 1, z: 0, at: 600 }, { n: 6, side: 1, z: -1.18, at: 120 },
];
export const crown = (c, deg) => pinAt((deg - c.at) * RAD) + 0.36;

export function buildSection() {
  const whole = E.mats, mats = E.materials(), root = new THREE.Group(), bin = () => new Bin(mats);
  E.setMats(mats);
  mats.dark.side = THREE.DoubleSide;
  const half = { from: Math.PI, sweep: Math.PI, seg: 40 }, line = E.barrelLine(), b = bin();
  b.add('cast', revolve(line, half), { shade: (x, y, z) => 0.22 + 0.78 * Math.min(1, Math.max(0, (Math.hypot(y, z) - 0.512) / 0.113)) });
  b.add('bore', revolve([[DECK, BORE], [0.62, BORE]], { ...half, smooth: true }), { shade: (x, y) => 0.5 + (0.45 * Math.abs(y)) / BORE });
  for (const s of [1, -1]) {
    b.add('bone', face([...line.map(([x, r]) => [x, r * s]), [DECK, (BORE + 0.02) * s], [0.62, (BORE + 0.02) * s], [0.62, 0.526 * s]], 0));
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

  // Lower half of the crankcase.
  const [z0, z1] = [-2.03, 1.83], wall = (x, z) => {
    let d = Math.max(box(x, z, -0.86, 0.86, z0, z1, 0.12), -box(x, z, -0.74, 0.74, z0 + 0.12, z1 - 0.12, 0.06));
    for (const w of [1.78, 0.45, -0.75, -1.96]) d = Math.min(d, box(x, z, -0.8, 0.8, w - 0.05, w + 0.05, 0.01));
    for (const c of CYL) d = Math.max(d, -box(x, z, c.side < 0 ? -1.2 : 0.4, c.side < 0 ? -0.4 : 1.2, c.z - 0.49, c.z + 0.49));
    return Math.max(d, -box(x, z, -0.19, 0.19, -3, 3));
  }, cc = bin();
  for (const { outer, holes } of contour(wall, [-1, 1], [-2.2, 2], 0.014)) { const s = split(outer, -0.5, 0, holes); cc.add('bone', s.ends).add('cast', s.sides, { shade: () => 0.5 }); }
  cc.add('dark', face([[-0.86, z0], [0.86, z0], [0.86, z1], [-0.86, z1]], -0.72), { shade: () => 0.6 });
  cc.into(root, [new THREE.Matrix4().makeRotationX(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(1, 1, -1))]);

  // Crank throws turn as one; pistons and rods follow the pins.
  const spin = new THREE.Group(), cr = bin();
  for (const c of CYL) {
    const r = -c.at * RAD, px = THROW * Math.cos(r) * c.side, py = -THROW * Math.sin(r);
    cr.add('bright', revolve([[-0.1, 0], [-0.1, 0.155], [0.1, 0.155], [0.1, 0]], { seg: 28 }).rotateY(-Math.PI / 2), { at: [px, py, c.z] });
    for (const s of [-1, 1]) contour((x, y) => link(x, y, px, py, -px * 0.7, -py * 0.7, 0.2, 0.34), [-0.8, 0.8], [-0.8, 0.8], 0.025).forEach(({ outer }) => cr.add('steel', bar(outer, -0.035, 0.035, { bevel: 0.01 }), { at: [0, 0, c.z + s * 0.15] }));
  }
  cr.add('bright', revolve([[-2.3, 0], [-2.3, 0.16], [2.2, 0.16], [2.2, 0]], { seg: 36 }).rotateY(-Math.PI / 2));
  cr.into(spin);
  root.add(spin);
  const slots = CYL.map(() => new THREE.Matrix4()), pistons = E.piston().into(root, slots), rods = E.rod().into(root, slots);
  E.setMats(whole);
  const m = new THREE.Matrix4(), turnY = new THREE.Matrix4().makeRotationY(Math.PI);

  // A sheet of burning gas for whichever cylinder is firing.
  const fire = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 24, 16), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { heat: { value: 0 }, time: { value: 0 }, span: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 v; uniform float heat, time; uniform vec2 span;
      void main() { vec2 p = vec2(mix(span.x, span.y, v.x), (v.y - 0.5) * ${(BORE * 2).toFixed(4)}); float inside = p.x < ${DECK.toFixed(3)} ? 1.0 : smoothstep(0.0, 0.02, ${DOME.r.toFixed(4)} - length(p - vec2(${DOME.x.toFixed(4)}, 0.0)));
        float n = 0.5 + 0.5 * sin(v.x * 9.0 - time * 7.0 + sin(v.y * 8.0 + time * 5.0) * 1.7); float hot = clamp(0.4 + 0.6 * v.x + 0.25 * n - 0.3 * abs(v.y - 0.5), 0.0, 1.0);
        gl_FragColor = vec4(mix(vec3(0.55, 0.07, 0.02), vec3(1.0, 0.62 * hot + 0.2, 0.2 * hot), hot), heat * inside); }`,
  }));
  fire.matrixAutoUpdate = false;
  const lamp = new THREE.PointLight('#ff5a14', 0, 2.6, 1.8);
  root.add(fire, lamp);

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
    burn(c, deg, heat, time) {
      fire.visible = heat > 0.01; lamp.intensity = heat * 5;
      if (!fire.visible) return;
      const x0 = crown(c, deg) + 0.01, x1 = 2.23;
      fire.material.uniforms.span.value.set(x0, x1); fire.material.uniforms.heat.value = heat; fire.material.uniforms.time.value = time;
      fire.matrix.makeScale(x1 - x0, (BORE - 0.01) * 2, 1).premultiply(flat).setPosition((x0 + x1) / 2, 0.012, 0).premultiply(c.m);
      lamp.position.set(c.side * 1.8, 0.7, c.z);
    },
  };
}
