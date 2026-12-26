// Cylinder 6, the Bionic Wrench. It comes apart, then goes back together the way one person
// does it: inner plates, outer plates and spacers, six jaws, spring, with a flip in between.
import * as THREE from 'three';
import { bar, contour, rounded, pipe, disc, link, blend } from '../geometry.js';
import { box, cyl } from '../toy.js';
import { lerp, inv, clamp, smooth } from '../kit.js';
import { stage, paint, solid, drawn, join } from './stage.js';

const SIX = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3), HOLES = [[0.7, -2.1], [0.84, -3.1]];
const handle = (x, y, s, grow = 0) => blend(disc(x, y, 0, 0, 1.02 + grow), link(x, y, s * 0.46, -0.7, s * 0.88, -3.4, 0.3 + grow, 0.25 + grow), 0.25);
const outerPlate = (x, y) => SIX.reduce((d, a) => Math.max(d, -link(x, y, 0.2 * Math.cos(a), 0.2 * Math.sin(a), 0.72 * Math.cos(a), 0.72 * Math.sin(a), 0.1)), Math.max(handle(x, y, 1), -disc(x, y, 0, 0, 0.36)));
const innerPlate = (x, y) => SIX.reduce((d, a) => Math.max(d, -link(x, y, 0.58 * Math.cos(a - 0.3), 0.58 * Math.sin(a - 0.3), 0.8 * Math.cos(a + 0.3), 0.8 * Math.sin(a + 0.3), 0.07)), Math.max(handle(x, y, -1), -disc(x, y, 0, 0, 0.42)));
const cut = (f, z0, z1, bevel = 0.012) => join(contour(f, [-1.4, 1.4], [-3.9, 1.3], 0.022).map(({ outer, holes }) => bar(outer, z0, z1, { holes, bevel })));
const post = (r, h, x, y, z = 0) => cyl(r, h, { seg: 20 }).rotateX(Math.PI / 2).translate(x, y, z);

// How far the assembly has got: part i goes on while this runs from i to i + 1.
const PLAN = [[0.27, 0], [0.36, 2], [0.42, 2], [0.48, 3], [0.54, 3], [0.64, 5], [0.66, 5], [0.77, 6], [0.82, 6], [0.87, 7]];
const FLIPS = [[0.36, 0.42], [0.48, 0.54], [0.77, 0.82]];

export default function wrench(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#7fa391', glow: '#d6e6dc', lamp: [-4, 9, 4], reach: 6, shade: 0.25 });
  const mat = drawn(1024, 1024, (g) => { g.fillStyle = '#2f6b4f'; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i <= 32; i++) { g.strokeStyle = i % 4 ? 'rgba(220,240,225,0.13)' : 'rgba(220,240,225,0.42)'; g.lineWidth = i % 4 ? 1.5 : 2.5; g.beginPath(); g.moveTo(32 + i * 30, 32); g.lineTo(32 + i * 30, 992); g.moveTo(32, 32 + i * 30); g.lineTo(992, 32 + i * 30); g.stroke(); } });
  solid(box(7.4, 0.1, 7.4, 0.03), paint('#285c44', 0.8), scene, [0, 0.05, 1.1]);
  solid(new THREE.PlaneGeometry(7.2, 7.2).rotateX(-Math.PI / 2), paint('#ffffff', 0.85, 0, { map: mat }), scene, [0, 0.104, 1.1]).castShadow = false;

  // Everything is drawn flat and laid on the bench: z is up, the handles point at the viewer.
  const bench = new THREE.Group(); bench.rotation.x = -Math.PI / 2; scene.add(bench);
  const black = paint('#30363a', 0.42, 0.6), grey = paint('#a9b1b6', 0.35, 0.85), bright = paint('#e6eaec', 0.22, 1), orange = paint('#ff7a2b', 0.6);
  const part = (geo, m, arm, turn, more = {}) => { const g = new THREE.Group(); if (geo) solid(geo, m, g); bench.add(g); return { g, arm, turn, ...more }; };
  const rivets = (s, h) => join(HOLES.map(([x, y]) => post(0.075, h, s * x, y)));
  const parts = [
    part(cut(innerPlate, -0.155, -0.08), grey, 1, 0), part(cut(innerPlate, 0.08, 0.155), grey, 1, 0),
    part(cut(outerPlate, 0.17, 0.25), black, -1, 1), part(join(HOLES.map(([x, y]) => post(0.14, 0.33, x, y))), bright, -1, 2), part(cut(outerPlate, -0.25, -0.17), black, -1, 2),
    part(null, null, -1, 2), part(pipe(Array.from({ length: 73 }, (_, i) => [lerp(-0.4, 0.4, i / 72), -1.75 + 0.13 * Math.cos((i / 72) * 44), 0.13 * Math.sin((i / 72) * 44)]), 0.024, 260, 6), bright, 0, 3),
  ];
  solid(rivets(-1, 0.36), bright, parts[1].g); solid(rivets(1, 0.56), bright, parts[4].g);
  const jaw = join([bar(rounded([[0.27, -0.145], [0.44, -0.145], [0.44, 0.145], [0.27, 0.145]], 0.02), -0.16, 0.16, { bevel: 0.012 }), bar([[0.4, -0.1], [0.68, -0.09], [0.68, 0.09], [0.4, 0.1]], -0.07, 0.07), post(0.07, 0.6, 0.56, 0)]);
  const jaws = SIX.map((a) => { const g = new THREE.Group(); g.rotation.z = a; const slide = new THREE.Group(); solid(jaw, bright, slide); g.add(slide); parts[5].g.add(g); return { g, slide }; });
  const nut = solid(new THREE.CylinderGeometry(0.305, 0.305, 0.34, 6).rotateX(Math.PI / 2).rotateZ(0), paint('#d9a53a', 0.3, 0.9), bench);

  // Three printed fixtures with steel pins. Each one holds the stack for its step.
  const both = (x, y, g) => Math.min(handle(x, y, 1, g), handle(x, y, -1, g));
  const fixtures = [[(x, y) => handle(x, y, -1, 0.12), [-1]], [(x, y) => both(x, y, 0.12), [-1, 1]], [(x, y) => Math.max(both(x, y, 0.12), -1.9 - y), [-1, 1]]].map(([f, sides]) => {
    const g = new THREE.Group(); solid(cut(f, -0.62, -0.3, 0.03), orange, g); for (const s of sides) solid(join(HOLES.slice(0, f === undefined ? 0 : 1).map(([x, y]) => post(0.055, 0.2, s * x * 0.86, y * 0.72, -0.27))), bright, g); bench.add(g); return g;
  });

  return {
    scene, camera,
    update({ t }) {
      const i = Math.max(1, PLAN.findIndex(([at]) => at > t)), [t0, p0] = PLAN[i - 1], [t1, p1] = PLAN[i] ?? PLAN[PLAN.length - 1], done = t < 0.27 ? 0 : t >= 0.87 ? 7 : lerp(p0, p1, inv(t0, t1, t));
      const apart = smooth(0.07, 0.24, t), turns = FLIPS.reduce((s, [a, b]) => s + smooth(a, b, t), 0), hop = FLIPS.reduce((s, [a, b]) => s + Math.sin(inv(a, b, t) * Math.PI), 0), squeeze = smooth(0.93, 0.98, t), out = smooth(0.88, 0.92, t);
      bench.position.set(0, 0.74 - 0.32 * out, 0);
      parts.forEach((p, n) => {
        const d = n - done, on = d <= -1, high = on ? 0 : d < 0 ? 0.95 * smooth(0, 1, d + 1) : 0.95 + 0.52 * d, swing = Math.sin(apart * Math.PI) * (n % 2 ? 1 : -1) * 0.9 * (t < 0.27);
        const angle = on ? turns : lerp(0, p.turn, apart);
        p.g.position.set(swing, 0, n === 5 && !on ? 0 : high * apart + (on ? hop * 1.1 : 0));
        p.g.rotation.set(0, angle * Math.PI, 0); p.g.rotateZ(p.arm * (0.1 * squeeze));
      });
      // The jaws go in one after the other.
      const row = 5 - done; jaws.forEach(({ g, slide }, j) => { const mine = clamp((done - 5) * 6 - j); g.position.z = (row <= -1 ? 0 : (row > 0 ? 0.95 + 0.52 * row : 0.95 * (1 - smooth(0, 1, mine))) * apart) * (parts[5].turn % 2 ? -1 : 1); slide.position.x = 0.13 * (1 - squeeze); });
      fixtures.forEach((g, n) => { const [a, b] = [[0.2, 0.39], [0.39, 0.51], [0.51, 0.9]][n], s = smooth(a, a + 0.03, t) * (1 - smooth(b - 0.02, b + 0.01, t)); g.visible = s > 0.01; g.position.z = -0.62 * (1 - s) * 1.0; g.scale.set(1, 1, Math.max(0.01, s)); });
      nut.visible = t > 0.88; nut.position.z = lerp(3, 0, smooth(0.88, 0.93, t));
      const step = t < 0.27 || t > 0.88 ? '' : done < 2.01 && t < 0.42 ? 'Inner plates' : done < 5.01 && t < 0.66 ? 'Outer plates and spacers' : t < 0.82 ? 'Six jaws' : 'Spring';
      return { shot: { at: [0, lerp(0.6, 1.95, apart * (1 - inv(0.6, 0.9, t))), 1.05], az: lerp(-32, 26, t), el: lerp(40, 46, t), w: 5.6, h: lerp(5.4, 7.3, apart * (1 - inv(0.6, 0.9, t))) }, note: step };
    },
  };
}
