// Everything built beside the road: poles, fences, turbines, a farm, the bridge, the tunnel, the lift.
// Static things are thrown on one heap per stretch and drawn together.
import { BufferGeometry, BufferAttribute, Mesh, Matrix4, Vector3, Quaternion, BoxGeometry, CylinderGeometry, Shape, Path, ExtrudeGeometry, InstancedMesh, LineSegments, Points, ShaderMaterial, AdditiveBlending, Euler, DynamicDrawUsage } from 'three';
import { lerp, smooth, seeded } from './shared/kit.js';
import { COMMON, FRAG, U, paintMaterial } from './glsl.js';
import { at, heading, heightAt, nearRoad, PLACES, LENGTH } from './route.js';
import { ground, fields, landMaterial, WATER } from './land.js';
import { RAMP } from './road.js';

const V = (x, y, z) => new Vector3(x, y, z), UP = V(0, 1, 0), ONE = V(1, 1, 1);
const tint = (hex) => { const n = parseInt(hex.slice(1), 16), f = (v) => Math.pow(v / 255, 2.2); return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]; };
export const C = { wood: tint('#5a4638'), steel: tint('#8d949c'), galv: tint('#a9b0b6'), dark: tint('#23262c'), concrete: tint('#9a958c'), white: tint('#e8e8e4'), red: tint('#c9362a'), orange: tint('#f0762a'), barn: tint('#8a2f28'), roof: tint('#4a4a52'), hay: tint('#d9a441') };

const box = new BoxGeometry(1, 1, 1), tube = new CylinderGeometry(1, 1, 1, 6, 1, true), rod = new CylinderGeometry(1, 1, 1, 4, 1, true), drum = new CylinderGeometry(1, 1, 1, 18, 1);

export class Heap {
  constructor() { this.parts = new Map(); }
  // glow: light the thing gives off itself, a number or a function of world height
  put(geometry, matrix, colour, glow = 0) {
    const key = Math.floor(matrix.elements[14] / 420);
    if (!this.parts.has(key)) this.parts.set(key, { p: [], n: [], t: [], i: [] });
    const o = this.parts.get(key), start = o.p.length / 3, P = geometry.attributes.position, N = geometry.attributes.normal, v = new Vector3(), m3 = new Matrix4().copy(matrix).invert().transpose();
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k).applyMatrix4(matrix); o.p.push(v.x, v.y, v.z); const g = typeof glow === 'function' ? glow(v) : glow;
      v.fromBufferAttribute(N, k).transformDirection(m3); o.n.push(v.x, v.y, v.z); o.t.push(...colour, g);
    }
    if (geometry.index) for (const k of geometry.index.array) o.i.push(start + k); else for (let k = 0; k < P.count; k++) o.i.push(start + k);
  }
  box(pos, q, size, colour, glow) { this.put(box, new Matrix4().compose(pos, q, size), colour, glow); }
  bar(a, b, r, colour, glow, geo = rod) { // a round bar between two points
    const d = b.clone().sub(a), l = d.length(); if (l < 1e-3) return;
    this.put(geo, new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, d.divideScalar(l)), V(r, l, r)), colour, glow);
  }
  build(scene, material) {
    for (const o of this.parts.values()) {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(o.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(o.n), 3)); g.setAttribute('tint', new BufferAttribute(new Float32Array(o.t), 4));
      g.setAttribute('uv', new BufferAttribute(new Float32Array((o.p.length / 3) * 2), 2)); g.setIndex(o.i); g.computeBoundingSphere();
      const m = new Mesh(g, material); m.matrixAutoUpdate = false; scene.add(m);
    }
  }
}
export const solid = () => paintMaterial({ side: 2, vhead: 'attribute vec4 tint; varying vec4 vT;', vertex: 'vT = tint;', head: 'varying vec4 vT;', body: 'c = lit(vT.rgb, n) + vT.rgb * vT.a * mix(vec3(1.0, 0.72, 0.42), vec3(1.0), 0.2) * uHead + uTunnel * vT.rgb * vec3(1.0, 0.6, 0.3) * 0.3;' });

// Direction of the road at s as a quaternion whose -z looks along it
export const facing = (s, turn = 0) => new Quaternion().setFromAxisAngle(UP, -heading(s) - turn);

// ---- small lights as points: 0 steady, 1 beacon, 2 cat's eye that answers the headlamps, 3 day and night
const lamps = [];
export const lamp = (p, colour, size, kind = 0) => lamps.push([p.x, p.y, p.z, ...tint(colour), size, kind]);
export const screen = { value: 600 }; // pixels per unit at one metre

function lampPoints(scene) {
  const n = lamps.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), dat = new Float32Array(n * 2);
  lamps.forEach((l, i) => { pos.set(l.slice(0, 3), i * 3); col.set(l.slice(3, 6), i * 3); dat.set(l.slice(6), i * 2); });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('colour', new BufferAttribute(col, 3)); g.setAttribute('kind', new BufferAttribute(dat, 2));
  const m = new Points(g, lampMaterial()); m.frustumCulled = false; m.renderOrder = 8; scene.add(m);
}
export const lampMaterial = () => new ShaderMaterial({
  uniforms: { ...U, uScreen: screen }, blending: AdditiveBlending, transparent: true, depthWrite: false,
  vertexShader: /* glsl */ `${COMMON} uniform float uScreen; attribute vec3 colour; attribute vec2 kind; varying vec3 vC;
    void main() {
      vec4 e = viewMatrix * vec4(position, 1.0); float d = max(-e.z, 0.1);
      float on = uHead;
      if (kind.y > 0.5 && kind.y < 1.5) on *= 0.15 + 0.85 * pow(0.5 + 0.5 * sin(uTime * 1.9 + position.x * 0.02), 6.0);
      if (kind.y > 1.5 && kind.y < 2.5) on = min(1.6, beam(position, vec3(0.0, 1.0, 0.0), 1.0) * 5.0) * smoothstep(230.0, 60.0, d);
      if (kind.y > 2.5) on = 1.0;
      vC = colour * on * mix(1.0, 1.0 - clamp(hazeAmount(position), 0.0, 1.0), 0.75);
      gl_Position = projectionMatrix * e;
      gl_PointSize = clamp(kind.x * uScreen / d, 2.0, 220.0);
      if (on < 0.01 || d > uVeil) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`,
  fragmentShader: `precision highp float; varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (a * a * a * 0.55 + exp(-r * r * 26.0) * 1.1), 1.0); }`,
});

const wireMaterial = () => new ShaderMaterial({
  uniforms: { ...U, uInk: { value: V(...tint('#241a24')) } }, transparent: true, depthWrite: false,
  vertexShader: `${COMMON} varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `${FRAG} uniform vec3 uInk; varying vec3 vP; void main() { float d = length(vP - cameraPosition); vec3 c = mix(uTreeDark * 0.6, uRim, 0.12 * uBack); gl_FragColor = vec4(toScreen(withHaze(c, vP)), clamp(70.0 / d, 0.12, 0.85)); }`,
});
function wires(scene, list) {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(list), 3)); g.computeBoundingSphere();
  const m = new LineSegments(g, wireMaterial()); m.renderOrder = 4; scene.add(m);
}
function sag(list, a, b, dip, n = 9) {
  for (let i = 0; i < n; i++) for (const k of [i, i + 1]) { const t = k / n; list.push(lerp(a.x, b.x, t), lerp(a.y, b.y, t) - dip * 4 * t * (1 - t), lerp(a.z, b.z, t)); }
}

// ---- the plains

function plains(heap, wire) {
  // power line: beside the road at first, then away over the fields to the left
  let last = null;
  for (let s = 24; s < 1180; s += 58) {
    const away = Math.max(0, s - 470) / 300, x = -19 - away * away * 175, z = -s, y = ground(x, z), q = new Quaternion().setFromAxisAngle(UP, Math.atan(away * 0.9));
    const h = 10.8;
    heap.bar(V(x, y - 0.4, z), V(x, y + h, z), 0.16, C.wood, 0, tube);
    heap.box(V(x, y + h - 0.7, z), q, V(2.9, 0.14, 0.16), C.wood); heap.box(V(x, y + h - 1.7, z), q, V(2.0, 0.12, 0.14), C.wood);
    const tips = [-1.3, 0, 1.3, -0.85, 0.85].map((o, i) => { const p = V(o, i === 1 ? h + 0.12 : i < 3 ? h - 0.45 : h - 1.5, 0).applyQuaternion(q).add(V(x, y, z)); heap.box(p.clone().add(V(0, -0.1, 0)), q, V(0.09, 0.24, 0.09), C.white); return p; });
    if (last) tips.forEach((p, i) => sag(wire, last[i], p, 1.25));
    last = tips; fields.push({ x, z, h, w: 0.9 });
  }
  // a wire fence down the right-hand side
  let f = null;
  for (let s = 10; s < 806; s += 3.4) {
    const x = 12.4 + 0.15 * Math.sin(s), z = -s, y = ground(x, z);
    heap.box(V(x, y + 0.5, z), new Quaternion().setFromAxisAngle(V(0, 0, 1), 0.05 * Math.sin(s * 3.1)), V(0.1, 1.24, 0.1), C.wood); fields.push({ x, z, h: 1.1, w: 0.2 });
    const p = [V(x, y + 1.0, z), V(x, y + 0.64, z)]; if (f) p.forEach((a, i) => wire.push(f[i].x, f[i].y, f[i].z, a.x, a.y, a.z)); f = p;
  }
  // round bales
  const r = seeded(12), q = new Quaternion();
  for (let i = 0; i < 46; i++) {
    const x = (i % 2 ? 1 : -1) * (26 + r() * 118), z = lerp(-60, -700, i / 46) + (r() - 0.5) * 20, y = ground(x, z);
    q.setFromEuler(new Euler(0, r() * 3, Math.PI / 2, 'YXZ'));
    heap.put(drum, new Matrix4().compose(V(x, y + 0.72, z), q, V(0.85, 1.35, 0.85)), C.hay); fields.push({ x, z, h: 1.6, w: 1.7 });
  }
}

// reflector posts the whole way, taller striped ones in the snow
function posts(heap) {
  const clear = (s) => (s > PLACES.bridge[0] - 4 && s < PLACES.bridge[1] + 4) || (s > PLACES.tunnel[0] - 6 && s < PLACES.tunnel[1] + 6);
  for (let s = 60; s < LENGTH - 40; s += 38) {
    if (clear(s)) continue;
    for (const k of [-1, 1]) {
      if (k > 0 && PLACES.exits.some((e) => s > e + RAMP.open - 6 && s < e + RAMP.end)) continue;
      if (k > 0 && s > 4390 && s < 4500) continue;
      const p = at(s, k * 6.35), q = facing(s), alp = s > PLACES.tunnel[1];
      if (alp) { heap.box(p.clone().add(V(0, 1.5, 0)), q, V(0.07, 3.4, 0.07), C.dark); heap.box(p.clone().add(V(0, 2.75, 0)), q, V(0.085, 0.9, 0.085), C.orange, 0.12); }
      else { heap.box(p.clone().add(V(0, 0.45, 0)), q, V(0.11, 1.1, 0.045), C.white); heap.box(p.clone().add(V(0, 0.88, 0)), q, V(0.115, 0.18, 0.055), C.dark); }
      lamp(p.clone().add(V(0, alp ? 2.6 : 0.88, 0)).add(V(0, 0, 0.05)), k > 0 ? '#ffffff' : '#ffd27a', 0.55, 2);
    }
  }
}

// ---- dusk: a farm with its lights on

function farm(heap) {
  const place = (s, side, turn) => { const p = at(s, side); p.y = Math.min(ground(p.x, p.z), ground(p.x + 5, p.z), ground(p.x, p.z + 6)) - 0.3; return [p, facing(s, turn)]; };
  const barnShape = new Shape([[-6, 0], [6, 0], [6, 4.4], [4.1, 7.3], [0, 8.9], [-4.1, 7.3], [-6, 4.4]].map(([x, y]) => ({ x, y })));
  const roof = (w1, h1, w2, h2) => { const s = new Shape([[-w1, h1], [-w2, h2], [0, h2 + (h2 - h1) * 0.55], [w2, h2], [w1, h1], [w1 - 0.1, h1 - 0.35], [w2 - 0.2, h2 - 0.32], [0, h2 + (h2 - h1) * 0.55 - 0.35], [-w2 + 0.2, h2 - 0.32], [-w1 + 0.1, h1 - 0.35]].map(([x, y]) => ({ x, y }))); return new ExtrudeGeometry(s, { depth: 19, bevelEnabled: false }).translate(0, 0, -9.5); };
  const [p, q] = place(2068, -64, 0.9), M = new Matrix4().compose(p, q, ONE), W = (x, y, z) => V(x, y, z).applyMatrix4(M);
  heap.put(new ExtrudeGeometry(barnShape, { depth: 18, bevelEnabled: false }).translate(0, 0, -9), M, C.barn);
  heap.put(roof(6.5, 4.25, 4.4, 7.4), M, C.roof);
  heap.box(W(0, 1.9, 9.05), q, V(4.2, 3.8, 0.1), tint('#ffb45a'), 3.4); // the open door
  for (const x of [-2.25, 2.25]) heap.box(W(x, 1.95, 9.12), q, V(0.22, 4.1, 0.1), C.white);
  heap.box(W(0, 4.0, 9.12), q, V(4.7, 0.22, 0.1), C.white);
  heap.box(W(0, 6.1, 9.05), q, V(1.1, 1.1, 0.1), tint('#ffb45a'), 2.6);
  for (const z of [-6, -2, 2, 6]) heap.box(W(6.03, 2.4, z), q, V(0.1, 1.0, 1.3), tint('#ffb45a'), 2.2);
  lamp(W(0, 2, 10), '#ff9d3c', 17); lamp(W(0, 5, 9.6), '#ffc070', 3.2);
  heap.put(drum, new Matrix4().compose(W(-10.5, 6, -3), q, V(2.6, 12, 2.6)), C.galv); heap.put(new CylinderGeometry(0.2, 2.7, 2, 18), new Matrix4().compose(W(-10.5, 13, -3), q, ONE), C.steel); // silo
  const [h, hq] = place(2112, -78, 0.5), HM = new Matrix4().compose(h, hq, ONE), H = (x, y, z) => V(x, y, z).applyMatrix4(HM);
  heap.box(H(0, 2.2, 0), hq, V(9, 4.6, 7), C.white);
  heap.put(new ExtrudeGeometry(new Shape([[-4.2, 0], [4.2, 0], [0, 3.6]].map(([x, y]) => ({ x, y }))), { depth: 9.8, bevelEnabled: false }).translate(0, 0, -4.9).rotateY(Math.PI / 2), new Matrix4().compose(H(0, 4.4, 0), hq, ONE), C.roof);
  for (const [x, y] of [[-2.8, 1.8], [0.2, 1.8], [2.9, 1.8]]) { heap.box(H(x, y, 3.55), hq, V(1.1, 1.4, 0.1), tint('#ffc978'), 2.8); lamp(H(x, y, 4), '#ffb050', 3); }
}

// ---- star night: turbines on the hills

export const TURBINES = [[2310, 235, 66], [2470, 150, 74], [2520, 370, 78], [2650, 215, 78], [2690, -190, 74], [2560, -330, 70], [2790, 420, 78], [2440, -150, 60]];
function turbines(scene, heap) {
  const blade = new BufferGeometry(), w = [[0.0, 0.7], [0.08, 1.5], [0.3, 1.15], [0.7, 0.62], [1, 0.12]], pos = [], idx = [];
  for (let b = 0; b < 3; b++) { const a = (b / 3) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), o = pos.length / 3; for (const [t, k] of w) for (const e of [-0.35, 0.65]) { const x = e * k * 1.5, y = 1.2 + t * 34; pos.push(x * c - y * s, x * s + y * c, 0.25 - t * 0.6); } for (let i = 0; i < 4; i++) { const v = o + i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
  blade.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); blade.setIndex(idx); blade.computeVertexNormals(); blade.setAttribute('uv', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  const mat = paintMaterial({ side: 2, vertex: 'float a = uTime * 0.85 + instanceMatrix[3].x; float ca = cos(a), sa = sin(a); p = vec3(ca * p.x - sa * p.y, sa * p.x + ca * p.y, p.z);', body: 'c = lit(vec3(0.72, 0.75, 0.78), n) + uUp * 0.35;' });
  const rotors = new InstancedMesh(blade, mat, TURBINES.length);
  TURBINES.forEach(([s, side, h], i) => {
    const p = at(s, side); p.y = ground(p.x, p.z) - 1;
    const q = new Quaternion().setFromAxisAngle(UP, 0.42 + (i % 3) * 0.06);
    heap.put(new CylinderGeometry(1.05, 2.1, h, 10, 1, true), new Matrix4().compose(p.clone().add(V(0, h / 2, 0)), q, ONE), C.white, 0.02);
    heap.box(p.clone().add(V(0, h + 0.7, 0)), q, V(2.4, 2.4, 6.5), C.white);
    const hub = V(0, h + 0.7, 4.1).applyQuaternion(q).add(p);
    rotors.setMatrixAt(i, new Matrix4().compose(hub, q, ONE.clone().multiplyScalar(1 + (i % 3) * 0.06)));
    lamp(p.clone().add(V(0, h + 2.6, 0)), '#ff2a18', 9, 1);
  });
  rotors.frustumCulled = false; scene.add(rotors);
}

// ---- the bridge

function bridge(heap) {
  const [a, b] = PLACES.bridge, deck = tint('#6d7078');
  for (let s = a - 2; s < b; s += 9) { // box girder in short lengths
    const p = at(s, 0).lerp(at(s + 9, 0), 0.5), n = at(s + 9, 0).sub(at(s, 0)), q = new Quaternion().setFromUnitVectors(V(0, 0, -1), n.normalize());
    heap.box(p.clone().add(V(0, -0.45, 0)), q, V(13.4, 0.75, 9.3), deck); heap.box(p.clone().add(V(0, -1.5, 0)), q, V(7.4, 1.6, 9.3), deck);
  }
  const flood = (base) => (v) => 0.12 + 1.15 * Math.exp(-Math.max(v.y - base, 0) / 15) + 0.5 * Math.exp(-Math.pow((v.y - base - 58) / 9, 2));
  for (const s of [a + 62, b - 62]) { // two pylons, legs leaning in to a slim mast
    const q = facing(s), base = at(s), Y = heightAt(s), W = (x, y, z = 0) => V(x, y, z).applyQuaternion(q).add(base), F = flood(Y);
    const leg = (x0, y0, x1, y1, w) => { const n = 7; for (let i = 0; i < n; i++) { const p = W(lerp(x0, x1, i / n), lerp(y0, y1, i / n)), r = W(lerp(x0, x1, (i + 1) / n), lerp(y0, y1, (i + 1) / n)), d = r.clone().sub(p), l = d.length(); heap.box(p.clone().add(r).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, d.normalize()).multiply(q), V(w, l * 1.02, w * 1.5), C.concrete, F); } };
    for (const k of [-1, 1]) { leg(k * 9.4, WATER - Y - 8, k * 8.4, 2, 2.5); leg(k * 8.4, 2, k * 1.5, 46, 1.9); leg(k * 1.05, 45, k * 0.9, 66, 1.5); }
    heap.box(W(0, 19.5), q, V(11.6, 1.5, 2), C.concrete, F); heap.box(W(0, 45), q, V(4.6, 1.8, 2.3), C.concrete, F); heap.box(W(0, 66), q, V(3.2, 1, 2.2), C.concrete, F);
    heap.box(W(0, WATER - Y - 6), q, V(25, 14, 11), C.concrete);
    lamp(W(0, 68), '#ff2a18', 8, 1); for (const k of [-1, 1]) lamp(W(k * 8.3, 2.5, 2), '#ffb469', 7);
    for (const dir of [-1, 1]) for (let i = 1; i <= 10; i++) for (const k of [-1, 1]) {
      const e = s + dir * (i * 6.1 + 2); if (e < a - 6 || e > b + 6) continue;
      const g = (v) => 0.12 + 0.6 * Math.exp(-Math.max(v.y - Y, 0) / 30);
      heap.bar(at(e, k * 6.4, 0.2), W(k * 0.9, 47 + i * 1.75), 0.075, C.white, g);
    }
  }
  for (let s = a + 6; s < b; s += 21) for (const k of [-1, 1]) {
    const p = at(s, k * 6.1), q = facing(s), t = V(-k * 1.9, 7.2, 0).applyQuaternion(q).add(p);
    heap.bar(p, p.clone().add(V(0, 7.3, 0)), 0.09, C.steel, 0.1, tube); heap.bar(p.clone().add(V(0, 7.3, 0)), t, 0.06, C.steel, 0.1); heap.box(t, q, V(0.9, 0.12, 0.3), C.steel);
    lamp(t, '#ffc98a', 4.6);
  }
}

// ---- the tunnel

function tunnel(scene, heap) {
  const [a, b] = PLACES.tunnel, prof = [], pos = [], uv = [], idx = [], p = new Vector3();
  for (const [x, y] of [[-6.35, -0.2], [-6.35, 0.32], [-6.15, 0.4], [-6.25, 2.6]]) prof.push([x, y]);
  for (let i = 0; i <= 14; i++) { const t = Math.PI * (1 - i / 14); prof.push([Math.cos(t) * 6.25, 2.6 + Math.sin(t) * 4.5]); }
  for (const [x, y] of [[6.25, 2.6], [6.15, 0.4], [6.35, 0.32], [6.35, -0.2]]) prof.push([x, y]);
  const n = 54, k = prof.length;
  for (let r = 0; r <= n; r++) { const s = lerp(a - 1.2, b + 1, r / n); prof.forEach(([x, y], i) => { at(s, x, y, p); pos.push(p.x, p.y, p.z); uv.push(i / (k - 1), s - a); }); }
  for (let r = 0; r < n; r++) for (let i = 0; i < k - 1; i++) { const q = r * k + i; idx.push(q, q + k, q + 1, q + 1, q + k, q + k + 1); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new Mesh(g, paintMaterial({ side: 2, body: /* glsl */ `
    float across = vUv.x, s = vUv.y, h = 1.0 - abs(across - 0.5) * 2.0;
    vec4 t = texture2D(uNoise, vec2(across * 1.3, s * 0.017)), t2 = texture2D(uNoise, vec2(across * 6.0, s * 0.11));
    vec3 wall = mix(vec3(0.34, 0.31, 0.27), vec3(0.62, 0.58, 0.5), smoothstep(0.42, 0.30, h)) * (0.7 + 0.45 * t.r + 0.2 * (t2.g - 0.5));
    wall *= 1.0 - 0.35 * smoothstep(0.035, 0.0, abs(fract(s / 6.0) - 0.5) * 6.0);
    float beat = abs(cos(s * 0.2618)), near = pow(beat, 7.0);
    float lampBand = smoothstep(0.03, 0.02, abs(h - 0.60)) * smoothstep(0.955, 0.965, beat);
    float reach = exp(-pow((h - 0.55) / 0.30, 2.0));
    c = wall * vec3(1.0, 0.60, 0.28) * (0.10 + 0.95 * near * reach + 0.20 * reach);
    c += wall * LAMP * beam(vP, n, 0.4) * 1.5;
    c = mix(c, vec3(1.9, 1.35, 0.8), lampBand);
    float day = exp(-max(108.0 - s, 0.0) / 16.0); c += wall * mix(uHor, uUp, 0.4) * day * 0.8;
    float stripe = smoothstep(0.012, 0.008, abs(h - 0.235)); c = mix(c, c * 1.7 + vec3(0.02, 0.02, 0.02), stripe);` }));
  m.frustumCulled = false; scene.add(m);
  // the entrance: a concrete face with wing walls
  const face = new Shape([[-17, -3], [17, -3], [17, 6.5], [10.5, 10.6], [-10.5, 10.6], [-17, 6.5]].map(([x, y]) => ({ x, y }))), hole = new Path();
  hole.moveTo(-6.3, -3); hole.lineTo(-6.3, 2.6); for (let i = 0; i <= 18; i++) { const t = Math.PI * (1 - i / 18); hole.lineTo(Math.cos(t) * 6.3, 2.6 + Math.sin(t) * 4.55); } hole.lineTo(6.3, -3); face.holes.push(hole);
  for (const [s, dir] of [[a - 1, 1], [b + 1, -1]]) {
    const q = facing(s), M = new Matrix4().compose(at(s), q, ONE);
    heap.put(new ExtrudeGeometry(face, { depth: 1.6, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, dir > 0 ? -1.4 : -0.2), M, C.concrete, dir > 0 ? (v) => 0.55 * Math.exp(-Math.hypot(v.x - at(s).x, v.y - at(s).y - 6) / 5) : 0);
    heap.box(V(0, 10.9, -0.6).applyMatrix4(M), q, V(22.5, 0.7, 2.4), C.concrete);
  }
  lamp(at(a - 3, 0, 8.3), '#ffb469', 9);
}

// ---- the pass: snow banks, the lift

function banks(scene) {
  const prof = [[5.7, -0.1], [6.15, 0.55], [6.9, 1.0], [8.4, 1.12], [10.6, 0.72], [14, -0.9]], pos = [], kind = [], idx = [], p = new Vector3(), r = seeded(9), k = prof.length;
  for (const [from, to, side, h] of [[3706, 4384, -1, 1.25], [3706, 3806, 1, 1.0], [3800, 4384, 1, 0.8], [4384, 4640, -1, 1.5]]) {
    const n = Math.ceil((to - from) / 4), start = pos.length / 3; let wob = 1;
    for (let i = 0; i <= n; i++) {
      const s = from + i * 4, fade = smooth(from, from + 16, s) * smooth(to, to - 16, s); wob = lerp(wob, 0.6 + r() * 0.8, 0.5);
      prof.forEach(([x, y], j) => { at(s, side * (x + (j > 0 && j < 5 ? (r() - 0.5) * 0.35 : 0)), 0, p); p.y += y > 0 ? y * h * wob * fade + 0.05 : y; pos.push(p.x, p.y, p.z); kind.push(1, 0, 40, 0); });
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < k - 1; j++) { const a = start + i * k + j; side > 0 ? idx.push(a, a + 1, a + k, a + 1, a + k + 1, a + k) : idx.push(a, a + k, a + 1, a + 1, a + k, a + k + 1); }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('kind', new BufferAttribute(new Float32Array(kind), 4)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i < N.count; i++) if (N.getY(i) < 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
  const m = new Mesh(g, landMaterial); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m);
}

export const LIFT = { from: V(395, 0, -3445), to: V(742, 0, -4120) };
function lift(scene, heap, wire) {
  const { from, to } = LIFT, dir = to.clone().sub(from).setY(0), len = dir.length(); dir.divideScalar(len);
  const q = new Quaternion().setFromUnitVectors(V(0, 0, -1), dir), tops = [], n = 9;
  for (let i = 0; i < n; i++) {
    let d = (i / (n - 1)) * len; const p = from.clone().addScaledVector(dir, d);
    if (nearRoad(p.x, p.z).d < 13) { d += 17; p.copy(from).addScaledVector(dir, d); }
    p.y = ground(p.x, p.z); const h = 13 + (i % 3), W = (x, y, z = 0) => V(x, y, z).applyQuaternion(q).add(p);
    heap.bar(W(0, -1), W(0, h), 0.42, C.galv, 0, tube); heap.box(W(0, h), q, V(6.6, 0.42, 0.5), C.galv);
    for (const k of [-1, 1]) heap.box(W(k * 2.9, h + 0.1), q, V(0.35, 0.4, 3.4), C.dark);
    tops.push([W(-2.9, h + 0.35), W(2.9, h + 0.35)]);
    lamp(W(0, h + 0.8), '#dfe9ff', 2.2);
  }
  for (let i = 0; i < n - 1; i++) for (const k of [0, 1]) sag(wire, tops[i][k], tops[i + 1][k], 1.9, 12);
  // chairs, riding round and round
  const parts = new Heap(), I = new Quaternion();
  parts.bar(V(0, 0, 0), V(0, -2.2, 0), 0.05, C.dark); parts.box(V(0, -2.9, 0.05), I, V(1.9, 0.08, 0.5), C.dark); parts.box(V(0, -2.55, 0.3), I, V(1.9, 0.6, 0.07), C.red); parts.bar(V(-0.95, -2.2, 0), V(0.95, -2.2, 0), 0.04, C.dark); for (const k of [-1, 1]) parts.bar(V(k * 0.95, -2.2, 0), V(k * 0.95, -2.95, 0), 0.04, C.dark);
  const o = [...parts.parts.values()], merged = { p: [], n: [], t: [], i: [] };
  for (const x of o) { const s = merged.p.length / 3; merged.p.push(...x.p); merged.n.push(...x.n); merged.t.push(...x.t); merged.i.push(...x.i.map((v) => v + s)); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(merged.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(merged.n), 3)); g.setAttribute('tint', new BufferAttribute(new Float32Array(merged.t), 4)); g.setAttribute('uv', new BufferAttribute(new Float32Array((merged.p.length / 3) * 2), 2)); g.setIndex(merged.i);
  const count = 40, chairs = new InstancedMesh(g, solid(), count), M = new Matrix4(), p = new Vector3(), back = new Quaternion().setFromAxisAngle(UP, Math.PI), qb = q.clone().multiply(back);
  chairs.instanceMatrix.setUsage(DynamicDrawUsage); chairs.frustumCulled = false; scene.add(chairs);
  return (dt, s, world) => {
    chairs.visible = s > 3620; if (!chairs.visible) return;
    for (let i = 0; i < count; i++) {
      const f = ((i / count + world.time * 0.0042) % 1) * 2, side = f < 1 ? 1 : 0, u = (f < 1 ? f : 2 - f) * (n - 1.001), j = u | 0, t = u - j, a = tops[j][side], b = tops[j + 1][side];
      p.lerpVectors(a, b, t); p.y -= 1.9 * 4 * t * (1 - t);
      chairs.setMatrixAt(i, M.compose(p, side ? q : qb, ONE));
    }
    chairs.instanceMatrix.needsUpdate = true;
  };
}

// ---- traffic: pairs of lamps, white towards us, red ahead

function traffic(scene) {
  const n = 14, pos = new Float32Array(n * 6), col = new Float32Array(n * 6), dat = new Float32Array(n * 4), r = seeded(31), p = new Vector3(), white = tint('#fff0d2'), red = tint('#ff3020');
  const cars = Array.from({ length: n }, (_, i) => ({ s: 1700 + (i / n) * 1850 + r() * 60, on: i % 3 !== 0, v: 21 + r() * 9 }));
  cars.forEach((c, i) => { for (const k of [0, 1]) { col.set(c.on ? white : red, i * 6 + k * 3); dat.set([c.on ? 2.6 : 1.1, 0], i * 4 + k * 2); } });
  const g = new BufferGeometry(), A = new BufferAttribute(pos, 3); A.setUsage(DynamicDrawUsage);
  g.setAttribute('position', A); g.setAttribute('colour', new BufferAttribute(col, 3)); g.setAttribute('kind', new BufferAttribute(dat, 2));
  const m = new Points(g, lampMaterial()); m.frustumCulled = false; m.renderOrder = 8; scene.add(m);
  return (dt, s) => {
    m.visible = s > 1560 && s < 3620; if (!m.visible) return;
    cars.forEach((c, i) => {
      c.s += (c.on ? -c.v : c.v * 0.72) * dt;
      if (c.s < 1640) c.s += 1900; if (c.s > 3560) c.s -= 1900;
      const gap = c.s - s, hide = !c.on && Math.abs(gap) < 24 ? -200 : 0; // never through our own car
      for (const k of [0, 1]) { at(c.s, (c.on ? -1.8 : 1.8) + (k ? 0.62 : -0.62), 0.66 + hide, p); pos.set([p.x, p.y, p.z], i * 6 + k * 3); }
    });
    A.needsUpdate = true;
  };
}

// ---- snow in the air

function snowfall(scene) {
  const n = 2600, pos = new Float32Array(n * 3), r = seeded(2); for (let i = 0; i < n * 3; i++) pos[i] = r();
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3));
  const amount = { value: 0 }, m = new Points(g, new ShaderMaterial({
    uniforms: { ...U, uScreen: screen, uAmount: amount }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `${COMMON} uniform float uScreen, uAmount; varying float vA; varying vec3 vC;
      void main() {
        vec3 size = vec3(56.0, 30.0, 56.0), fall = vec3(uTime * 1.5 + sin(uTime * 0.7 + position.y * 20.0) * 0.6, -uTime * (1.7 + position.x * 1.3), uTime * 0.7);
        vec3 p = cameraPosition + (fract(position + (fall - cameraPosition) / size) - 0.5) * size;
        vec4 e = viewMatrix * vec4(p, 1.0); float d = max(-e.z, 0.1);
        gl_Position = projectionMatrix * e; gl_PointSize = clamp((0.045 + position.z * 0.05) * uScreen / d, 1.2, 26.0);
        vC = mix(uSnowLit, uHor, 0.25) * 1.05 + LAMP * beam(p, vec3(0.0, 1.0, 0.0), 1.0) * 1.4;
        vA = uAmount * smoothstep(0.6, 3.0, d) * smoothstep(30.0, 14.0, d) * step(position.x * 0.98, uAmount) * (1.0 - uTunnel) * 0.85;
        if (vA < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `${FRAG} varying float vA; varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.25, r) * vA; if (a < 0.01) discard; gl_FragColor = vec4(toScreen(vC), a); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 10; scene.add(m);
  return (dt, s) => { amount.value = smooth(3480, 3720, s) * (1 - 0.72 * smooth(4180, 4400, s)); m.visible = amount.value > 0.01; };
}

export function propJobs(world) {
  const { scene, extras } = world, heap = new Heap(), wire = [];
  world.heap = heap; world.wire = wire;
  return [
    () => plains(heap, wire),
    () => posts(heap),
    () => farm(heap),
    () => turbines(scene, heap),
    () => bridge(heap),
    () => tunnel(scene, heap),
    () => { banks(scene); extras.push(lift(scene, heap, wire)); },
    () => { extras.push(traffic(scene), snowfall(scene)); },
  ];
}
export function finishProps(world) { world.heap.build(world.scene, solid()); lampPoints(world.scene); wires(world.scene, world.wire); }
export { V, UP, ONE, tint };
