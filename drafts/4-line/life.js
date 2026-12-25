// Everything that keeps the hall alive: peg workers, driverless carts, steam, sparks, warning lamps, photo boards.
import * as THREE from 'three';
import { Build, C, METAL, box, cyl, ball, lathe, dome, plate, toy, clock } from './toy.js';
import { seeded, mediaUrl, clamp, lerp } from './shared/kit.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), K = new THREE.Vector3();
export const pose = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? K.set(...s) : K.setScalar(s));

// A closed or open path with rounded corners, walked at constant speed.
export class Path {
  constructor(points, { round = 1.2, closed = true } = {}) {
    const n = points.length, pts = [];
    for (let i = 0; i < n; i++) {
      const p = points[i];
      if (!closed && (i === 0 || i === n - 1)) { pts.push(p); continue; }
      const a = points[(i + n - 1) % n], b = points[(i + 1) % n], r = p[2] ?? round;
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), k = Math.min(r, la * 0.49, lb * 0.49);
      const A = [p[0] + (a[0] - p[0]) / la * k, p[1] + (a[1] - p[1]) / la * k], B = [p[0] + (b[0] - p[0]) / lb * k, p[1] + (b[1] - p[1]) / lb * k];
      for (let t = 0; t <= 8; t++) { const u = t / 8, v = 1 - u; pts.push([v * v * A[0] + 2 * v * u * p[0] + u * u * B[0], v * v * A[1] + 2 * v * u * p[1] + u * u * B[1]]); }
    }
    if (closed) pts.push(pts[0]);
    this.pts = pts; this.closed = closed; this.sum = [0];
    for (let i = 1; i < pts.length; i++) this.sum.push(this.sum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.length = this.sum[this.sum.length - 1];
  }
  at(s, out = {}) {
    s = this.closed ? ((s % this.length) + this.length) % this.length : clamp(s, 0, this.length);
    let a = 0, b = this.sum.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; this.sum[m] <= s ? (a = m) : (b = m); }
    const p = this.pts[a], q = this.pts[b], t = (s - this.sum[a]) / (this.sum[b] - this.sum[a] || 1);
    out.x = lerp(p[0], q[0], t); out.z = lerp(p[1], q[1], t); out.ry = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    return out;
  }
}

const inst = (scene, geo, max, material = toy(), cast = true) => {
  const m = new THREE.InstancedMesh(geo, material, max);
  m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m);
  return m;
};
const show = (mesh, n) => { mesh.count = n; mesh.visible = n > 0; if (n) mesh.instanceMatrix.needsUpdate = true; };

// Peg-doll people: turned wooden bodies, a hard hat, two arms that hold whatever they hold.
export class Crowd {
  constructor(scene, max = 60) {
    const b = new Build();
    b.add(lathe([[0.001, 0], [0.24, 0], [0.27, 0.05], [0.25, 0.4], [0.2, 0.72], [0.12, 0.84], [0.001, 0.86]], 18), '#ffffff');
    for (const s of [-1, 1]) b.add(cyl(0.062, 0.46, { b: 0.03, seg: 8 }), '#ffffff', 0.05, 0.56, s * 0.245, { rz: 0.35, rx: -s * 0.14 });
    this.coats = inst(scene, b.geometry(), max);
    b.add(ball(0.19, 16), '#f0c49a', 0, 1.0, 0, { rough: 0.7 });
    b.add(lathe([[0.001, 0.76], [0.262, 0.76], [0.262, 0.80], [0.001, 0.82]], 18), C.ink, 0, -0.27, 0);
    b.add(ball(0.018, 6), C.ink, 0.182, 1.0, 0.06).add(ball(0.018, 6), C.ink, 0.182, 1.0, -0.06);
    this.heads = inst(scene, b.geometry(), max);
    b.add(dome(0.215, 0.86, 18), '#ffffff', 0, 1.03, 0).add(cyl(0.225, 0.03, { b: 0.01, seg: 18 }), '#ffffff', 0.03, 1.035, 0).add(box(0.36, 0.05, 0.06, 0.02), '#ffffff', 0, 1.205, 0);
    this.hats = inst(scene, b.geometry(), max);
    this.list = [];
  }
  // path + speed: walks; otherwise stands and shifts its weight.
  add(o) { this.list.push({ coat: C.blue, hat: C.white, ry: 0, s: 1, speed: 0, from: 0, phase: this.list.length * 1.7, y: 0, ...o }); return this.list[this.list.length - 1]; }
  draw(x, reach, t) {
    let n = 0; const c = this._c ||= new THREE.Color(), at = this._at ||= {};
    for (const p of this.list) {
      if (p.hidden) continue;
      let { x: px, z: pz, y: py, ry } = p, tilt = 0;
      if (p.path) { p.path.at(p.from + t * p.speed, at); px = at.x; pz = at.z; ry = at.ry; }
      if (Math.abs(px - x) > reach) continue;
      if (p.path) { const w = t * p.speed * 5 + p.phase; py += Math.abs(Math.sin(w)) * 0.07; tilt = Math.sin(w) * 0.09; }
      else if (!p.still) { ry += Math.sin(t * 0.7 + p.phase) * 0.22; tilt = Math.sin(t * 1.9 + p.phase) * 0.02; }
      pose(px, py, pz, ry, p.s, 0, p.lean || 0); if (tilt) M.multiply(R.makeRotationX(tilt));
      this.coats.setMatrixAt(n, M); this.heads.setMatrixAt(n, M); this.hats.setMatrixAt(n, M);
      this.coats.setColorAt(n, c.set(p.coat)); this.hats.setColorAt(n, c.set(p.hat)); n++;
    }
    for (const m of [this.coats, this.heads, this.hats]) show(m, n);
    if (n) this.coats.instanceColor.needsUpdate = this.hats.instanceColor.needsUpdate = true;
  }
}
const R = new THREE.Matrix4();

// Driverless carts with a load, looping their lanes.
export class Traffic {
  constructor(scene, max = 40) {
    const b = new Build();
    b.box(C.charcoal, 0, 0.09, 0, 2.0, 0.2, 1.24, { r: 0.08 });
    b.add(plate([[-1.0, -0.6, 0.22], [1.04, -0.6, 0.3], [1.04, 0.6, 0.3], [-1.0, 0.6, 0.22]], 0.26, { bevel: 0.06 }), C.white, 0, 0.24, 0);
    b.box(C.blue, 0.86, 0.34, 0, 0.42, 0.08, 1.0, { r: 0.03 });
    b.box(C.lamp, 1.03, 0.2, 0.36, 0.05, 0.07, 0.22, { r: 0.02, glow: 0.9 }).box(C.lamp, 1.03, 0.2, -0.36, 0.05, 0.07, 0.22, { r: 0.02, glow: 0.9 });
    b.box(C.red, -1.0, 0.2, 0.36, 0.05, 0.07, 0.2, { r: 0.02, glow: 0.5 }).box(C.red, -1.0, 0.2, -0.36, 0.05, 0.07, 0.2, { r: 0.02, glow: 0.5 });
    for (const x of [-0.6, 0.6]) for (const z of [-0.5, 0.5]) b.barZ(C.rubber, x, 0.13, z, 0.13, 0.16, { seg: 12 });
    b.post(C.charcoal, 0.86, 0.42, 0.34, 0.09, 0.09, { seg: 12 }).post(C.lamp, 0.86, 0.5, 0.34, 0.06, 0.07, { seg: 10, glow: 1 });
    this.carts = inst(scene, b.geometry(), max);
    // Load: a strapped cardboard box.
    b.box('#ffffff', -0.16, 0.5, 0, 1.2, 0.78, 0.98, { r: 0.05 }).box('#d9d2c4', -0.16, 0.51, 0, 0.16, 0.785, 0.995, { r: 0.02 }).box('#f7f3ea', -0.38, 1.28, 0.1, 0.34, 0.006, 0.3, { r: 0.002 });
    this.loads = inst(scene, b.geometry(), max);
    this.list = [];
  }
  add(o) { this.list.push({ speed: 1.6, from: 0, tint: C.card, load: true, ...o }); return this.list[this.list.length - 1]; }
  draw(x, reach, t) {
    let n = 0, k = 0; const c = this._c ||= new THREE.Color(), at = this._at ||= {};
    for (const v of this.list) {
      if (v.hidden) continue;
      if (v.path) { v.path.at(v.from + t * v.speed, at); v.x = at.x; v.z = at.z; v.ry = at.ry; }
      if (Math.abs(v.x - x) > reach) continue;
      pose(v.x, 0, v.z, v.ry, v.s || 1);
      this.carts.setMatrixAt(n++, M);
      if (v.load) { this.loads.setMatrixAt(k, M); this.loads.setColorAt(k++, c.set(v.tint)); }
    }
    show(this.carts, n); show(this.loads, k); if (k) this.loads.instanceColor.needsUpdate = true;
  }
}

// Cotton-ball steam.
export class Steam {
  constructor(scene, max = 70) {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#fff6e6', emissiveIntensity: 0.22 });
    this.mesh = inst(scene, new THREE.IcosahedronGeometry(1, 2), max, m); this.mesh.receiveShadow = false;
    this.puffs = []; this.max = max;
  }
  puff(x, y, z, { vx = 0, vy = 1.1, vz = 0, size = 0.45, life = 1.6 } = {}) { if (this.puffs.length < this.max) this.puffs.push({ x, y, z, vx, vy, vz, size, life, age: 0 }); }
  draw(dt) {
    let n = 0;
    this.puffs = this.puffs.filter((p) => (p.age += dt) < p.life);
    for (const p of this.puffs) {
      const t = p.age / p.life; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 1 - 1.6 * dt; p.vz *= 1 - 1.6 * dt; p.vy *= 1 - 0.5 * dt;
      const s = p.size * Math.min(1, t * 6) * (1 - t * t * t) * (0.7 + 0.6 * t);
      this.mesh.setMatrixAt(n++, pose(p.x, p.y, p.z, 0, s));
    }
    show(this.mesh, n);
  }
}

// Grinding sparks: short glowing dashes that fall and bounce.
export class Sparks {
  constructor(scene, max = 120) {
    this.mesh = inst(scene, new THREE.BoxGeometry(1, 0.045, 0.045), max, new THREE.MeshBasicMaterial({ color: '#fff0b8', toneMapped: false }), false); this.mesh.receiveShadow = false;
    this.list = []; this.max = max; this.dir = new THREE.Vector3(); this.x = new THREE.Vector3(1, 0, 0); this.rand = seeded(5);
  }
  burst(x, y, z, n = 2, { vx = 0, vy = 2.4, vz = 0, spread = 2.2 } = {}) {
    const r = () => (this.rand() - 0.5) * 2 * spread;
    for (let i = 0; i < n && this.list.length < this.max; i++) this.list.push({ x, y, z, vx: vx + r(), vy: vy + r() * 0.7, vz: vz + r(), age: 0, life: 0.35 + this.rand() * 0.5 });
  }
  draw(dt) {
    let n = 0; this.list = this.list.filter((s) => (s.age += dt) < s.life);
    for (const s of this.list) {
      s.vy -= 11 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      if (s.y < 0.05) { s.y = 0.05; s.vy *= -0.4; }
      const v = Math.hypot(s.vx, s.vy, s.vz), k = 1 - s.age / s.life;
      Q.setFromUnitVectors(this.x, this.dir.set(s.vx / v, s.vy / v, s.vz / v));
      this.mesh.setMatrixAt(n++, M.compose(P.set(s.x, s.y, s.z), Q, K.set(0.1 + v * 0.035 * k, k, k)));
    }
    show(this.mesh, n);
  }
}

// Warning lamps: amber domes that blink out of step.
export class Lamps {
  constructor(scene) { this.scene = scene; this.at = []; }
  add(x, y, z, { color = '#ff9a1f', rate = 1, size = 1 } = {}) { this.at.push([x, y, z, color, rate, size]); return this; }
  finish() {
    const g = dome(0.13, 1.3, 14), n = this.at.length, beat = new Float32Array(n * 2), c = new THREE.Color();
    const mat = new THREE.ShaderMaterial({
      uniforms: { clock },
      vertexShader: 'attribute vec2 beat; uniform float clock; varying vec3 vC; varying float vN; void main() { vec4 w = instanceMatrix * vec4(position, 1.0); vN = 0.6 + 0.4 * normal.y; float on = smoothstep(0.55, 0.75, fract(clock * beat.y + beat.x)); vC = instanceColor * mix(0.45, 1.5, on); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec3 vC; varying float vN; void main() { gl_FragColor = vec4(vC * vN, 1.0);\n#include <colorspace_fragment>\n}',
    });
    this.mesh = new THREE.InstancedMesh(g, mat, n); this.mesh.frustumCulled = false;
    this.at.forEach(([x, y, z, color, rate, size], i) => { this.mesh.setMatrixAt(i, pose(x, y, z, 0, size)); this.mesh.setColorAt(i, c.set(color)); beat[i * 2] = (i * 0.37) % 1; beat[i * 2 + 1] = rate * 0.8; });
    this.mesh.geometry.setAttribute('beat', new THREE.InstancedBufferAttribute(beat, 2));
    this.scene.add(this.mesh);
  }
}

// A photograph on a board. The picture loads when the camera first comes near.
const waiting = [];
export function photo(item, w, h, { fit = 'cover' } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color: '#c9c4b8' });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  waiting.push({ mesh, load() {
    const img = new Image(); img.src = mediaUrl(item.src);
    img.decode().then(() => {
      const cv = document.createElement('canvas'), W = (cv.width = Math.min(1024, img.naturalWidth)), H = (cv.height = Math.round(W * h / w)), k = cv.getContext('2d');
      const s = (fit === 'cover' ? Math.max : Math.min)(W / img.naturalWidth, H / img.naturalHeight), dw = img.naturalWidth * s, dh = img.naturalHeight * s;
      k.fillStyle = '#fbf8f0'; k.fillRect(0, 0, W, H); k.imageSmoothingQuality = 'high'; k.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      mat.map = map; mat.color.set('#ffffff'); mat.toneMapped = false; mat.needsUpdate = true;
    }).catch(() => {});
  } });
  return mesh;
}
export function loadPhotos(x, reach) {
  const p = new THREE.Vector3();
  for (let i = waiting.length - 1; i >= 0; i--) if (Math.abs(waiting[i].mesh.getWorldPosition(p).x - x) < reach) waiting.splice(i, 1)[0].load();
}

// A billboard on two legs, with lamps along the top. Returns the photo mesh; the frame goes into the Build.
export function billboard(b, group, item, x, z, w, h, { lift = 1.5, ry = 0, frame = C.white } = {}) {
  b.at(x, 0, z, () => {
    for (const s of [-1, 1]) { b.box(C.charcoal, s * w * 0.34, 0, -0.16, 0.22, lift + h * 0.6, 0.22, { r: 0.04 }); b.box(C.charcoal, s * w * 0.34, 0, -0.16, 0.5, 0.1, 0.9, { r: 0.04 }); }
    b.box(frame, 0, lift - 0.16, 0, w + 0.36, h + 0.32, 0.18, { r: 0.05 });
    for (const s of [-1, 0, 1]) { b.barZ(C.charcoal, s * w * 0.32, lift + h + 0.26, 0.24, 0.035, 0.6, { seg: 8 }); b.add(cyl(0.17, 0.16, { top: 0.08, seg: 14 }), C.charcoal, s * w * 0.32, lift + h + 0.2, 0.55, { rx: 0.4 }); }
  }, { ry });
  const m = photo(item, w, h); m.position.set(x + Math.sin(ry) * 0.1, lift + h / 2, z + Math.cos(ry) * 0.1); m.rotation.y = ry; group.add(m);
  return m;
}

// Loose granules, in the colours of the car.
export const GRANULES = ['#1746c4', '#5a28c0', '#0a9aa6', '#e0217c', '#f5b81e', '#0b8fa3', '#f3efe6'];
export const granule = () => new THREE.IcosahedronGeometry(0.075, 1);
export { inst, show };
