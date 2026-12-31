// The air-cooled flat six. One unit is 100 mm. The crank runs along z, the cylinders along x,
// three to a side, and the right front cylinder is cut open along the plane z = CUT.
import * as THREE from 'three';
import { TAU, RAD, Bin, revolve, rounded, arc, face, bar, split, pipe, gutter, contour, disc, box, link, blend, loft, mirrored, place } from './geometry.js';
import { smooth } from './kit.js';

export const BORE = 0.475, CUT = 1.18, DECK = 1.98;
export const THROW = 0.4, ROD = 1.222, CROWN = 0.36, BAY = 0.775;
export const RIGHT = [CUT, 0, -1.18], LEFT = [0.98, -0.2, -1.38];
const FIRES = { right: [360, 600, 120], left: [0, 240, 480] }; // crank angles of the sparks: 1-6-2-4-3-5
export const DOME = { x: 1.723, r: 0.527 };

// ---- Motion. Angles are crank degrees in the cut cylinder's own cycle: 0 is the start of
// the intake stroke and 360 is the spark.
const wrap = (d) => ((((d + 360) % 720) + 720) % 720) - 360;
export const pinAt = (rad) => THROW * Math.cos(rad) + Math.sqrt(ROD * ROD - (THROW * Math.sin(rad)) ** 2);
export const crownAt = (deg) => pinAt(deg * RAD) + CROWN;

// A cam lobe is two circles joined by tangents, and the valve lift follows from its outline.
const CAM = { base: 0.12, nose: 0.02, reach: 0.19 };
const valve = (deg, r, peak, port, wide) => {
  const angle = deg * RAD, dx = Math.cos(angle), dy = Math.sin(angle);
  const on = (s, t = 0) => [DOME.x + s * dx - t * dy, s * dy + t * dx];
  const [a, b, c] = [on(0.53), on(0.64), port];
  const path = (t) => {
    const u = 1 - t, x = u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], y = u * u * a[1] + 2 * u * t * b[1] + t * t * c[1];
    const tx = u * (b[0] - a[0]) + t * (c[0] - b[0]), ty = u * (b[1] - a[1]) + t * (c[1] - b[1]), l = Math.hypot(tx, ty);
    return { x, y, nx: -ty / l, ny: tx / l, r: wide + (r * 0.86 - wide) * u * u };
  };
  const line = Array.from({ length: 15 }, (_, i) => path(i / 14));
  return { angle, r, peak, port, on, path, line };
};
export const INTAKE = valve(27, 0.215, 100, [2.24, 0.76], 0.12);
export const EXHAUST = valve(-29, 0.185, 620, [2.24, -0.76], 0.11);
export const liftAt = (v, deg) => Math.max(0, CAM.reach * Math.cos((wrap(deg - v.peak) / 2) * RAD) + CAM.nose - CAM.base);
export const LIFT = CAM.reach + CAM.nose - CAM.base;

const portShape = (v, x, y) => {
  let d = 9;
  for (let i = 1; i < v.line.length; i++) { const a = v.line[i - 1], b = v.line[i]; d = Math.min(d, link(x, y, a.x, a.y, b.x, b.y, a.r, b.r)); }
  return d;
};

// ---- Materials. The colours stay plain; the look comes from what the metal reflects.
// On its way to the plug a spark glows along the lead: uv.x runs from the distributor to the plug
// and uv.y is the crank angle at which it has to be there.
const spark = { value: new THREE.Vector2() }; // crank angle, brightness
function lit(material) {
  material.onBeforeCompile = (s) => {
    s.uniforms.spark = spark;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 spark; varying float vLit;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float past = mod(spark.x - uv.y + 120.0, 720.0) / 120.0 - uv.x;
      vLit = spark.y * exp(past > 0.0 ? past * -4.5 : past * 36.0);
      transformed += objectNormal * 0.024 * vLit;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLit;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(vec3(1.9, 0.16, 0.0), vec3(3.4, 1.5, 0.2), vLit * vLit) * vLit;');
  };
  return material;
}
// `planes` cut away what is in front of them.
export function materials(planes = null) {
  const m = (color, metalness, roughness, more) => new THREE.MeshStandardMaterial({ color, metalness, roughness, vertexColors: true, clippingPlanes: planes, clipShadows: true, ...more });
  return {
    cast: m('#c3c5c8', 1, 0.44),
    bright: m('#eceded', 1, 0.13),
    steel: m('#b9bbbf', 1, 0.26),
    bore: m('#b9bbbf', 1, 0.24),
    dark: m('#3a3a3d', 0.9, 0.42),
    black: m('#0b0b0d', 0.1, 0.16),
    rubber: m('#131315', 0, 0.62),
    bone: m('#f0e6d4', 0, 0.5, { side: THREE.DoubleSide }),
    pipe: m('#d8d6d4', 1, 0.2, { emissive: '#ff3a08', emissiveIntensity: 0 }),
    lead: lit(m('#131315', 0, 0.62, { vertexColors: false })),
  };
}

// A speck of each material. The graphics card can get ready with these while the parts are being made.
export function specks(mats) {
  const root = new THREE.Group(), all = new Bin(mats), dot = new THREE.PlaneGeometry(0.01, 0.01), lead = new THREE.Mesh(dot, mats.lead);
  for (const name in mats) if (name !== 'lead') all.add(name, dot);
  all.into(root);
  lead.castShadow = lead.receiveShadow = true;
  return root.add(lead);
}

// Brightness helpers for the baked shading.
const mix = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
const radial = (z, r0, r1, dark) => (x, y, w) => mix(dark, 1, Math.max(0, (Math.hypot(y, w - z) - r0) / (r1 - r0)) ** 0.8);

// ---- Parts

export let mats; // one shared set, made by buildEngine
export const setMats = (m) => { mats = m; }; // the opened engine brings its own
const bin = () => new Bin(mats);

// Fourteen thin fins on a round barrel. The barrels stand 1.18 apart, so the fins are cut flat on the
// sides where the next barrel is.
const FINS = 14, FIN = { from: 1.025, pitch: 0.0668, thick: 0.021, root: 0.512, tip: 0.625 };
export const SIDE = 0.582;
export function trimmed(g, axis = 2) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setComponent(i, axis, Math.min(SIDE, Math.max(-SIDE, p.getComponent(i, axis))));
  return g;
}
export function barrelLine() {
  const p = [[0.8, 0.526], [0.95, 0.526], [0.95, 0.6], [0.988, 0.6], [0.988, FIN.root]];
  for (let i = 0; i < FINS; i++) {
    const x = FIN.from + i * FIN.pitch;
    p.push([x, FIN.root], [x + 0.003, FIN.tip], [x + FIN.thick - 0.003, FIN.tip], [x + FIN.thick, FIN.root]);
  }
  p.push([1.955, FIN.root], [1.955, 0.55], [DECK, 0.55]);
  return p;
}

function barrel() {
  return bin().add('cast', trimmed(revolve(barrelLine(), { seg: 60 })), { shade: radial(0, FIN.root, FIN.tip, 0.22) });
}
// A hexagon head bolt that points along +x from the origin.
function bolt(r = 0.03, h = 0.035) {
  const hex = Array.from({ length: 6 }, (_, i) => [r * Math.cos((i * TAU) / 6), r * Math.sin((i * TAU) / 6)]);
  const g = bar(hex, 0, h, { bevel: r * 0.16, crease: 0.4 });
  g.rotateY(Math.PI / 2);
  return g;
}

const HEAD_FINS = 8, headFin = (i) => 2.02 + i * 0.066;

// A complete head for one cylinder: square fins, ports, flanges and nuts, centred on z = 0.
function head() {
  const b = bin(), plate = rounded([[-0.575, -0.575], [0.575, -0.575], [0.575, 0.575], [-0.575, 0.575]], 0.14, true, 4);
  for (let i = 0; i < HEAD_FINS; i++) {
    const g = bar(plate, 0, 0.022, { bevel: 0.005 });
    g.rotateY(Math.PI / 2);
    b.add('cast', g, { at: [headFin(i), 0, 0], shade: (x, y, z) => mix(0.2, 1, (Math.max(Math.abs(y), Math.abs(z)) - 0.45) / 0.12) });
  }
  b.add('cast', revolve([[DECK, 0.5], [2.56, 0.5]], { seg: 32 }), { shade: () => 0.22 });
  for (const [v, r] of [[INTAKE, 0.215], [EXHAUST, 0.205]]) {
    const up = Math.sign(v.port[1]);
    const neck = revolve([[0, r - 0.02], [0.15, r - 0.02]], { seg: 28 }).rotateZ((up * Math.PI) / 2);
    b.add('cast', neck, { at: [v.port[0], up * 0.58, 0], shade: () => 0.6 });
    b.add('cast', flange(0.055, up), { at: [v.port[0], up * 0.72, 0] });
  }
  return b;
}
const turned = (g, up) => g.rotateZ((up * Math.PI) / 2);
// Flange of a port, `h` thick. It is long along the engine and narrow across it, so it clears the cam cover.
const flange = (h, up, w = 0.2) => bar(rounded([[-w, -0.27], [w, -0.27], [w, 0.27], [-w, 0.27]], 0.1), 0, h, { bevel: 0.01 }).rotateX((-up * Math.PI) / 2);
const nuts = (b, x, y, up) => { for (const s of [-1, 1]) b.add('steel', turned(bolt(0.034, 0.036), up), { at: [x, y, s * 0.228] }); };

// The twin-cam cover in section. Fine ribs run along its outer face. `foot` is where it meets the head.
function coverLine(ribs = true, foot = 2.5) {
  const p = [[foot, 0.88], [2.9, 0.88], [3.04, 0.76]];
  const rib = (from, to, n, x) => {
    for (let i = 0; i < n; i++) {
      const a = mix(from, to, (i + 0.22) / n), b = mix(from, to, (i + 0.78) / n);
      p.push([x, a, 0], [x + 0.035, a, 0.008], [x + 0.035, b, 0.008], [x, b, 0]);
    }
  };
  if (ribs) rib(0.74, 0.26, 6, 3.04);
  p.push([3.04, 0.24], [2.86, 0.17], [2.86, -0.19], [3.04, -0.27]);
  if (ribs) rib(-0.29, -0.79, 6, 3.04);
  p.push([3.04, -0.8], [2.9, -0.92], [foot, -0.92]);
  return rounded(p, 0.045, true, 4);
}

// The cut face of the head as one distance field: everything that is metal at z = CUT.
function headField(x, y) {
  let d = box(x, y, DECK, 2.52, -0.5, 0.5, 0.02);
  for (let i = 0; i < HEAD_FINS; i++) d = Math.min(d, box(x, y, headFin(i), headFin(i) + 0.023, -0.575, 0.575, 0.01));
  const [i, e] = [INTAKE.port[0], EXHAUST.port[0]];
  d = Math.min(d, box(x, y, i - 0.2, i + 0.2, 0.72, 0.775, 0.01), box(x, y, e - 0.2, e + 0.2, -0.775, -0.72, 0.01));
  d = Math.min(d, link(x, y, i, 0.4, i, 0.76, 0.195), link(x, y, e, -0.4, e, -0.76, 0.185));
  d = Math.max(d, y - 0.775, -0.775 - y);
  d = Math.min(d, box(x, y, 2.48, 2.56, -0.9, 0.86));                // deck for the cam cover
  d = Math.min(d, box(x, y, 2.5, 2.86, 0.135, 0.185), box(x, y, 2.5, 2.86, -0.205, -0.155));
  for (const v of [INTAKE, EXHAUST]) {
    const c1 = Math.cos(v.angle), s1 = Math.sin(v.angle), s = (x - DOME.x) * c1 + y * s1, t = -(x - DOME.x) * s1 + y * c1;
    d = Math.min(d, box(s, t, 0.6, 0.86, -0.075, 0.075, 0.02));
    d = Math.max(d, -box(s, t, 0.8, 1.12, -0.15, 0.15, 0.02));       // spring pocket
    d = Math.max(d, -portShape(v, x, y));
    d = Math.min(d, box(s, t, 0.62, 0.86, -0.062, 0.062, 0.015));     // valve guide boss
  }
  d = Math.max(d, -disc(x, y, DOME.x, 0, DOME.r), -box(x, y, 2.2, 2.46, -0.06, 0.06), -box(x, y, 2.44, 2.8, -0.13, 0.11, 0.02));
  return Math.max(d, DECK - x);
}

const faces = (field, xs, ys, step, z) => contour(field, xs, ys, step).map((s) => face(s.outer, z, s.holes));

// The cut cylinder and its head.
function cutaway(barrels, heads) {
  const z = CUT, half = { from: Math.PI, sweep: Math.PI, seg: 40 }, at = [0, 0, z], line = barrelLine();
  barrels.add('cast', trimmed(revolve(line, half)), { at, shade: radial(z, FIN.root, FIN.tip, 0.22) });
  // The bore: honed steel, darker towards the bottom of the stroke.
  barrels.add('bore', revolve([[DECK, BORE], [0.8, BORE]], { ...half, smooth: true }), { at, shade: (x, y, w) => mix(0.35, 0.9, (x - 0.9) / 0.9) * mix(0.55, 1, Math.abs(y) / BORE) });
  for (const s of [1, -1]) {
    barrels.add('bone', face([...line.map(([x, r]) => [x, r * s]), [DECK, (BORE + 0.02) * s], [0.8, (BORE + 0.02) * s]], z));
    barrels.add('steel', face([[0.8, BORE * s], [DECK, BORE * s], [DECK, (BORE + 0.02) * s], [0.8, (BORE + 0.02) * s]], z), { shade: () => 0.55 });
  }

  // Head casting behind the cut.
  // The top two fins and the wall there stand back, because the valve springs need the room.
  const halfPlate = (edge, r) => { const a = Math.acos(edge / r); return [...rounded([[-edge, 0.575, 0], [-0.575, 0.575], [-0.575, -0.575], [-edge, -0.575, 0]], 0.14, true, 4), ...arc(0, 0, r, -Math.PI + a, -Math.PI - a, 20)]; };
  heads.add('cast', revolve([[DECK, 0.5], [2.4, 0.5], [2.4, 0.565], [2.5, 0.565]], half), { at, shade: () => 0.22 });
  for (let i = 0; i < HEAD_FINS; i++) {
    const g = bar(halfPlate(headFin(i) > 2.17 ? 0.2 : 0, i > 5 ? 0.562 : 0.49), 0, 0.022, { crease: 0.4 }).rotateY(-Math.PI / 2);
    heads.add('cast', g, { at: [headFin(i) + 0.022, 0, z - 0.002], shade: (x, y, w) => mix(0.2, 1, (Math.max(Math.abs(y), Math.abs(w - z)) - 0.45) / 0.12) });
  }
  for (const f of faces(headField, [1.96, 3.08], [-0.96, 0.92], 0.0085, z)) heads.add('bone', f);
  heads.add('cast', revolve(arcLine(DOME), { ...half, smooth: true }), { at, shade: (x) => mix(0.3, 0.75, (2.25 - x) / 0.25) });
  for (const v of [INTAKE, EXHAUST]) {
    heads.add('cast', gutter(v.path, z), { shade: (x, y, w) => mix(0.62, 0.2, (z - w) / 0.16) });
    // Hardened seats and the bronze guide, laid on the cut face.
    const strip = (s0, s1, t0, t1) => [v.on(s0, t0), v.on(s1, t0), v.on(s1, t1), v.on(s0, t1)];
    for (const s of [-1, 1]) {
      const seat = [[0.49, v.r - 0.004], [0.53, v.r - 0.045], [0.575, v.r - 0.045], [0.575, v.r + 0.026], [0.478, v.r + 0.026]].map(([k, t]) => v.on(k, s * t));
      heads.add('steel', face(seat, z + 0.002), { shade: () => 0.5 });
      heads.add('steel', face(strip(0.66, 0.89, s * 0.031, s * 0.056), z + 0.003), { shade: () => [0.78, 0.5, 0.24] });
    }
  }
  // A dark back wall behind the cam and plug wells.
  heads.add('dark', face([[2.4, -0.86], [2.96, -0.86], [2.96, 0.84], [2.4, 0.84]], z - 0.3), { shade: () => 0.5 });
}
const arcLine = ({ x, r }) => Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * 1.062; return [x + r * Math.cos(a), r * Math.sin(a)]; });

// Spark plug, pointing down the bore.
export function plug(b, at) {
  b.add('steel', revolve([[2.262, 0.03], [2.262, 0.052], [2.44, 0.052], [2.44, 0.086], [2.5, 0.086], [2.5, 0.06]], { seg: 6 * 4 }), { at });
  b.add('steel', revolve([[2.215, 0.0], [2.215, 0.014], [2.27, 0.014]], { seg: 10 }), { at });
  b.add('steel', pipe([[2.262, 0.044, 0], [2.2, 0.044, 0], [2.19, 0.03, 0], [2.19, -0.008, 0]], 0.009, 8, 6), { at });
  b.add('bone', revolve([[2.5, 0.055], [2.53, 0.055], [2.54, 0.046], [2.56, 0.046], [2.57, 0.055], [2.59, 0.055], [2.6, 0.046], [2.62, 0.046], [2.63, 0.05], [2.7, 0.046]], { seg: 20 }), { at, shade: () => 1.05 });
  b.add('rubber', revolve([[2.68, 0.05], [2.68, 0.074], [2.8, 0.074], [2.83, 0.064], [3.02, 0.064], [3.06, 0.05], [3.12, 0.03]], { seg: 20, smooth: false }), { at });
}

function crankcase() {
  const b = bin();
  const right = [[0.5, 0.88], [0.95, 0.64], [0.95, -0.64], [0.7, -0.92], [0.36, -1.08]];
  const outline = [...right.slice().reverse(), ...right.map(([x, y]) => [-x, y])];
  const soft = rounded(outline, 0.07, true, 4);
  const under = (x, y, z, nx, ny) => mix(0.45, 1, (y + 1.1) / 0.6) * (Math.abs(nx) > 0.9 ? 0.6 : 1);
  // The front end of the block has a pocket on the left, where the barrel of cylinder 1 reaches in.
  const pocket = (x, y) => -box(x, y, -1.2, -0.2, -0.53, 0.53), FLOOR = 0.445;
  b.add('cast', bar(soft, -2.06, FLOOR, { bevel: 0.03 }), { shade: under });
  for (const { outer, holes } of contour((x, y) => Math.max(polygon(soft, x, y), pocket(x, y)), [-1, 1], [-1.12, 0.92], 0.012)) {
    const { ends, sides } = split(outer, FLOOR, 0.72, holes);
    b.add('cast', ends, { shade: () => 0.6 }).add('cast', sides, { shade: under });
  }
  b.add('dark', face([[-0.94, -0.53], [-0.2, -0.53], [-0.2, 0.53], [-0.94, 0.53]], FLOOR + 0.002), { shade: () => 0.4 });
  // Ribs under the sump and across the top.
  for (let i = 0; i < 9; i++) b.add('cast', bar(rounded([[-0.62, -0.92], [-0.4, -1.15], [0.4, -1.15], [0.62, -0.92]], 0.05), -1.95 + i * 0.31, -1.91 + i * 0.31, { bevel: 0.008 }), { shade: () => 0.8 });

  // The sectioned bay: a wall around the crank, open to both cylinders.
  const open = (x, y) => Math.min(disc(x, y, 0, 0, BAY), box(x, y, -1.2, 1.2, -0.53, 0.53));
  const body = (x, y) => Math.max(polygon(soft, x, y), -open(x, y));
  for (const { outer, holes } of contour(body, [-1, 1], [-1.12, 0.92], 0.012)) {
    const { ends, sides } = split(outer, 0.72, CUT, holes);
    b.add('bone', ends).add('cast', sides, { shade: (x, y, z) => (Math.hypot(x, y) < BAY + 0.04 ? 0.34 : 0.85) });
  }
  // The left side carries on to its real front face.
  const left = (x, y) => Math.max(body(x, y), x + 0.02, y - 0.72);
  for (const { outer, holes } of contour(left, [-1, 0.05], [-1.12, 0.92], 0.012)) {
    const { ends, sides } = split(outer, CUT, 1.62, holes);
    b.add('cast', ends);
    b.add('bone', sides, { shade: (x, y, z, nx) => (x > -0.03 && nx > 0.9 ? 1 : 0.4) });
  }
  for (const { outer, holes } of contour((x, y) => Math.max(disc(x, y, 0, 0, BAY + 0.005), pocket(x, y)), [-0.8, 0.8], [-0.8, 0.8], 0.016)) b.add('dark', face(outer, 0.725, holes), { shade: (x, y) => mix(0.7, 0.35, Math.hypot(x, y) / BAY) });
  b.add('steel', disk(0.2, 0.72, 0.735));
  for (const [x, y] of [[-0.68, 0.62], [-0.84, -0.66], [-0.52, -0.9], [-0.2, -0.98]]) b.add('steel', forward(bolt(0.036, 0.04)), { at: [x, y, 1.62] });
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) b.add('steel', bolt(0.032, 0.03).rotateZ(Math.PI / 2), { at: [s * 0.32, 0.88, -1.9 + i * 0.4] });
  return b;
}
const forward = (g) => g.rotateY(-Math.PI / 2);
const disk = (r, z0, z1, seg = 40) => revolve([[z0, 0], [z0, r], [z1, r], [z1, 0]], { seg }).rotateY(-Math.PI / 2);
// Distance to a polygon, negative inside.
function polygon(pts, x, y) {
  let near = Infinity, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[j], b = pts[i], ax = a[0], ay = a[1], ex = b[0] - ax, ey = b[1] - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey))), u = x - ax - ex * t, w = y - ay - ey * t;
    near = Math.min(near, u * u + w * w);
    if ((ay > y) !== (b[1] > y) && x < (ex * (y - ay)) / ey + ax) inside = !inside;
  }
  return inside ? -Math.sqrt(near) : Math.sqrt(near);
}

export function rod() {
  const b = bin();
  const ends = (x, y, grow = 0) => Math.min(
    blend(disc(x, y, 0, 0, 0.232 - grow), link(x, y, 0.1, 0, ROD - 0.05, 0, 0.125 - grow, 0.085 - grow), 0.12),
    disc(x, y, ROD, 0, 0.152 - grow), box(x, y, -0.13, 0.13, -0.265 + grow, 0.265 - grow, 0.03));
  const eyes = (x, y, grow = 0) => Math.min(disc(x, y, 0, 0, 0.166 + grow), disc(x, y, ROD, 0, 0.104 + grow));
  const pocket = (x, y) => Math.max(link(x, y, 0.1, 0, ROD - 0.05, 0, 0.09, 0.055), 0.29 - Math.hypot(x, y), 0.19 - Math.hypot(x - ROD, y));
  const make = (field, z) => contour(field, [-0.3, 1.42], [-0.3, 0.3], 0.012).forEach(({ outer, holes }) => b.add('steel', bar(outer, -z, z, { holes, bevel: z > 0.04 ? 0.01 : 0, crease: 0.6 }), { shade: () => (z > 0.04 ? 1 : 0.5) }));
  // The web between the two flanges ends inside them. Where both had the same edge, they would flicker.
  make((x, y) => Math.max(ends(x, y, 0.012), -eyes(x, y, 0.012)), 0.02);
  make((x, y) => Math.max(ends(x, y), -eyes(x, y), -pocket(x, y)), 0.06);
  for (const s of [-1, 1]) b.add('dark', bolt(0.032, 0.05).rotateY(Math.PI), { at: [-0.13, s * 0.205, 0] });
  b.add('bright', revolve([[-0.062, 0.158], [-0.062, 0.168], [0.062, 0.168], [0.062, 0.158]], { seg: 32 }).rotateY(-Math.PI / 2), { shade: () => [0.85, 0.62, 0.36] });
  return b;
}

// Origin at the piston pin, crown towards +x.
export function piston() {
  const b = bin(), R = 0.466;
  const groove = (x) => [[x, R], [x, 0.44], [x + 0.02, 0.44], [x + 0.02, R]];
  b.add('bright', revolve([[0.13, 0.3], [0.13, R], ...groove(0.168), ...groove(0.225), ...groove(0.283), [0.345, R], [CROWN, R - 0.016], [CROWN, 0.33]], { seg: 56 }), { shade: (x, y, z) => (Math.hypot(y, z) < 0.45 && x < 0.34 ? 0.3 : 0.86) });
  b.add('cast', revolve([[CROWN, 0.33], [CROWN + 0.022, 0.24], [CROWN + 0.032, 0.12], [CROWN + 0.034, 0]], { seg: 40, smooth: true }), { shade: () => 0.62 });
  for (const x of [0.171, 0.228, 0.286]) b.add('dark', revolve([[x, 0.44], [x, 0.4735], [x + 0.015, 0.4735], [x + 0.015, 0.44]], { seg: 56 }), { shade: () => 1.5 });
  // Slipper skirt: two thrust faces, and flat walls set back from the bore.
  const ring = (r, w) => [...arc(0, 0, r, 50 * RAD, 130 * RAD, 14), [-w, 0.3], [-w, -0.3], ...arc(0, 0, r, 230 * RAD, 310 * RAD, 14), [w, -0.3], [w, 0.3]];
  const skirt = bar(ring(0.4655, 0.3), -0.13, 0.14, { holes: [ring(0.42, 0.25).reverse()], crease: 0.5 });
  skirt.rotateY(Math.PI / 2);
  b.add('cast', skirt, { shade: (x, y, z, nx, ny) => (Math.hypot(y, z) > 0.45 ? 0.42 : mix(0.75, 0.35, (x + 0.02) / 0.14)) });
  for (const s of [-1, 1]) {
    const boss = bar(arc(0, 0, 0.152, 0, TAU, 32).slice(0, -1), 0.28, 0.385, { holes: [arc(0, 0, 0.104, 0, TAU, 32).slice(0, -1).reverse()], bevel: 0.012 });
    b.add('cast', s > 0 ? boss : boss.rotateY(Math.PI));
  }
  b.add('steel', revolve([[-0.375, 0.05], [-0.375, 0.1], [0.375, 0.1], [0.375, 0.05], [0.2, 0.05], [0.2, 0]], { seg: 32 }).rotateY(-Math.PI / 2));
  return b;
}

// ---- The crank. Opposite cylinders have opposite pins with a thin arm between them, and a web with a
// counterweight on either side. The weights end at 0.62, which leaves room for the pistons at the
// bottom of their stroke. `z` is where the right-hand rod runs; the left-hand one runs 0.2 behind it.
const weighted = (x, y) => Math.min(blend(disc(x, y, THROW, 0, 0.2), disc(x, y, 0.1, 0, 0.28), 0.24), Math.max(disc(x, y, 0, 0, 0.62), 0.14 + x, Math.abs(y) - 0.2 + x * 0.62));
const web = (b, field, z0, z1, turn) => contour(field, [-0.66, 0.66], [-0.66, 0.66], 0.014).forEach(({ outer, holes }) => b.add('steel', bar(outer, z0, z1, { holes, bevel: 0.012 }), { turn, shade: () => 0.9 }));
const frontWeb = (b, z, turn) => web(b, weighted, z + 0.085, z + 0.175, turn);
export function crankThrow(b, z, angle = 0, front = true) {
  const turn = [0, 0, angle], pin = (x, z0, z1) => b.add('bright', disk(0.155, z0, z1).translate(x, 0, 0), { turn });
  pin(THROW, z - 0.1, z + 0.09); pin(-THROW, z - 0.31, z - 0.1);
  web(b, (x, y) => link(x, y, -THROW, 0, THROW, 0, 0.21), z - 0.13, z - 0.068, turn);
  web(b, (x, y) => Math.max(weighted(-x, y), -disc(x, y, 0.42, 0.2, 0.05), -disc(x, y, 0.42, -0.2, 0.05)), z - 0.39, z - 0.3, turn);
  if (front) frontWeb(b, z, turn);
}

// The throw in the open bay. The cut cylinder's pin points along +x.
function crank() {
  const b = bin();
  crankThrow(b, CUT, 0, false);
  return b.add('steel', disk(0.17, 0.74, 0.8)).add('dark', disk(0.05, 1.262, 1.274), { at: [THROW, 0, 0] });
}

// Everything in front of the cut on the crank's axis: it lifts away for the four strokes.
function nose() {
  const b = bin();
  frontWeb(b, CUT);
  b.add('bright', disk(0.17, 1.35, 1.52)).add('steel', disk(0.21, 1.52, 1.56)).add('bright', disk(0.13, 1.56, 1.9));
  // Pulley: V-groove rim, dished web with six holes.
  b.add('dark', revolve([[1.86, 0.42], [1.86, 0.55], [1.885, 0.55], [1.93, 0.49], [1.99, 0.49], [2.035, 0.55], [2.06, 0.55], [2.06, 0.46], [1.98, 0.44], [1.98, 0.42]], { seg: 64 }).rotateY(-Math.PI / 2), { shade: () => 1.6 });
  const holes = Array.from({ length: 6 }, (_, i) => arc(0.3 * Math.cos((i * TAU) / 6), 0.3 * Math.sin((i * TAU) / 6), 0.075, 0, TAU, 18).slice(0, -1).reverse());
  b.add('dark', bar(arc(0, 0, 0.45, 0, TAU, 56).slice(0, -1), 1.93, 1.98, { holes, bevel: 0.008 }), { shade: () => 1.6 });
  b.add('steel', disk(0.14, 1.98, 2.03)).add('steel', forward(bolt(0.075, 0.07)), { at: [0, 0, 2.03] });
  return b;
}

// ---- Cooling fan, ring, shroud and belt
export const FAN_Y = 1.94;
function fan() {
  const b = bin(), N = 11, R0 = 0.37, R1 = 1.075;
  for (let k = 0; k < N; k++) {
    const pos = [], idx = [], U = 8, V = 12;
    for (let i = 0; i <= U; i++) {
      const u = i / U, r = R0 + (R1 - R0) * u, pitch = mix(50, 27, u) * RAD, chord = mix(0.36, 0.46, u), sweep = u * u * 0.12;
      for (let j = 0; j <= V; j++) {
        const a = (j / V) * TAU, along = -Math.cos(a) * 0.5 * chord, thick = Math.sin(a) * 0.022 * (1 - 0.4 * u) * (1 + 0.6 * Math.cos(a)), camber = 0.07 * (1 - (2 * along / chord) ** 2);
        const s = along * Math.cos(pitch) - (thick + camber) * Math.sin(pitch), w = along * Math.sin(pitch) + (thick + camber) * Math.cos(pitch);
        const t = s / r + sweep + (k * TAU) / N;
        pos.push(r * Math.cos(t), r * Math.sin(t), 1.69 + w);
      }
      if (i) for (let j = 0; j < V; j++) { const p = (i - 1) * (V + 1) + j, q = p + V + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    b.add('cast', g, { shade: (x, y) => mix(0.55, 1.05, (Math.hypot(x, y) - R0) / 0.45) });
  }
  b.add('cast', revolve([[1.5, 0.3], [1.52, 0.385], [1.84, 0.385], [1.88, 0.36], [1.9, 0.3], [1.9, 0]], { seg: 48 }).rotateY(-Math.PI / 2), { shade: () => 0.9 });
  b.add('dark', revolve([[1.9, 0.18], [1.9, 0.35], [1.915, 0.35], [1.93, 0.3], [1.99, 0.3], [2.005, 0.35], [2.02, 0.35], [2.02, 0.12]], { seg: 48 }).rotateY(-Math.PI / 2), { shade: () => 1.7 });
  b.add('bright', revolve([[2.0, 0.24], [2.03, 0.2], [2.06, 0.1], [2.06, 0]], { seg: 36 }).rotateY(-Math.PI / 2));
  b.add('steel', forward(bolt(0.06, 0.06)), { at: [0, 0, 2.06] });
  for (let i = 0; i < 6; i++) b.add('steel', forward(bolt(0.022, 0.02)), { at: [0.27 * Math.cos((i * TAU) / 6), 0.27 * Math.sin((i * TAU) / 6), 2.02] });
  return b;
}

function shroud() {
  const b = bin(), at = [0, FAN_Y, 0];
  // The ring, with a rolled lip at the inlet.
  b.add('cast', revolve([[1.92, 1.1], [1.94, 1.112], [1.945, 1.135], [1.935, 1.158], [1.9, 1.17]].reverse(), { seg: 96, smooth: true }).rotateY(-Math.PI / 2), { at });
  b.add('cast', revolve([[1.36, 1.15], [1.86, 1.15], [1.86, 1.17], [1.9, 1.17]], { seg: 96 }).rotateY(-Math.PI / 2), { at });
  b.add('cast', revolve([[1.92, 1.1], [1.36, 1.1]], { seg: 96, smooth: true }).rotateY(-Math.PI / 2), { at, shade: (x, y, z) => mix(0.3, 0.8, (z - 1.4) / 0.5) });
  for (let i = 0; i < 24; i++) b.add('cast', bar(rounded([[-0.012, 1.14], [0.012, 1.14], [0.012, 1.185], [-0.012, 1.185]], 0.006), 1.4, 1.84, {}).rotateZ((i * TAU) / 24), { at });
  // Stator vanes and the alternator body behind the fan.
  for (let i = 0; i < 7; i++) b.add('dark', bar([[-0.02, 0.4], [0.02, 0.4], [0.02, 1.12], [-0.02, 1.12]], 1.32, 1.5, {}).rotateZ((i * TAU) / 7 + 0.2), { at, shade: () => 0.7 });
  b.add('dark', disk(0.42, 1.2, 1.5), { at, shade: () => 0.7 });
  b.add('black', face(arc(0, 0, 1.12, 0, TAU, 48), 1.22), { at, shade: () => 0.4 });
  // Glossy shell: round at the fan, then low and wide over the barrels.
  const shell = loft([
    { z: 1.42, y: FAN_Y, w: 1.165, h: 1.165, n: 2 },
    { z: 1.36, y: FAN_Y, w: 1.2, h: 1.2, n: 2 },
    { z: 1.2, y: FAN_Y - 0.01, w: 1.23, h: 1.21, n: 2.05 },
    { z: 0.98, y: 1.8, w: 1.34, h: 1.12, n: 2.2 },
    { z: 0.7, y: 1.68, w: 1.56, h: 0.96, n: 2.5 },
    { z: 0.38, y: 1.52, w: 1.78, h: 0.76, n: 2.9 },
    { z: 0.05, y: 1.38, w: 1.86, h: 0.6, n: 3.4 },
    { z: -0.35, y: 1.29, w: 1.89, h: 0.5, n: 3.8 },
    { z: -1.7, y: 1.24, w: 1.89, h: 0.45, n: 4 },
    { z: -1.88, y: 1.22, w: 1.85, h: 0.4, n: 4 },
    { z: -1.96, y: 1.2, w: 1.74, h: 0.3, n: 4 },
    { z: -1.97, y: 1.2, w: 0.01, h: 0.01, n: 2 },
  ], 72), at0 = shell.attributes.position;
  for (let i = 0; i < at0.count; i++) if (at0.getZ(i) < 1.3) at0.setY(i, Math.max(at0.getY(i), 0.915)); // It rests on the case.
  b.add('black', shell);
  // Clips and screws where the shell meets the ring.
  for (let i = 0; i < 10; i++) { const a = (i * TAU) / 10 + 0.3; b.add('steel', bolt(0.03, 0.03).rotateZ(a), { at: [1.235 * Math.cos(a), FAN_Y + 1.215 * Math.sin(a), 1.25] }); }
  return b;
}

// Belt between the crank pulley (radius R) and the fan pulley (radius r).
function belt(R = 0.53, r = 0.337) {
  const b = bin(), lean = Math.asin((R - r) / FAN_Y), pts = [];
  pts.push(...arc(0, 0, R, Math.PI - lean, TAU + lean, 36), ...arc(0, FAN_Y, r, lean, Math.PI - lean, 28));
  const inner = pts.map(([x, y], i) => { const a = pts[(i + pts.length - 1) % pts.length], c = pts[(i + 1) % pts.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); return [x - ((c[1] - a[1]) / l) * 0.035, y + ((c[0] - a[0]) / l) * 0.035]; });
  b.add('rubber', bar(pts, 1.932, 1.988, { holes: [inner.reverse()], crease: 0.5 }));
  return b;
}

// ---- Intake and exhaust, right-hand side; the left is the same turned by half a circle.
function stack() {
  const b = bin(), lean = 0.13;
  const up = (g) => g.rotateZ(Math.PI / 2).rotateZ(lean);
  const at = [INTAKE.port[0], 0.76, 0];
  b.add('cast', flange(0.04, 1), { at: [at[0], 0.776, 0] });
  nuts(b, at[0], 0.816, 1);
  b.add('cast', up(revolve([[0.05, 0.16], [0.05, 0.196], [0.34, 0.196], [0.36, 0.23], [0.42, 0.23], [0.42, 0.19]], { seg: 40 })), { at });
  b.add('steel', disk(0.03, -0.29, 0.29, 14), { at: [at[0] - 0.026, at[1] + 0.2, 0] });
  b.add('dark', disk(0.062, 0.205, 0.25, 24), { at: [at[0] - 0.026, at[1] + 0.2, 0], shade: () => 1.5 });
  // Fuel injector.
  b.add('dark', pipe([[0.18, 0.15, 0.09], [0.31, 0.23, 0.09], [0.44, 0.31, 0.09]], 0.034, 6, 12), { at, shade: () => 1.4 });
  b.add('bright', pipe([[0.4, 0.285, 0.09], [0.47, 0.332, 0.09]], 0.045, 2, 6), { at, shade: () => [0.95, 0.7, 0.35] });
  // Trumpet: a slow taper and a full rolled lip.
  const out = [[0.42, 0.205], [0.5, 0.205], [0.7, 0.208], [0.9, 0.222], [1.04, 0.248], [1.12, 0.282], [1.165, 0.32], [1.178, 0.345], [1.172, 0.364], [1.155, 0.368]];
  const inn = [[1.155, 0.368], [1.172, 0.364], [1.18, 0.342], [1.17, 0.31], [1.13, 0.265], [1.05, 0.228], [0.9, 0.2], [0.7, 0.187], [0.42, 0.183]];
  b.add('bright', up(revolve(out.slice(0, -1).concat([[1.155, 0.368]]), { seg: 52, smooth: true })), { at });
  b.add('bright', up(revolve(inn, { seg: 52, smooth: true })), { at, shade: (x, y) => mix(0.12, 1, (y - 1.35) / 0.55) });
  return b;
}

const STRAW = [[0.8, 0.58, 0.32], [0.62, 0.42, 0.42], [0.5, 0.5, 0.72], [0.72, 0.74, 0.8], [0.92, 0.9, 0.88]];
function headers(zs, end) {
  const b = bin(), [ex] = EXHAUST.port;
  // The front pipe runs furthest in, the middle one beside it and the rear one below both.
  const inner = (z) => [[ex - 0.06, -1.16, z - 0.1], [ex - 0.3, -1.33, z - 0.3], [1.62, -1.384, z - 0.62], [1.33, -1.384, z - 1], [1.289, -1.384, z - 1.4], [1.289, -1.384, end]];
  const beside = (z) => [[ex - 0.04, -1.16, z - 0.1], [ex - 0.2, -1.33, z - 0.3], [1.8, -1.384, z - 0.65], [1.6, -1.384, z - 1.05], [1.551, -1.384, z - 1.4], [1.551, -1.384, end]];
  const below = (z) => [[ex - 0.03, -1.2, z - 0.06], [ex - 0.14, -1.45, z - 0.2], [1.85, -1.61, z - 0.42], [1.55, -1.64, z - 0.62], [1.42, -1.611, end + 0.12], [1.42, -1.611, end]];
  zs.forEach((z, i) => {
    const g = pipe([[ex, -0.8, z], [ex + 0.005, -0.94, z - 0.01], ...[inner, beside, below][i](z)], 0.126, 64, 18);
    b.add('pipe', g, { shade: (x, y, w) => { const d = Math.max(0, Math.hypot(x - ex, y + 0.78, w - z) - 0.06) * 2.1, j = Math.min(3, Math.floor(d)), f = Math.min(1, d - j), a = STRAW[j], c = STRAW[j + 1]; return a.map((v, n) => mix(v, c[n], f)); } });
    b.add('steel', flange(0.045, -1), { at: [ex, -0.776, z] });
    const held = bin(); nuts(held, ex, -0.821, -1);
    b.add('steel', held.geometry('steel'), { at: [0, 0, z] });
  });
  // Collector and tail pipe.
  const c = revolve([[0, 0.27], [0, 0.285], [0.12, 0.285], [0.6, 0.165], [1.0, 0.165], [1.04, 0.175], [1.04, 0.15], [0.7, 0.145]], { seg: 40 }).rotateY(Math.PI / 2);
  b.add('pipe', c, { at: [1.42, -1.46, end + 0.12], shade: () => 0.9 });
  return b;
}

// ---- Assembly. `pause` is called whenever another part is in place, and lets the page breathe.
export async function buildEngine(parent, materials, pause) {
  mats = materials;
  const root = new THREE.Group();
  parent.add(root);
  const group = (name, out, from, to, spin = 0) => {
    const g = new THREE.Group();
    g.name = name;
    g.userData = { out: new THREE.Vector3(...out), from, to, spin };
    root.add(g);
    return g;
  };
  const g = {
    case: group('case', [0, 0, 0], 0, 0.1),
    barrelsR: group('barrelsR', [1.9, 0, 0], 0.02, 0.5),
    barrelsL: group('barrelsL', [-1.9, 0, 0], 0.06, 0.54),
    headsR: group('headsR', [4.6, 0, 0], 0.14, 0.7),
    headsL: group('headsL', [-4.6, 0, 0], 0.18, 0.74),
    stacksR: group('stacksR', [1.6, 4.2, 0], 0.34, 0.9),
    stacksL: group('stacksL', [-1.6, 4.2, 0], 0.38, 0.94),
    pipesR: group('pipesR', [1.2, -3.4, -0.6], 0.26, 0.86),
    pipesL: group('pipesL', [-1.2, -3.4, -0.6], 0.3, 0.9),
    front: group('front', [0, 3.2, 2.8], 0.3, 1),
    crank: group('crank', [0, 0, 1.2], 0, 0.4),
    pistons: group('pistons', [0, 0, 0], 0, 0.45),
    valves: group('valves', [4.6, 0, 0], 0.14, 0.7),
  };

  crankcase().into(g.case);
  await pause();
  const barrelsR = bin(), headsR = bin(), headsL = bin();
  cutaway(barrelsR, headsR);
  plug(headsR, [0, -0.01, CUT]);
  const right = RIGHT.slice(1).map((z) => place(0, 0, z)), left = LEFT.map((z) => place(0, 0, z, Math.PI));
  barrelsR.into(g.barrelsR);
  barrel().into(g.barrelsR, right);
  barrel().into(g.barrelsL, left);
  head().into(g.headsR, right);
  head().into(g.headsL, left);
  await pause();

  // Cam covers run the length of each bank. Behind the cut only the shell of the right one
  // is drawn, so its inside stays open to the camera.
  const line = coverLine();
  const cover = (b, z0, z1, s) => {
    b.add('cast', bar(line, z0, z1, { bevel: 0.02, crease: 0.5 }), { turn: s < 0 ? [0, Math.PI, 0] : null, shade: (x) => (Math.abs(x) < 2.85 ? 0.8 : 1) });
    for (let i = 0; i < 9; i++) for (const y of [0.88, -0.92]) {
      b.add('steel', bolt(0.03, 0.03).rotateZ((Math.sign(y) * Math.PI) / 2), { at: [s * 2.66, y - Math.sign(y) * 0.004, s * mix(z0 + 0.12, z1 - 0.12, i / 8)] });
    }
  };
  cover(headsR, -1.78, 0.86, 1);
  // It is open towards the head, where the valve springs come through.
  const wall = 0.05, inside = coverLine(false, 2.2), shell = (x, y) => Math.max(polygon(line, x, y), 2.5 - x, -(polygon(inside, x, y) + wall));
  for (const { outer, holes } of contour(shell, [2.45, 3.08], [-0.97, 0.93], 0.01)) {
    headsR.add('cast', split(outer, 0.86, CUT - 0.001, holes).sides, { shade: (x, y) => (polygon(line, x, y) < -wall / 2 ? 0.3 : 1) });
    headsR.add('bone', face(outer, CUT + 0.0015, holes));
  }
  cover(headsL, -1.6, 1.98, -1);
  const cap = [[0, 0], [0, 0.17], [0.03, 0.17], [0.03, 0.12], [0.02, 0.12], [0.02, 0]];
  for (const y of [0.527, -0.562]) headsL.add('steel', forward(revolve(cap, { seg: 36 })), { at: [-2.74, y, 1.6] });

  // Plug leads run from the distributor behind the fan to the valley of each cover.
  for (const [zs, s, b, home, fires] of [[RIGHT, 1, headsR, g.headsR, FIRES.right], [LEFT, -1, headsL, g.headsL, FIRES.left]]) zs.forEach((z, i) => {
    const y = -0.01;
    if (z !== CUT) b.add('rubber', revolve([[2.8, 0.074], [2.86, 0.074], [2.9, 0.064], [3.06, 0.06], [3.1, 0.03]], { seg: 16 }), { turn: s < 0 ? [0, Math.PI, 0] : null, at: [0, y, z] });
    const tube = pipe([[s * 1.84, 1.36, z - 0.72], [s * 2.55, 1.32 + i * 0.03, z - 0.6], [s * 3.0, y + 1.16, z - 0.42], [s * 3.16, y + 0.75, z - 0.26], [s * 3.24, y + 0.26, z - 0.12], [s * 3.2, y + 0.02, z - 0.03], [s * 3.06, y, z]], 0.026, 48, 8);
    const { uv } = tube.attributes;
    for (let k = 0; k < uv.count; k++) uv.setY(k, fires[i]);
    const lead = new THREE.Mesh(tube, mats.lead);
    lead.castShadow = lead.receiveShadow = true;
    home.add(lead);
  });
  headsR.into(g.headsR);
  headsL.into(g.headsL);
  await pause();

  stack().into(g.stacksR, RIGHT.map((z) => place(0, 0, z)));
  stack().into(g.stacksL, LEFT.map((z) => place(0, 0, z, Math.PI)));
  // Fuel rail and throttle linkage.
  for (const [zs, s, home] of [[RIGHT, 1, g.stacksR], [LEFT, -1, g.stacksL]]) {
    const b = bin(), z0 = Math.min(...zs) - 0.35, z1 = Math.max(...zs) + 0.42;
    b.add('steel', disk(0.017, z0, z1, 10), { at: [s * 2.49, 1.22, 0] });
    b.add('bright', disk(0.032, z0, z1 - 0.1, 14), { at: [s * 2.7, 1.115, 0], shade: () => [0.95, 0.72, 0.38] });
    for (const z of zs) b.add('steel', pipe([[s * 2.49, 1.22, z + 0.3], [s * 2.36, 1.1, z + 0.3], [s * 2.214, 0.96, z + 0.275]], 0.02, 6, 8));
    b.into(home);
  }

  // Both sets of headers run to the back, so the left set is a mirror image.
  headers(RIGHT, -2.1).into(g.pipesR);
  const leftPipes = bin(), pattern = headers(LEFT, -2.1);
  for (const name of pattern.parts.keys()) leftPipes.parts.set(name, [mirrored(pattern.geometry(name))]);
  leftPipes.into(g.pipesL);
  await pause();

  const spinning = new THREE.Group();
  fan().into(spinning);
  spinning.position.y = FAN_Y;
  shroud().into(g.front);
  belt().into(g.front);
  const noseGroup = new THREE.Group();
  nose().into(noseGroup);
  g.front.add(spinning, noseGroup);

  crank().into(g.crank);
  await pause();

  // Pistons and rods. Only two are visible once the engine is together, so the rest are
  // drawn while it is still in pieces.
  const cylinders = [
    { side: 1, z: RIGHT[0], phase: 0 }, { side: -1, z: LEFT[0], phase: 360 },
    { side: 1, z: RIGHT[1], phase: -240 }, { side: -1, z: LEFT[1], phase: 120 },
    { side: 1, z: RIGHT[2], phase: 240 }, { side: -1, z: LEFT[2], phase: -120 },
  ];
  const slots = cylinders.map(() => new THREE.Matrix4());
  const pistonParts = piston().into(g.pistons, slots), rodParts = rod().into(g.pistons, slots);

  // Valve gear of the cut cylinder.
  const gear = [INTAKE, EXHAUST].map((v) => {
    const frame = new THREE.Group(), moving = new THREE.Group(), spring = new THREE.Group(), cam = new THREE.Group();
    frame.position.set(DOME.x, 0, CUT);
    frame.rotation.z = v.angle;
    const tone = v === EXHAUST ? [0.74, 0.62, 0.55] : 1;
    bin()
      .add('steel', revolve([[0.504, 0], [0.504, v.r - 0.012], [0.512, v.r], [0.528, v.r]], { seg: 44 }), { shade: () => tone })
      .add('steel', revolve([[0.528, v.r], [0.548, v.r * 0.8], [0.58, v.r * 0.5], [0.63, v.r * 0.26], [0.7, 0.036], [0.78, 0.03], [1.0, 0.03]], { seg: 32, smooth: true }), { shade: () => tone })
      .add('dark', revolve([[0.99, 0.05], [0.99, 0.122], [1.004, 0.122], [1.02, 0.08], [1.02, 0.03]], { seg: 28 }), { shade: () => 1.6 })
      .add('bright', revolve([[1.018, 0], [1.018, 0.13], [1.0395, 0.13], [1.0395, 0]], { seg: 36 }))
      .into(moving);
    const coil = [];
    for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * TAU * 5.4; coil.push([t, Math.cos(a) * 0.1, Math.sin(a) * 0.1]); }
    bin().add('bright', wire(coil, 0.0155), { shade: () => [1, 0.86, 0.6] }).into(spring);
    const c = v.on(1.0395 + CAM.base);
    cam.position.set(c[0], c[1], CUT);
    const lobe = contour((x, y) => hull(x, y, CAM), [-0.16, 0.24], [-0.16, 0.16], 0.006)[0].outer;
    bin()
      .add('bright', bar(lobe, -0.075, 0.075, { bevel: 0.008, crease: 0.35 }))
      .add('steel', disk(0.062, -0.3, 0.13)).add('dark', disk(0.03, 0.13, 0.134))
      .into(cam);
    frame.add(moving, spring);
    g.valves.add(frame, cam);
    return { v, moving, spring, cam };
  });

  const m = new THREE.Matrix4(), turnY = new THREE.Matrix4().makeRotationY(Math.PI);
  const spread = { value: 0 };

  // Puts every moving part where the crank angle (in degrees) says it is. `sparks` is how
  // brightly the plug leads glow.
  function turn(deg, fanDeg, sparks = 0) {
    const a = -deg * RAD;
    spark.value.set(((deg % 720) + 720) % 720, sparks);
    g.crank.rotation.z = a;
    noseGroup.rotation.z = a;
    spinning.rotation.z = -(fanDeg ?? deg * 1.6) * RAD;
    const n = spread.value > 0.001 ? 6 : 2;
    for (const p of pistonParts) p.count = n;
    for (const p of rodParts) p.count = n;
    for (let i = 0; i < n; i++) {
      const { side, z, phase } = cylinders[i], r = (deg + phase) * RAD, x = pinAt(r), away = spread.value * 2.9;
      m.makeTranslation(x + away, 0, side * z);
      if (side < 0) m.premultiply(turnY);
      for (const p of pistonParts) p.setMatrixAt(i, m);
      const px = THROW * Math.cos(r), py = -THROW * Math.sin(r) * side, tilt = Math.atan2(-py, x - px);
      m.makeRotationZ(tilt).setPosition(px + away * 0.72, py, side * z);
      if (side < 0) m.premultiply(turnY);
      for (const p of rodParts) p.setMatrixAt(i, m);
    }
    for (const p of [...pistonParts, ...rodParts]) p.instanceMatrix.needsUpdate = true;
    for (const { v, moving, spring, cam } of gear) {
      const l = liftAt(v, deg);
      moving.position.x = -l;
      spring.position.x = 0.803;
      spring.scale.x = 0.187 - l;
      cam.rotation.z = v.angle + Math.PI + (wrap(deg - v.peak) / 2) * RAD;
    }
  }

  // Positions the groups between flown apart (0) and assembled (1), and moves whatever hides
  // the cut cylinder out of the way as `open` goes to 1.
  const ease = (t) => 1 - (1 - t) ** 4, wide = new THREE.Vector3(1, 1, 1);
  // The shroud is flat below, so the cut meets all of it at once. Its shadow grows as it comes down.
  for (const mesh of g.front.children) mesh.onBeforeShadow = () => mesh.modelViewMatrix.scale(wide);
  function assemble(t, open) {
    for (const part of Object.values(g)) {
      const { out, from, to } = part.userData, k = 1 - ease(Math.min(1, Math.max(0, (t - from) / (to - from))));
      part.position.copy(out).multiplyScalar(k);
    }
    spread.value = 1 - ease(Math.min(1, t / 0.45));
    const o = open * open * (3 - 2 * open);
    wide.x = wide.z = Math.max(0.001, 1 - smooth(0.3, 0.88, o));
    g.front.position.y += o * 3.6;
    g.front.position.z += o * 0.8;
    g.pipesR.position.y -= o * 2.6;
    g.pipesL.position.y -= o * 2.6;
    g.front.visible = o < 0.995;
    g.pipesR.visible = g.pipesL.visible = o < 0.995;
  }

  return { root, groups: g, materials: mats, turn, assemble };
}

// The egg shape of a cam: the hull of its base circle and its nose.
function hull(x, y, { base, nose, reach }) {
  // Distance to the hull of two circles: project on the slanted flank where it applies.
  y = Math.abs(y);
  const s = (base - nose) / reach, c = Math.sqrt(1 - s * s), k = -y * s + x * c;
  if (k < 0) return Math.hypot(x, y) - base;
  if (k > reach * c) return Math.hypot(x - reach, y) - nose;
  return x * s + y * c - base;
}

const wire = (pts, r) => pipe(pts, r, 220, 7);
