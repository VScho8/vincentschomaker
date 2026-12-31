// The model that the Ingenics scene takes place in: a region of card on a board, with hills, a river, roads,
// houses and four plants, and the meeting table on which the board stands.
import * as THREE from 'three';
import { ball, cyl, lathe } from '../toy.js';
import { inv, clamp, smooth, seeded } from '../kit.js';
import { paint, solid } from './stage.js';
import { B, C, join } from '../coupe.js';

export const LX = 19, LZ = 26, TABLE = -1;               // half the size of the board, and the height of the table top
const UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
const PINS = [[7.5, 0.6, -18.5], [8, 0.6, 16], [0, 1.02, -7.4], [-8.5, 0.6, -17.5], [-10, 0.6, 14.5]];   // where the pins go at the end
export const put = (o, i, x, y, z, turn, sx, sy = sx, sz = sx) => o.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, turn), S.set(sx, sy, sz)));
export const many = (g, m, n, parent) => { const o = new THREE.InstancedMesh(g, m, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; parent.add(o); return o; };
export const curve = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); c.arcLengthDivisions = 400; return c; };
// A roof with the teeth of a saw: w is the length of one tooth.
export const saw = (w, d, h) => new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [w, 0], [0.04, h], [0, h]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);

function ribbon(c, w, y, n) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), d = c.getTangentAt(i / n); for (const q of [-1, 1]) pos.push(clamp(p.x - d.z * q * w, -LX, LX), y, clamp(p.z + d.x * q * w, -LZ, LZ)); if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const HILLS = [[-15, -22, 9, 6], [15.5, -23, 8, 5], [-18, 3, 7, 5], [18, -4.5, 6, 4], [17, 24, 9, 6], [-16, 25, 7.5, 4]], STEP = 0.42; // x, z, radius, layers
const edge = (x, z, R, th, k) => R * (1 - k) * (1 + 0.16 * Math.sin(2 * th + x) + 0.09 * Math.sin(3 * th + z) + 0.04 * Math.sin(7 * th));
const PLANTS = [[-8.5, -17.5, 0.2], [7.5, -18.5, -0.1], [-10, 14.5, 0.3], [8, 16, -0.25]], GATE = [1.7, 7.6];
const TOWNS = [[-13, -3.5], [12.5, 6.5], [0.2, -20], [13, -14.5], [-4, 19], [1.5, 20.5]], SEGMENTS = 160, LORRIES = 16;

export function region(scene, tone) {
  const g = new THREE.Group(), rand = seeded(12); scene.add(g);
  const pale = new THREE.Color('#9aa3bd'), strong = new THREE.Color('#1f4bd8'), flat = (color) => new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  solid(B(LX * 2, 1, LZ * 2, 0, -0.5, 0, 0.06), tone.board, g);
  const layers = []; for (const [x, z, R, n] of HILLS) for (let l = 0; l < n; l++) {
    const s = new THREE.Shape(Array.from({ length: 64 }, (_, i) => { const th = (i / 64) * Math.PI * 2, r = edge(x, z, R, th, l / (n + 0.6)); return new THREE.Vector2(clamp(x + r * Math.cos(th), -LX + 0.02, LX - 0.02), -clamp(z + r * Math.sin(th), -LZ + 0.02, LZ - 0.02)); }));
    layers.push(new THREE.ExtrudeGeometry(s, { depth: STEP, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, l * STEP, 0));
  }
  const relief = solid(join(layers), tone.card, g);
  const river = curve([[19, -10.2], [12, -10], [6, -12.6], [-2, -11.6], [-9, -9], [-19, -10.4]]); g.add(new THREE.Mesh(ribbon(river, 0.95, 0.006, 120), flat('#a9bac1')));
  const roads = [[[4.5, 12.5], [8, 14.2], [19, 13.4]], [[-3, 11.5], [-10, 12.6], [-19, 13.6]], [[4.8, 8.4], [7.4, 4], [7.4, -6], [7.4, -14], [7.5, -16.4], [5, -26]], [[-3.6, 9.4], [-7, 5], [-7, -7], [-8, -15.2], [-5, -26]]].map((way, i) => curve([GATE, i > 1 ? null : [1.7, 9.6], ...way].filter(Boolean)));
  const grey = flat('#98938a'), blue = flat('#1f4bd8'), paved = roads.map((c) => [[0.42, 0.012, grey], [0.24, 0.03, blue]].map(([w, y, m]) => { const o = new THREE.Mesh(ribbon(c, w, y, SEGMENTS), m); g.add(o); return o; }));

  // Trees and houses, where there is room for them. A tree may stand on a hill, but not on the edge of a layer.
  const near = [...roads.flatMap((c) => c.getSpacedPoints(70)), ...river.getSpacedPoints(50).flatMap((v) => [v, new THREE.Vector3(v.x, 0, v.z + 0.6), new THREE.Vector3(v.x, 0, v.z - 0.6)])];
  const clear = (x, z, r) => !(Math.abs(x) < 4.4 + r && z > -10 - r && z < 9 + r) && Math.abs(x) < LX - 0.5 && Math.abs(z) < LZ - 0.5 && !near.some((v) => Math.hypot(v.x - x, v.z - z) < 0.72 + r) && !PLANTS.some(([p, q]) => Math.hypot(p - x, q - z) < 2.9 + r);
  const height = (x, z) => { let y = 0; for (const [p, q, R, n] of HILLS) { const d = Math.hypot(x - p, z - q), th = Math.atan2(z - q, x - p); for (let l = 0; l < n; l++) { const r = edge(p, q, R, th, l / (n + 0.6)); if (d < r - 0.35) y = Math.max(y, (l + 1) * STEP); else if (d < r + 0.4) return -1; } } return y; };
  const trees = [], homes = [];
  for (let i = 0; i < 4000 && trees.length < 300; i++) { const x = (rand() * 2 - 1) * LX, z = (rand() * 2 - 1) * LZ, y = height(x, z); if (y >= 0 && Math.sin(x * 0.7) + Math.cos(z * 0.6 + x * 0.2) > (y ? -0.6 : 0.5) && clear(x, z, 0.12) && !trees.some(([p, , q]) => Math.hypot(p - x, q - z) < 0.6)) trees.push([x, y, z, 0.55 + rand() * 0.6]); }
  for (const [p, q] of TOWNS) for (let i = 0; i < 24; i++) { const x = p + (Math.round(rand() * 6) - 3) * 1.05, z = q + (Math.round(rand() * 6) - 3) * 0.95; if (height(x, z) === 0 && clear(x, z, 0.35) && !homes.some(([h, , k]) => Math.hypot(h - x, k - z) < 0.8) && !trees.some(([h, , k]) => Math.hypot(h - x, k - z) < 0.75)) homes.push([x, 0, z, 0.35 + rand() * 0.7]); }
  const wood = many(join([ball(0.3, 12).translate(0, 0.5, 0), C(0.035, 0.34, 0, 0.17, 0, null, 6)]), tone.white, trees.length, g), town = many(B(0.6, 1, 0.52, 0, 0.5, 0, 0.02), tone.white, homes.length, g);
  const works = PLANTS.map(([x, z, turn]) => {
    const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = turn; g.add(o); solid(join([B(3.4, 0.75, 2.2, 0, 0.375, 0), B(0.9, 0.45, 1.2, 2.16, 0.225, 0.2)]), tone.white, o);
    const top = solid(join([0, 1, 2, 3].map((i) => saw(0.85, 2.14, 0.32).translate(-1.7 + i * 0.85, 0.75, 0))), tone.white.clone(), o); return { o, top, far: Math.hypot(x, z) };
  });
  const lorry = many(join([B(0.62, 0.3, 0.28, -0.08, 0.24, 0, 0.02), B(0.18, 0.24, 0.26, 0.36, 0.2, 0, 0.03)]), tone.white, LORRIES, g), wheels = many(join([B(0.9, 0.05, 0.22, 0, 0.075, 0, 0.01), ...[-0.3, -0.12, 0.33].flatMap((x) => [-0.11, 0.11].map((z) => C(0.055, 0.05, x, 0.055, z, 'z', 8)))]), tone.dark, LORRIES, g);
  const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1f4bd8', transparent: true, depthWrite: false })); m.position.y = 0.05; g.add(m); return m; });
  let trip = 0;
  return {
    g,
    // `u` is how much of the model is built up, `wave` how far the ripple from the plant has come, `ring` how
    // clearly its rings are seen, `calm` how far the roads step back, and `pace` how fast the lorries drive.
    update({ u, wave, ring, calm, pace, dt }) {
      blue.color.lerpColors(strong, pale, calm);
      const grow = (k) => smooth(0, 0.35, u * 1.25 - k * 0.55), bump = (x, z) => { const q = Math.hypot(x, z) - wave; return ring > 0 ? 0.5 * ring * Math.exp(-(q * q) / 1.6) : 0; }, high = (relief.scale.y = Math.max(0.01, smooth(0.05, 0.6, u)));
      trees.forEach(([x, y, z, s], i) => put(wood, i, x, y * high + bump(x, z), z, i, s * grow((i % 40) / 40))); homes.forEach(([x, , z, h], i) => put(town, i, x, bump(x, z), z, 0, 1, Math.max(0.001, h * grow((i % 30) / 30)), 1)); wood.instanceMatrix.needsUpdate = town.instanceMatrix.needsUpdate = true;
      for (const { o, top, far } of works) { o.scale.y = Math.max(0.001, grow(0.4)); o.position.y = bump(o.position.x, o.position.z); top.material.color.lerpColors(tone.white.color, tone.blue.color, smooth(far - 1, far + 2, wave)); }
      for (const [road, line] of paved) { road.geometry.setDrawRange(0, Math.floor(SEGMENTS * smooth(0.1, 0.7, u)) * 6); const n = Math.floor(SEGMENTS * inv(3, 27, wave)) * 6; line.geometry.setDrawRange(0, n); line.visible = n > 0; }
      rings.forEach((r, i) => { const q = wave - i * 2.6; r.visible = q > 0.5 && ring > 0; r.scale.setScalar(Math.max(0.01, q)); r.material.opacity = 0.85 * ring * (1 - inv(20, 34, q)) * (1 - i * 0.25); });
      trip = (trip + dt * pace) % 1;
      for (let i = 0; i < LORRIES; i++) { const road = roads[i % 4], k = ((i >> 2) / 4 + (i % 4) * 0.07 + trip) % 1, back = i % 8 > 3, q = back ? -1 : 1; road.getPointAt(back ? 1 - k : k, a); road.getTangentAt(back ? 1 - k : k, b); const show = smooth(0.55, 0.8, u) * smooth(0, 0.03, k) * smooth(1, 0.97, k); for (const o of [lorry, wheels]) put(o, i, a.x - b.z * 0.21 * q, 0.032 + bump(a.x, a.z), a.z + b.x * 0.21 * q, Math.atan2(-b.z * q, b.x * q), show); }
      lorry.instanceMatrix.needsUpdate = wheels.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---- The table with six chairs, and what lies on it. One metre is 24 units here.
export function table(scene, tone) {
  const g = new THREE.Group(), cloth = paint('#59606b', 0.9), coffee = paint('#3a2417', 0.3); scene.add(g);
  solid(B(60, 1.3, 78, 0, TABLE - 0.65, 0, 0.5), paint('#80634b', 0.55), g); solid(join([-1, 1].flatMap((x) => [-1, 1].map((z) => B(2, 17.7, 2, x * 26, TABLE - 10.15, z * 34, 0.3)))), tone.dark, g);
  const seat = join([B(11, 1.5, 11, 0, -7.4, 0, 0.7), B(1.3, 10.5, 10.4, 0, 5.25, 0, 0.6).rotateZ(-0.16).translate(5.4, -5.2, 0)]), foot = join([C(0.6, 10, 0, -13, 0), B(11, 0.7, 1, 0, -18.4, 0, 0.3), B(1, 0.7, 11, 0, -18.4, 0, 0.3), B(0.7, 0.5, 11.6, 0, -8.4, 0, 0.2), ...[-1, 1].flatMap((z) => [B(0.7, 4.6, 0.5, 0, -6.2, z * 5.9, 0.2), B(6, 0.6, 1, -0.3, -3.7, z * 5.9, 0.25)])]);
  for (const [x, z, turn] of [[35, -22, 0], [35, 0, 0.12], [36, 22, -0.1], [-35, -22, Math.PI], [-36, 0, Math.PI + 0.14], [-35, 22, Math.PI - 0.1]]) { const o = new THREE.Group(); o.position.set(x, 0, z); o.rotation.y = turn; g.add(o); solid(seat, cloth, o); solid(foot, tone.dark, o); }
  const lay = (shape, m, x, z, turn = 0) => { const o = solid(shape, m, g, [x, TABLE, z]); o.rotation.y = turn; return o; };
  // A laptop, open towards the chair beside it, with the line on its screen.
  const lid = (s) => s.translate(0, 2.9, 0).rotateZ(0.32).translate(-3, 0.24, 0); lay(join([B(6.2, 0.3, 8.6, 0, 0.15, 0, 0.12), lid(B(0.24, 5.8, 8.6, 0, 0, 0, 0.1))]), tone.steel, 24.2, 4, 0.1); lay(join([lid(B(0.04, 5.2, 8, 0.13, 0, 0, 0.01)), B(2.6, 0.03, 7.4, -0.9, 0.305, 0, 0.01)]), tone.dark, 24.2, 4, 0.1).castShadow = false;
  lay(join([...[-1, 1].map((q) => lid(B(0.04, 0.34, 4.6, 0.16, q * 1.2, 0.5, 0.01))), lid(B(0.04, 2.74, 0.34, 0.16, 0, -1.8, 0.01))]), tone.blue, 24.2, 4, 0.1).castShadow = false;
  const cup = lathe([[0.001, 0.2], [0.95, 0.2], [1.1, 2.1], [1.22, 2.1], [1.05, 0.02], [0.001, 0]].reverse(), 28); for (const [x, z] of [[25, -7.5], [-24.6, 14]]) { lay(cup, tone.white, x, z); lay(cyl(1.02, 0.05, { seg: 26 }).translate(0, 1.75, 0), coffee, x, z); }
  for (const [x, z, turn, m] of [[-24.4, -17, 0.14, tone.white], [24.6, 20, -0.16, tone.blue]]) { lay(B(5, 0.35, 7, 0, 0.175, 0, 0.08), m, x, z, turn); lay(C(0.13, 5.4, 0.3, 0.48, 0, 'z', 10), tone.dark, x, z, turn + 0.5); }
  lay(C(0.8, 24, 0, 0.8, 0, 'x', 24), tone.white, 0, 31.5, 0.03); lay(C(0.8, 20, 0, 0.8, 0, 'x', 24), tone.white, 1, 34.2, -0.05); lay(C(0.84, 1.6, -3, 0.8, 0, 'x', 24), tone.blue, 0, 31.5, 0.03);
  // Pins in a block. `mark` takes them over to the five plants, one after the other.
  const HOME = PINS.map((_, i) => [24.6 - 0.2 * i, TABLE + 0.9, -21 + i * 1.5]), needles = many(C(0.07, 2.2, 0, 1.1, 0, null, 8), tone.steel, PINS.length, g), heads = many(join([ball(0.62, 16).translate(0, 2.6, 0), C(0.3, 0.4, 0, 2.05, 0, null, 14)]), tone.blue, PINS.length, g); lay(B(2.4, 1.1, 8.4, 0, 0.55, 0, 0.12), tone.dark, 24.2, -18, 0.13);
  return { g, mark(k) { PINS.forEach(([x, y, z], i) => { const m = smooth(0, 1, k * 2 - i * 0.25), [hx, hy, hz] = HOME[i], s = 1; const across = smooth(0.12, 0.9, m); for (const o of [needles, heads]) { put(o, i, hx + (x - hx) * across, hy + (y - hy) * across + 7 * Math.sin(Math.PI * m), hz + (z - hz) * across, 0, s); o.instanceMatrix.needsUpdate = true; } }); } };
}
