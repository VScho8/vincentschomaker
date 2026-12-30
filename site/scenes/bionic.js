// The Bionic Wrench as shapes and motion, without anything to look at yet. The outlines follow
// the report's drawings of the two arms: the pivot is at 0, 0, the handles point to -x, and z
// runs through the stack of outer plate, two inner plates, outer plate.
import { rounded, arc, contour, disc, box, link, blend } from '../geometry.js';
import { lerp, inv, clamp, smooth } from '../kit.js';

export const RAD = Math.PI / 180;
// Half thicknesses, from the middle of the stack: inner plates, outer plates, jaws.
export const Z = { inner: [0.003, 0.088], outer: [0.098, 0.183], jaw: [0.096, 0.192] };
export const JAWS = [30, 90, 150, 210, 270, 330];         // directions of the six slots
export const OPEN = 27, SHUT = 2;                         // degrees between the arms' two end positions
export const HEAD = [0, 120, 240].map((a) => [0.84 * Math.cos(a * RAD), 0.84 * Math.sin(a * RAD)]);
export const GRIP = [[-3.655, 0.74], [-6.155, 0.87]];     // rivets in the outer handle, each with a spacer
export const NECK = [[-2.59, 1.62], [-5.59, 1.62]];       // rivets that hold the inner plates together
export const BOLT = 0.3;                                  // half the width across the flats of the bolt

// The cam: how far out a jaw's pin sits when the arms are `deg` apart.
export const pinAt = (deg) => Math.min(0.84, 0.6 + 0.008 * deg);
export const JAW = { wide: 0.235, long: 0.46, base: 0.085, pin: 0.37 }; // pin: from the gripping face
export const faceAt = (deg) => pinAt(deg) - JAW.pin;
export const degAt = (face) => (face + JAW.pin - 0.6) / 0.008;
// The outer arm turns one way and the inner one the other, so the pair stays symmetrical.
export const outerTurn = (deg) => (15.85 + deg / 2) * RAD;
export const innerTurn = (deg) => (15.85 - deg / 2) * RAD;

const at = (r, a) => [r * Math.cos(a * RAD), r * Math.sin(a * RAD)];
const ring = (r, a0, a1, n) => arc(0, 0, r, a0 * RAD, a1 * RAD, n).map(([x, y]) => [x, y, 0]);
const hole = ([x, y], r) => arc(x, y, r, 0, Math.PI * 2, 14).slice(0, -1);

export const outer = {
  line: rounded([[-6.5, 1.15, 0.06], [-0.36, 1.15, 0.3], ...ring(1, 73.5, -135, 44), [-2, 0.59, 0.85], [-6.3, 0.59, 0.42], [-6.62, 0.95, 0.2]], 0, true, 9),
  holes: [
    // Six slots for the jaws, joined by the opening in the middle.
    rounded(JAWS.flatMap((a) => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD), p = (u, v) => [u * c - v * s, u * s + v * c]; return [[...p(0.405, -0.138), 0.03], [...p(0.915, -0.138), 0.05], [...p(0.915, 0.138), 0.05], [...p(0.405, 0.138), 0.03]]; }), 0, true, 3),
    ...HEAD.map((p) => hole(p, 0.05)), ...GRIP.map((p) => hole(p, 0.05)),
  ],
};

// A cam slot in the inner plate: it spirals outwards to move the jaw. Every second one carries on
// at a constant radius, which leaves room for one of the head rivets.
const cam = (a, long) => {
  const path = Array.from({ length: long ? 34 : 18 }, (_, i) => { const d = lerp(-1, long ? 64 : 31, i / (long ? 33 : 17)); return [d, at(pinAt(d), a + d)]; });
  const side = (s) => path.map(([, p], i) => { const q = path[Math.min(path.length - 1, i + 1)][1], o = path[Math.max(0, i - 1)][1], dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy); return [p[0] - (s * 0.058 * dy) / l, p[1] + (s * 0.058 * dx) / l]; });
  const cap = (p, from) => arc(p[0], p[1], 0.058, from, from + Math.PI, 6).slice(1, -1), ang = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]), n = path.length, r = side(-1), l = side(1);
  return [...r, ...cap(path[n - 1][1], ang(path[n - 2][1], path[n - 1][1]) - Math.PI / 2), ...l.reverse(), ...cap(path[0][1], ang(path[0][1], path[1][1]) + Math.PI / 2)];
};
export const inner = {
  line: rounded([[-6.32, 1.37, 0.14], [-1.71, 1.37, 0.25], [-1.71, 0.4, 0.02], [-1.62, 0.41, 0.03], [-1.35, 0.45, 0.08], [-1.1, 0.42, 0.12], [-1.03, 0.1, 0.1], ...ring(1, 185, 427.1, 52), [-1.88, 1.88, 0.2], [-3.7, 1.88, 0.02], [-3.74, 1.8, 0.02], [-4, 1.8, 0.02], [-4.04, 1.88, 0.02], [-5.86, 1.88, 0.5], [-6.44, 1.6, 0.24]], 0, true, 7),
  holes: [
    // The opening, with six shallow notches that take the jaws when they are wide open.
    Array.from({ length: 144 }, (_, i) => { const a = i * 2.5, d = Math.abs((((a - 55 + 30) % 60) + 60) % 60 - 30); return at(lerp(0.552, 0.505, smooth(17.5, 21, d)), a); }),
    ...JAWS.map((a, i) => cam(a, i % 2 === 1)), ...NECK.map((p) => hole(p, 0.05)),
  ],
};

export const jawArm = rounded([[0, -0.068, 0], [0.055, -0.1175, 0], [JAW.long, -0.1175, 0.045], [JAW.long, 0.1175, 0.045], [0.055, 0.1175, 0], [0, 0.068, 0]], 0, true, 4);
export const jawBase = [[0, -0.068], [0.055, -0.1175], [JAW.base, -0.1175], [JAW.base, 0.1175], [0.055, 0.1175], [0, 0.068]];

// ---- The spring: a strip bent into a V. Its bend sits under the far spacer, the short leg hooks
// over the near spacer, and the long leg pushes against the corner of the inner arm. That push is
// what opens the wrench. All of it lies between the two outer plates, in the outer arm's frame.
const [A, B] = GRIP;
export const SPRING = { wide: 0.16, thick: 0.03 };
const START = [B[0] - 0.115, B[1] - 0.137];
const corner = (deg) => spin([-1.708, 0.4], -deg * RAD);
function spin([x, y], a) { return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; }
const relaxed = {
  long: [[0, 0.018], [0.4, 0.07], [2.65, 0.25], [5, 0.66]],
  short: [[0, -0.018], [0.4, -0.11], [1.4, -0.31], [2.5, -0.55], [2.6, -0.57], [2.66, -0.63], [2.68, -0.72]],
};
const seated = (deg) => {
  const [x, y] = corner(deg), from = [A[0], A[1] + 0.168], slope = (y - 0.026 - from[1]) / (x - from[0]), hook = (a) => [A[0] + 0.125 * Math.cos(a * RAD), A[1] + 0.125 * Math.sin(a * RAD)];
  return {
    long: [START, [B[0], B[1] - 0.12], [B[0] + 0.7, lerp(B[1] - 0.12, from[1], 0.3)], [A[0] - 0.7, lerp(B[1] - 0.12, from[1], 0.78)], from, [lerp(from[0], x, 0.5), lerp(from[1], y - 0.026, 0.5) + (0.09 - slope) * 0.12], [x, y - 0.03], [x + 0.6, y - 0.03 + 0.6 * Math.min(slope - 0.12, -Math.tan(deg * RAD))]],
    short: [[START[0], START[1] - 0.034], [B[0], B[1] - 0.156], [B[0] + 0.7, lerp(B[1] - 0.156, A[1] + 0.12, 0.3)], [A[0] - 0.7, lerp(B[1] - 0.156, A[1] + 0.12, 0.8)], hook(95), hook(65), hook(35), hook(5)],
  };
};
// The point at a given length along a smooth line. Before its start the line runs straight on.
function ruler(list) {
  const run = [0]; for (let i = 1; i < list.length; i++) run.push(run[i - 1] + Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1]));
  const slope = list.slice(1).map((p, i) => [0, 1].map((k) => (p[k] - list[i][k]) / (run[i + 1] - run[i])));
  const at = (l) => {
    if (l < 0) return [list[0][0] + l, list[0][1]];
    const i = Math.min(list.length - 2, run.findLastIndex((r) => r <= l)), d = run[i + 1] - run[i], u = Math.min(1, (l - run[i]) / d), u2 = u * u, u3 = u2 * u, s = slope[i], a = slope[i - 1] ?? s, b = slope[i + 1] ?? s;
    return [0, 1].map((k) => (2 * u3 - 3 * u2 + 1) * list[i][k] + ((u3 - 2 * u2 + u) * d * (a[k] + s[k])) / 2 + (3 * u2 - 2 * u3) * list[i + 1][k] + ((u3 - u2) * d * (s[k] + b[k])) / 2);
  };
  return { at, length: run[run.length - 1] };
}
const LONG = 4.98, SHORT = ruler(seated(OPEN).short).length;
// The middle line of the strip, from the hook around the bend to the long end. `free` is 1 while it
// lies on the bench and 0 once it is squeezed shut; `out` is how far it still sticks out of the handle.
export function springLine(deg, free = 0, out = 0) {
  const now = seated(deg), leg = (name, n, length) => {
    const path = ruler(now[name]), rest = ruler(relaxed[name]);
    return Array.from({ length: n + 1 }, (_, i) => { const l = (length * i) / n, p = path.at(l - out), q = rest.at((l / length) * rest.length); return [lerp(p[0], q[0] + START[0] - out, free), lerp(p[1], q[1] + START[1] - 0.017, free)]; });
  };
  return [...leg('short', 44, SHORT).reverse(), ...leg('long', 34, LONG)];
}

// ---- The tooling, drawn around the open wrench: three printed fixtures and the standoff. Every
// part here is a list of blocks { line, holes, z: [from, to] }, pins are { at, r, z }. Tracing the
// blocks of a tool takes a while, so that is only done when they are asked for.
export const CENTRE = [-2.75, -0.5]; // the middle of the open wrench; the flips turn about it
const OUT = outerTurn(OPEN), IN = innerTurn(OPEN), onOuter = (x, y) => spin([x, y], OUT), onInner = (x, y) => spin([x, y], IN);
const neck = NECK.map((p) => onInner(...p)), grip = GRIP.map((p) => onOuter(...p)), head = HEAD.map((p) => onOuter(...p)), jawPin = JAWS.map((a) => onOuter(...at(pinAt(OPEN), a)));
const local = (f, a) => (x, y) => f(x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a));
const innerArm = local((x, y) => blend(blend(disc(x, y, 0, 0, 1.01), link(x, y, -1.95, 1.5, -0.2, 0.1, 0.38, 0.9), 0.1), box(x, y, -6.38, -1.7, 1.34, 1.91, 0.18), 0.12), IN);
const outerArm = local((x, y) => blend(blend(disc(x, y, 0, 0, 1.01), link(x, y, -2.2, 0.87, -0.1, 0, 0.3, 0.95), 0.1), box(x, y, -6.6, -1.9, 0.56, 1.18, 0.22), 0.12), OUT);
const innerGrip = local((x, y) => box(x, y, -6.28, -2.3, 1.42, 1.83, 0.12), IN), outerGrip = local((x, y) => box(x, y, -6.42, -3.1, 0.6, 1.08, 0.12), OUT);
const both = (x, y) => Math.min(innerArm(x, y), outerArm(x, y)), wideBoth = (x, y) => Math.min(both(x, y) - 0.08, disc(x, y, 0, 0, 1.15));
const cut = (f, z, holes = []) => contour(f, [-7, 1.8], [-3.6, 2.6], 0.04).map(({ outer: line, holes: inside }) => ({ line, z, holes: [...inside, ...holes.map(([p, r]) => hole(p, r))] }));
const round = (list, r) => list.map((p) => [p, r]);

// Under each fixture runs a track that slides over a pin in the riveter's table. It has a stop at
// every rivet, so nobody has to aim. `ride` is the way along it, one whole number per rivet.
const mix2 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
const rides = [
  (s) => mix2(neck[0], neck[1], s),
  (s) => (s < 1 ? mix2(grip[1], grip[0], s) : s < 2 ? mix2(grip[0], head[1], s - 1) : onOuter(...at(0.84, 120 * (s - 1)))),
  (s) => onOuter(...at(pinAt(OPEN), 30 + 60 * s)),
];
const trackOf = (ride, n) => { const p = Array.from({ length: n * 8 + 1 }, (_, i) => ride(i / 8)); return (x, y) => { let d = 9; for (let i = 1; i < p.length; i++) d = Math.min(d, link(x, y, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], 0.135)); return d; }; };
const LAND = [0, 1.28, 0]; // where on the track a fixture touches down
const FACE = [0.092, 0.195, 0.197], DEEP = [0.79, 0.62, 0.62], GROOVE = 0.16;
// A fixture's body on one side of the wrench (side 1 is +z), the steel dowels in it and its pins. A pin or
// a post at its rim is one piece with it over its whole depth, as in the CAD model.
function fixture(k, side, shape, rivets, extra) {
  const floor = FACE[k] + DEEP[k] - GROOVE, end = FACE[k] + DEEP[k], track = trackOf(rides[k], rivets.length - 1), z = (a, b) => (side > 0 ? [a, b] : [-b, -a]);
  const rim = extra.pins.filter(([p, r]) => shape(...p) > -r), f = (x, y) => (extra.posts ?? []).reduce((d, { from, to, r }) => blend(d, link(x, y, ...from, ...to, r + 0.012), 0.08), rim.reduce((d, [p, r]) => blend(d, disc(x, y, ...p, r + 0.012), 0.08), shape(x, y)));
  return {
    side, end,
    blocks: () => [...cut(f, z(FACE[k], floor), [...round(rivets, 0.19), ...(extra.holes ?? [])]), ...cut((x, y) => { const d = f(x, y); return d > 0.1 ? d : Math.max(d, -track(x, y)); }, z(floor, end)), ...(extra.pads ?? []).flatMap(([g, from, holes]) => cut(g, z(from, FACE[k]), holes)), ...(extra.posts ?? [])],
    dowels: rivets.map((p) => ({ at: p, r: 0.186, z: z(extra.dowel, floor + 0.004) })),
    pins: extra.pins.map(([p, r, to]) => ({ at: p, r, z: z(to, FACE[k] + 0.02) })),
  };
}
const bean = (f, [x0, y], x1, r) => ({ line: rounded([[x0 - r, y - r, r], [x1 + r, y - r, r], [x1 + r, y + r, r], [x0 - r, y + r, r]], 0, true, 8).map((p) => f(...p)), holes: [] });
// The outer arm fixture also has long posts that hold the two handles from both sides.
const posts = [[onOuter, [-5.9, 1.38], -4.8], [onOuter, [-5.5, 0.36], -4.3], [onInner, [-5.4, 2.1], -4.4], [onInner, [-5.6, 1.14], -4.4]].map(([f, p, x]) => ({ ...bean(f, p, x, 0.2), z: [-FACE[1] - 0.02, 0.12], from: f(...p), to: f(x, p[1]), r: 0.2 }));
export const TOOLS = [
  fixture(0, 1, innerArm, neck, { dowel: 0.147, pins: [[[0, 0], 0.47, -0.08], [onInner(-4.4, 2.16), 0.26, -0.12], [onInner(-4.4, 1.09), 0.26, -0.12]] }),
  fixture(1, -1, wideBoth, [...head, ...grip], { dowel: 0.242, pads: [[innerGrip, 0.091, round(neck, 0.14)]], pins: [-75, -17, 40].map((a) => [at(1.33, a), 0.3, -0.12]), posts }),
  fixture(2, 1, wideBoth, jawPin, { dowel: 0.2, holes: round([...head, ...grip], 0.13), pads: [[innerGrip, 0.091, round(neck, 0.14)]], pins: [[[0, 0], 0.42, -0.14], [onOuter(-4.1, 1.34), 0.16, -0.14], [onOuter(-4.7, 0.4), 0.16, -0.14], [onInner(-4.7, 2.07), 0.16, -0.14], [onInner(-4.4, 1.18), 0.16, -0.14]] }),
  {
    side: 1, end: 0.6, dowels: [],
    blocks: () => [...cut((x, y) => both(x, y) + 0.06, [0.092, 0.6], [...round(neck, 0.14), ...round([...head, ...grip], 0.075), [CENTRE, 0.15]]), ...cut(outerGrip, [-0.094, 0.092], round(grip, 0.075))],
    pins: [{ at: [0, 0], r: 0.38, z: [-0.14, 0.12] }, { at: onInner(-2.09, 0.99), r: 0.34, z: [-0.06, 0.12] }],
  },
];

// ---- The timetable, in beats that follow one another. `gap` moves a beat against the one before. At the
// end of a step (see wrench.js) everything has come to rest, so nothing may overlap there.
const beats = {}; let clock = 0;
const beat = (name, length, gap = 0) => { beats[name] = [clock + gap, clock + gap + length]; clock += gap + length; };
beat('lift', 1.4); beat('unspring', 1.5, -0.4); beat('pull', 1.2, -0.3); beat('unjaw', 3.2, -0.3); beat('split', 1.6, -0.3); beat('spread', 5); beat('measure', 5);
beat('inner', 2.4); beat('short', 1.5, -0.3); beat('on1', 1.8); beat('flip1', 2.4); beat('ram1', 3); beat('off1', 1.9); beat('stand', 1.8, -0.7); beat('seat', 1.1, -0.2);
beat('plateA', 1.9); beat('long', 2.6, -0.4); beat('on2', 1.8); beat('flip2', 2.4); beat('unstand', 1.6); beat('spacer', 1.8); beat('plateB', 1.9, -0.3); beat('jaw', 5.6); beat('pin', 2.8, -0.7); beat('ram2', 5); beat('off2', 1.9); beat('lay2', 1.3, -0.2);
beat('on3', 1.8); beat('flip3', 2.4); beat('ram3', 4.6); beat('off3', 1.9); beat('lay3', 1.3, -0.2); beat('spring', 3.8); beat('flex', 3); beat('over', 3); beat('down', 1.2, -0.2); beat('close', 1.5); beat('turn', 2.6); beat('rest', 0.8);
export const LENGTH = clock;
// Before the first beat comes the intro, in seconds: the wrench closes on a bolt, turns it, takes a second
// hold and turns it again. Then it lets go and is laid on the table, and the bolt goes to the side.
export const INTRO = 6.6;
const HOLD = Math.PI / 3, ASIDE = [-6.15, 2.5], early = (c, ...steps) => steps.reduce((sum, [a, b], i) => sum + (i % 2 ? -1 : 1) * smooth(a, b, c + INTRO), 0);
const held1 = (c) => early(c, [0.5, 1.1], [2, 2.3], [2.8, 3.2], [4.1, 4.4]), turned1 = (c) => early(c, [1.15, 2]) + early(c, [3.25, 4.1]), swung = (c) => 1 - early(c, [1.15, 2], [2.25, 2.85], [3.25, 4.1]);
export const clockAt = (t) => t * (t < 0 ? INTRO : LENGTH), when = (name) => beats[name];
const run = (name, c) => inv(...beats[name], c), ease = (name, c) => smooth(...beats[name], c);

// ---- The stack: the wrench as far as it is built, with whatever holds it. `at` is the point of the
// wrench that is right under the riveter.
export const TABLE = 0.9;
// Between the stations it lies on the table itself: the whole wrench, and the two inner plates with one rivet beside the rim.
const LAID = TABLE + 0.242, PAIR = [-1.65, 0.53], seatOf = (k) => TABLE + TOOLS[k].end, ALOFT = 3.75, brisk = (u) => smooth(0, 0.55, u), atOnce = (u) => (u >= 1 ? 1 : 0);
const MOVES = [
  ['lift', { z: 3.5 }], ['spread', { z: TABLE + 0.092, at: PAIR }, atOnce],
  ['flip1', { z: seatOf(0), flip: Math.PI, at: rides[0](LAND[0]) }], ['ram1', {}], ['off1', { z: 3.3, at: CENTRE }, brisk], ['seat', { z: seatOf(3) }],
  ['flip2', { z: seatOf(1), flip: Math.PI * 2, at: rides[1](LAND[1]) }], ['ram2', {}], ['off2', { z: 2.9, at: CENTRE }, brisk], ['lay2', { z: LAID }],
  ['flip3', { z: seatOf(2), flip: Math.PI * 3, at: rides[2](LAND[2]) }], ['ram3', {}], ['off3', { z: 2.9, at: CENTRE }, brisk], ['lay3', { z: LAID }],
  ['over', { z: 2.7, at: [0, 0] }, brisk], ['down', { z: TABLE + 0.36 }],
];
const HITS = { ram1: 2, ram2: 5, ram3: 6 }, ORDER = { ram1: [0, 1], ram2: [4, 3, 1, 2, 0], ram3: [0, 1, 2, 3, 4, 5] };
// The riveter: how far along the track the fixture is, and how far down the tool has come.
function strike(name, c) {
  const [a, b] = beats[name], n = HITS[name], u = ((c - a - 0.5) / (b - a - 0.9)) * n, i = clamp(Math.floor(u), 0, n - 1), f = u - i;
  return { s: lerp(i ? i - 1 : LAND[name[3] - 1], i, smooth(0, 0.42, f)), press: smooth(0.42, 0.66, f) * (1 - smooth(0.74, 0.98, f)), near: smooth(a, a + 0.7, c) * (1 - smooth(b - 0.6, b, c)), done: (j, squash) => (u - j > 0.66 ? 1 : u < j ? 0 : clamp(1 - (1 - smooth(0.42, 0.66, u - j)) / squash)) };
}
function stackAt(c) {
  if (c < 0) return { z: lerp(lerp(TABLE + 0.36, 3.1, early(c, [4.35, 5.1])), LAID, early(c, [5.5, 6.5])), flip: 0, at: mix2([0, 0], CENTRE, early(c, [4.85, 5.8])), yaw: HOLD * swung(c) };
  let s = { z: LAID, flip: 0, at: CENTRE, yaw: 0 };
  for (const [name, to, shape] of MOVES) {
    if (c < beats[name][0]) break;
    if (HITS[name]) { s = { ...s, at: rides[name[3] - 1](strike(name, c).s) }; continue; }
    const u = run(name, c), k = shape ? shape(u) : u * u * (3 - 2 * u), end = { ...s, ...to };
    // Straight up or down at the fixture, sideways only once it is clear of the pins.
    s = { ...end, z: lerp(s.z, end.z, k), at: mix2(s.at, end.at, to.flip || shape === atOnce ? k : smooth(0.5, 1, u)), yaw: 0 };
    // A flip goes up first, turns in the air and only then comes down on the table.
    if (to.flip) Object.assign(s, { z: lerp(lerp(end.from ?? s.z, ALOFT, smooth(0, 0.36, u)), to.z, smooth(0.64, 1, u)), flip: to.flip - Math.PI * (1 - smooth(0.14, 0.86, u)) });
    s.from = to.z ?? s.from;
  }
  s.yaw = 0.9 * ease('turn', c);
  return s;
}
export const degreesAt = (c) => OPEN - (OPEN - SHUT - 1) * Math.sin(run('flex', c) * Math.PI) ** 2 - (OPEN - degAt(BOLT)) * (c < 0 ? held1(c) : ease('close', c));

// Where something is: { x, y, z } on the bench with z up, then turned by yaw about the vertical,
// flipped over by `flip` and turned by `turn` about its own axis.
function onStack(c, [x, y], z, turn) {
  const s = stackAt(c), C = Math.cos(s.flip), S = Math.sin(s.flip), [px, py] = spin([x - s.at[0], C * (y - s.at[1]) - S * z], s.yaw);
  return { x: px, y: py, z: s.z + S * (y - CENTRE[1]) + C * z, yaw: s.yaw, flip: s.flip, turn };
}

// Where a point of a part ends up on the bench.
export function inPlace({ x, y, z, yaw, flip, turn }, [a, b, d]) {
  const [u, v] = spin([a, b], turn), C = Math.cos(flip), S = Math.sin(flip), [px, py] = spin([u, C * v - S * d], yaw);
  return [x + px, y + py, z + S * v + C * d];
}

// ---- The parts, each in a frame of its own whose z = 0 is the middle of the wrench.
const slab = (o, [a, b], up) => ({ ...o, z: up ? [a, b] : [-b, -a] }), rod = (r, a, b) => ({ at: [0, 0], r, z: [a, b] });
const armTurn = { in: innerTurn, out: outerTurn };
const PARTS = {}, put = (id, more) => { PARTS[id] = { blocks: [], pins: [], turn: 0, spot: () => [0, 0], ...more }; };
put('innerA', { arm: 'in', blocks: [slab(inner, Z.inner, false)], bench: [-3.95, -4.4, Math.PI, 0.088] });
put('innerB', { arm: 'in', blocks: [slab(inner, Z.inner, true)], bench: [3.95, -5.3, 0, -0.003] });
put('outerA', { arm: 'out', blocks: [slab(outer, Z.outer, false)], bench: [3.95, 5, 0, 0.183] });
put('outerB', { arm: 'out', blocks: [slab(outer, Z.outer, true)], bench: [-3.95, 5.3, Math.PI, -0.098] });
NECK.forEach((p, i) => put(`short${i}`, { arm: 'in', spot: () => p, pins: [rod(0.046, -0.188, 0.088), rod(0.1, 0.088, 0.143)], bench: [0.95 + 0.42 * i, -2.95, 0, 0.188] }));
[...HEAD, ...GRIP].forEach((p, i) => put(`long${i}`, { arm: 'out', spot: () => p, pins: [rod(0.046, -0.183, 0.283), rod(0.1, -0.238, -0.183)], bench: [1.9 + 0.42 * [4, 2, 3, 1, 0][i], -2.95, 0, 0.238] }));
GRIP.forEach((p, i) => put(`spacer${i}`, { arm: 'out', spot: () => p, blocks: [{ line: hole([0, 0], 0.1), holes: [hole([0, 0], 0.052)], z: [-0.096, 0.096] }], bench: [0.0 + 0.42 * i, -2.95, 0, 0.096] }));
JAWS.forEach((a, i) => {
  put(`jaw${i}`, { arm: 'out', turn: a * RAD, spot: (deg, face = faceAt(deg)) => at(face, a), blocks: [slab({ line: jawArm, holes: [hole([JAW.pin, 0], 0.045)] }, Z.jaw, true), slab({ line: jawArm, holes: [hole([JAW.pin, 0], 0.045)] }, Z.jaw, false), { line: jawBase, holes: [], z: [-0.1, 0.1] }], bench: [-4.75 + 0.74 * [2, 0, 1, 3, 5, 4][i], -2.95, 0, 0.192] });
  put(`pin${i}`, { arm: 'out', spot: (deg) => at(pinAt(deg), a), pins: [rod(0.042, -0.194, 0.194)], bench: [4.05 + 0.24 * [5, 3, 1, 0, 2, 4][i], -2.95, 0, 0.194] });
});
export { PARTS };

// ---- Every part's way through the timetable: a list of moves from one place to the next.
const ways = {}, go = (id, from, to, place, how = straight) => (ways[id] ??= []).push({ from, to, place, how });
const near = (a, b) => b - Math.PI * 2 * Math.round((b - a) / (Math.PI * 2)); // the same angle as b, next to a
function blendPose(p, q, u, w = u, v = w) {
  const f = near(q.flip, p.flip), t = near(q.turn, p.turn);
  return { x: lerp(p.x, q.x, u), y: lerp(p.y, q.y, u), z: lerp(p.z, q.z, u), yaw: lerp(p.yaw, q.yaw, u), flip: lerp(f, q.flip, w), turn: lerp(t, q.turn, v) };
}
function straight(p, q, u) { return blendPose(p, q, u * u * (3 - 2 * u)); }
// Up, across and down again. A part that has to land the other way up rolls over on the way.
const over = (lift) => (p, q, u) => ({ ...blendPose(p, q, smooth(0.2, 0.74, u), smooth(0.24, 0.6, u), smooth(0.3, 0.76, u)), z: lerp(lerp(p.z, Math.max(p.z, q.z + lift), smooth(0, 0.42, u)), q.z, smooth(0.6, 1, u)) });
const home = (id, dz = 0, face) => (c) => { const p = PARTS[id], deg = degreesAt(c), a = armTurn[p.arm](deg); return onStack(c, spin(p.spot(deg, face), a), dz, a + p.turn); };
const onBench = (id) => { const [x, y, turn, low] = PARTS[id].bench, pose = { x, y, z: low + 0.004, yaw: 0, flip: 0, turn }; return () => pose; };
const all = Object.keys(PARTS), start = (name, i = 0, step = 0) => beats[name][0] + i * step;

const EVER = -99;
for (const id of all) go(id, EVER, EVER, home(id));
// Apart: along the axis of the stack, in the only order that works.
const APART = { pin: 2.3, outerB: 0.8, spacer: 0.42, innerB: 0.13, short: 0.62, innerA: 0, outerA: -0.5, long: -1.2 }, high = (id) => APART[id] ?? APART[id.slice(0, -1)];
for (let i = 0; i < 6; i++) {
  go(`pin${i}`, start('pull', i, 0.06), start('pull', i, 0.06) + 0.9, home(`pin${i}`, high('pin0')));
  const a = start('unjaw', i, 0.46);
  go(`jaw${i}`, a, a + 0.42, home(`jaw${i}`, 0, 0.022)); go(`jaw${i}`, a + 0.42, a + 1.05, home(`jaw${i}`, 1.45, 0.022)); go(`jaw${i}`, a + 1.05, a + 1.4, home(`jaw${i}`, 1.45));
}
for (const id of all) if (high(id)) if (!id.startsWith('pin')) go(id, ...beats.split, home(id, high(id)));
['long0', 'long1', 'long2', 'long3', 'long4', 'outerA', 'innerA', 'innerB', 'spacer0', 'spacer1', 'short0', 'short1', 'outerB', ...[3, 2, 4, 1, 5, 0].map((i) => `jaw${i}`), ...[4, 5, 3, 0, 2, 1].map((i) => `pin${i}`)]
  .forEach((id, i) => { const a = start('spread', i < 5 ? i * 0.4 : i < 13 ? i : 13 + (i - 13) * 0.35, 0.17); go(id, a, a + 2.1, onBench(id), over(0.4)); });
// Together again, one station after the other.
const fetch = (id, from, length, place, lift = 1.3) => go(id, from, from + length, place, over(lift));
fetch('innerA', start('inner'), 1.7, home('innerA')); fetch('innerB', start('inner') + 0.7, 1.7, home('innerB'));
[0, 1].forEach((i) => fetch(`short${i}`, start('short', i, 0.3), 1.2, home(`short${i}`)));
fetch('outerA', start('plateA'), 1.9, home('outerA'));
[4, 3, 1, 2, 0].forEach((n, i) => fetch(`long${n}`, start('long', i, 0.3), 1.4, home(`long${n}`)));
[0, 1].forEach((i) => fetch(`spacer${i}`, start('spacer', i, 0.4), 1.4, home(`spacer${i}`)));
fetch('outerB', start('plateB'), 1.9, home('outerB'));
for (let i = 0; i < 6; i++) { const a = start('jaw', i, 0.74); fetch(`jaw${i}`, a, 1.5, home(`jaw${i}`, 0, 0.022)); go(`jaw${i}`, a + 1.5, a + 1.9, home(`jaw${i}`)); fetch(`pin${i}`, start('pin', i, 0.28), 1.4, home(`pin${i}`)); }

// The tools come from outside the picture and leave it again.
const withStack = (c) => onStack(c, [0, 0], 0, 0), held = (c0) => { const p = withStack(c0); return () => p; }, off = (x, z, flip) => () => ({ x, y: 0.5, z, yaw: 0, flip, turn: 0 });
const slide = (p, q, u) => ({ ...blendPose(p, q, smooth(0.2, 1, u)), z: p.z + 0.35 * smooth(0, 0.3, u) });
const tool = (k, arrive, flip, last, leave) => { const id = `tool${k}`; go(id, EVER, EVER, off(14, 5.5, flip)); go(id, ...beats[arrive], withStack, over(1.6)); go(id, beats[last][1], beats[last][1], held(beats[last][1])); go(id, beats[leave][0] + 0.5, beats[leave][1], off(14, 1.2, flip + Math.PI), slide); };
tool(0, 'on1', 0, 'ram1', 'off1'); tool(1, 'on2', Math.PI, 'ram2', 'off2'); tool(2, 'on3', Math.PI * 2, 'ram3', 'off3');
go('tool3', EVER, EVER, off(-14, 1.6, Math.PI)); go('tool3', ...beats.stand, held(beats.seat[1]), (p, q, u) => ({ ...blendPose(p, q, smooth(0, 0.86, u)), z: q.z + 0.3 * (1 - smooth(0.8, 1, u)) }));
go('tool3', beats.seat[1], beats.seat[1], withStack); go('tool3', ...beats.unstand, off(-14, 5, Math.PI * 2), over(0));

const whereIs = (id, c) => { const list = ways[id]; let i = list.length - 1; while (i > 0 && c < list[i].from) i--; const m = list[i]; return c >= m.to ? m.place(c) : m.how(list[i - 1].place(c), m.place(c), inv(m.from, m.to, c)); };

// The spring is squeezed, slides into the handle from its end and stays there. Its last two values
// are the ones springLine() wants.
function springAt(c) {
  const lies = { x: 3.87, y: 2.55, z: SPRING.wide / 2 + 0.004, yaw: 0, flip: 0, turn: 0 }, there = onStack(c, [0, 0], 0, outerTurn(degreesAt(c))), [a0, b0] = beats.unspring, [a1] = beats.spring, FAR = 5.8;
  if (c < b0) return { ...there, free: 0, out: FAR * smooth(a0, b0, c) };
  if (c > a1 + 1.9) return { ...there, free: 0, out: FAR * (1 - smooth(a1 + 1.9, beats.spring[1], c)) };
  // Carried by its bend from the bench to the end of the handle. It rolls over before it turns.
  const u = c < a1 ? 1 - inv(b0, b0 + 2.4, c) : inv(a1, a1 + 1.9, c), bend = [START[0] - FAR, START[1], 0], from = [lies.x + START[0], lies.y + START[1], lies.z], to = inPlace(there, bend);
  const p = blendPose(lies, there, 0, smooth(0.15, 0.55, u), smooth(0.45, 0.9, u)), k = smooth(0.1, 0.95, u), shift = inPlace({ ...p, x: 0, y: 0, z: 0 }, bend);
  return { ...p, x: lerp(from[0], to[0], k) - shift[0], y: lerp(from[1], to[1], k) - shift[1], z: lerp(from[2], to[2], smooth(0, 0.7, u)) + 1.2 * smooth(0, 0.3, u) * (1 - smooth(0.6, 1, u)) - shift[2], free: 1 - smooth(0.6, 1, u), out: FAR };
}

const BASE = { ram1: [0, 0.144, 0.188], ram2: [1, 0.239, 0.283], ram3: [2, 0.196, 0.2] }, REACH = 0.6;
export const ALONG = 12; // the riveter's tool waits so high above the table
// Everything there is to know about the scene at one moment.
export function wrenchAt(t) {
  const c = clockAt(t), poses = {}, set = {};
  for (const id of all) poses[id] = whereIs(id, c);
  for (let k = 0; k < 4; k++) poses[`tool${k}`] = whereIs(`tool${k}`, c);
  let ram = TABLE + ALONG;
  const riveted = 1 - ease('lift', c);
  for (const [name, [k, top, tail]] of Object.entries(BASE)) {
    const s = strike(name, c), now = c >= beats[name][0];
    if (now && c < beats[name][1]) ram = lerp(TABLE + ALONG, seatOf(k) + top + REACH * (1 - s.press), s.near);
    ORDER[name].forEach((n, j) => { set[`${['short', 'long', 'pin'][k]}${n}`] = Math.max(riveted, now ? s.done(j, (tail - top) / REACH) : 0); });
  }
  // The bolt: on the table while the wrench is at work, before that and after it on the side of the bench.
  const away = c < 0 ? inv(4.75, 5.85, c + INTRO) : 1 - inv(beats.over[0] + 0.9, beats.over[0] + 2.9, c), far = smooth(0.12, 0.85, away), fits = outerTurn(degAt(BOLT));
  const bolt = { x: ASIDE[0] * far, y: ASIDE[1] * far, z: TABLE * (1 - smooth(0.68, 1, away)) + 0.4 * smooth(0, 0.22, away) * (1 - smooth(0.7, 1, away)), yaw: lerp(c < 0 ? fits + HOLD * (1 - turned1(c)) : 0.9 * ease('turn', c) - fits, 0.2, smooth(0.15, 0.85, away)) };
  // The pin that the fixtures run on goes down where the wrench itself lies on the table.
  const up = (name, a, b) => smooth(a, b, run(name, c));
  return { c, deg: degreesAt(c), poses, set, ram, spring: springAt(c), bolt, measure: run('measure', c), ghost: smooth(beats.spring[0] + 1.2, beats.spring[0] + 2, c) * (1 - ease('over', c)), peg: up('flip1', 0.2, 0.5) - up('off2', 0.7, 1) + up('flip3', 0.2, 0.5) - up('off3', 0.7, 1) };
}
