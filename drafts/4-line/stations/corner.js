// About: the corner of the hall that is not work. A coupe on a lift with its wheels off, skis on the wall, bags packed, a road to drive.
import * as THREE from 'three';
import { Build, C, METAL, SHINE, box, cyl, pipe, ball, hose, lathe, plate, toy } from '../toy.js';
import { Path, pose } from '../life.js';
import { coupe, coupeWheel, COUPE } from './coupe.js';
import { clamp, lerp, smooth, seeded } from '../shared/kit.js';

export function corner(ctx, X) {
  const { floor, crowd, scene } = ctx, group = new THREE.Group(); group.position.x = X; scene.add(group);
  const b = new Build(), x0 = -5.6, x1 = 9.4, z0 = -13.2, z1 = -3.0, y = 0.3;

  // Tiled plinth and two walls.
  b.box(C.white, (x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, y, z1 - z0, { r: 0.08 });
  const n = 10, m = 7, tw = (x1 - x0 - 0.5) / n, td = (z1 - z0 - 0.5) / m;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if ((i + j) % 2) b.box('#d5d3cc', x0 + 0.25 + (i + 0.5) * tw, y - 0.01, z0 + 0.25 + (j + 0.5) * td, tw - 0.03, 0.02, td - 0.03, { r: 0.006 });
  b.box(C.white, (x0 + x1) / 2, y, z0 + 0.2, x1 - x0, 5.6, 0.4, { r: 0.08 }).box(C.blue, (x0 + x1) / 2 - 0.1, y, z0 + 0.43, x1 - x0 - 0.3, 1.5, 0.08, { r: 0.02 }).box(C.charcoal, (x0 + x1) / 2 - 0.1, y + 1.5, z0 + 0.45, x1 - x0 - 0.3, 0.1, 0.12, { r: 0.02 });
  b.box(C.white, x1 - 0.2, y, (z0 + z1) / 2 - 1.2, 0.4, 5.6, z1 - z0 - 2.4, { r: 0.08 }).box(C.blue, x1 - 0.43, y, (z0 + z1) / 2 - 1.2, 0.08, 1.5, z1 - z0 - 2.6, { r: 0.02 }).box(C.charcoal, x1 - 0.45, y + 1.5, (z0 + z1) / 2 - 1.2, 0.12, 0.1, z1 - z0 - 2.6, { r: 0.02 });
  floor.blob(X + (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, { soft: 1.2, dark: 0.55 });

  // Tool wall: board, spanners by size, a hammer, coiled air hose.
  b.box('#c9a06a', -2.7, 2.55, z0 + 0.46, 4.2, 2.3, 0.1, { r: 0.03 });
  for (let i = 0; i < 7; i++) { const h = 1.45 - i * 0.14, x = -4.4 + i * 0.36, z = z0 + 0.56; b.box(C.steel, x, 3.0 - h / 2 + 0.62, z, 0.09, h, 0.05, { r: 0.02, ...METAL }); b.add(pipe(0.12, 0.05, 0.05, { seg: 12 }), C.steel, x, 3.62 + h / 2, z, { rx: Math.PI / 2, ...METAL }).add(pipe(0.12, 0.05, 0.05, { seg: 6 }), C.steel, x, 3.62 - h / 2, z, { rx: Math.PI / 2, ...METAL }); }
  b.box('#8a5a2c', -1.5, 2.95, z0 + 0.56, 0.1, 1.2, 0.08, { r: 0.02 }).box(C.charcoal, -1.5, 4.1, z0 + 0.58, 0.56, 0.24, 0.18, { r: 0.05 });
  for (let i = 0; i < 3; i++) b.add(pipe(0.44 - i * 0.02, 0.36 - i * 0.02, 0.08, { seg: 24 }), C.red, -0.85 + 0.02 * i, 3.4, z0 + 0.58 + i * 0.08, { rx: Math.PI / 2 });

  // Skis and poles leaning on the right-hand wall.
  const ski = (z, color, tilt) => { b.at(x1 - 0.62, y, z, () => { b.box(color, 0, 0, 0, 0.09, 4.0, 0.26, { r: 0.03 }).add(box(0.09, 0.5, 0.26, 0.03), color, -0.14, 4.18, 0, { rz: 0.55 }).box(C.white, -0.055, 2.5, 0, 0.02, 0.9, 0.2, { r: 0.005 }).box(C.charcoal, -0.1, 1.6, 0, 0.16, 0.7, 0.2, { r: 0.04 }); }, { rz: -0.055, rx: tilt }); };
  ski(-10.9, C.red, 0.05); ski(-10.5, C.red, -0.02); ski(-9.5, C.blue, 0.03); ski(-9.1, C.blue, -0.03);
  for (const z of [-10.05, -8.6]) for (const s of [-0.1, 0.1]) b.at(x1 - 0.68, y, z + s, () => b.box(C.steel, 0, 0, 0, 0.05, 3.1, 0.05, { r: 0.02, ...METAL }).box(C.charcoal, 0, 2.9, 0, 0.11, 0.42, 0.11, { r: 0.04 }).post(C.charcoal, 0, 0.22, 0, 0.15, 0.03, { seg: 12, b: 0.01 }), { rz: -0.07 });

  // Winding-road sign.
  b.at(6.6, 0, z0 + 0.55, () => { b.add(box(1.75, 1.75, 0.08, 0.05), C.ink, 0, 4.15, 0, { rz: Math.PI / 4 }).add(box(1.6, 1.6, 0.1, 0.05), C.floor, 0, 4.15, 0.01, { rz: Math.PI / 4 }); b.add(hose([[0, -0.72, 0], [0, -0.45, 0], [0.24, -0.2, 0], [-0.2, 0.12, 0], [0, 0.42, 0], [0, 0.6, 0]], 0.07, { seg: 28, rad: 6 }), C.ink, 0, 4.15, 0.07, { s: [1, 1, 0.4] }).add(cyl(0.2, 0.3, { top: 0.01, seg: 3 }), C.ink, 0, 4.86, 0.08, { s: [1, 1, 0.3] }); });

  // Bags packed.
  const bag = (x, z, w, h, d, color, trim, ry) => b.at(x, y, z, () => { b.box(color, 0, 0.04, 0, w, h, d, { r: 0.1 }); for (const s of [-1, 1]) b.box(trim, s * w * 0.28, 0.035, 0, 0.12, h + 0.02, d + 0.02, { r: 0.03 }).box(C.brass, s * w * 0.28, h * 0.62, d / 2, 0.16, 0.14, 0.05, { r: 0.02, ...METAL }); b.add(hose([[-0.24, 0, 0], [-0.2, 0.17, 0], [0.2, 0.17, 0], [0.24, 0, 0]], 0.045, { seg: 12, rad: 6 }), trim, 0, h + 0.04, 0); }, { ry });
  bag(7.2, -7.1, 1.7, 1.25, 0.6, '#a9642c', '#5d3415', -0.5); bag(7.7, -5.9, 1.25, 0.95, 0.5, C.blue, C.white, -0.25);

  // Trolley, tyre pile, jack, stool, oil cans.
  b.at(3.9, y, -4.6, () => { b.box(C.red, 0, 0.26, 0, 1.6, 1.35, 0.95, { r: 0.08 }).box(C.charcoal, 0, 1.6, 0, 1.7, 0.1, 1.05, { r: 0.04 }); for (let i = 0; i < 4; i++) b.box(C.white, -0.02, 0.4 + i * 0.29, 0.49, 1.2, 0.05, 0.05, { r: 0.02 }); for (const x of [-0.6, 0.6]) for (const z of [-0.35, 0.35]) b.barZ(C.rubber, x, 0.14, z, 0.14, 0.1, { seg: 12 }); b.box(C.steel, -0.35, 1.7, 0.1, 0.7, 0.06, 0.1, { r: 0.02, ry: 0.5, ...METAL }).box(C.steel, 0.2, 1.7, -0.15, 0.6, 0.06, 0.1, { r: 0.02, ry: -0.3, ...METAL }).post(C.blue, 0.55, 1.7, 0.2, 0.13, 0.34, { seg: 12 }); }, { ry: -0.35 });
  b.post(C.charcoal, 1.9, y, -3.9, 0.36, 0.1, { seg: 18 }).post(C.steel, 1.9, y + 0.1, -3.9, 0.07, 0.6, METAL).post(C.red, 1.9, y + 0.7, -3.9, 0.42, 0.16, { seg: 22 });
  for (const [x, z, c] of [[-4.9, -11.6, C.blue], [-4.3, -12.0, C.white], [-4.5, -11.2, C.red]]) b.post(c, x, y, z, 0.24, 0.72, { seg: 16 }).post(C.charcoal, x, y + 0.72, z, 0.07, 0.12, { seg: 8 });
  for (let i = 0; i < 3; i++) b.add(pipe(0.52, 0.28, 0.34, { seg: 24, b: 0.08 }), C.rubber, -4.5, y + 0.18 + i * 0.35, -6.2, { rough: 0.85 });
  // Plant in a drum.
  b.post(C.white, 8.3, y, -3.9, 0.4, 0.75, { seg: 18 }); const r = seeded(4); for (let i = 0; i < 9; i++) { const a = i * 0.7, l = 0.7 + r() * 0.6; b.add(plate([[0, 0, 0.01], [l * 0.5, -0.16, 0.2], [l, 0, 0.02], [l * 0.5, 0.16, 0.2]], 0.05, { bevel: 0.01, steps: 1 }), i % 2 ? '#2f9a5c' : C.green, 8.3, y + 0.72, -3.9, { ry: a, rz: 0.55 + r() * 0.7 }); }

  // Map with a route and pins.
  group.add(b.mesh()); group.add(routeMap(4.0 - 0.6, 3.95, z0 + 0.47));

  // Scissor lift.
  const lx = 0.4, lz = -8.4;
  b.box(C.charcoal, lx, y, lz, 3.7, 0.16, 1.7, { r: 0.05 }); for (const s of [-1, 1]) b.box(C.red, lx, y + 0.02, lz + s * 1.05, 4.1, 0.05, 0.12, { r: 0.02 });
  const base = b.mesh(); group.add(base);
  b.box(C.red, 0, -0.18, 0, 4.0, 0.18, 1.5, { r: 0.05 }).box(C.charcoal, 0, 0, 0.5, 3.4, 0.14, 0.3, { r: 0.03 }).box(C.charcoal, 0, 0, -0.5, 3.4, 0.14, 0.3, { r: 0.03 });
  b.at(0, 0.02, 0, () => coupe(b, C.blue));
  const car = b.mesh(); group.add(car);
  b.add(box(1, 0.16, 0.12, 0.03), C.charcoal); const legs = new THREE.InstancedMesh(b.geometry(), toy(), 8); legs.castShadow = true; legs.frustumCulled = false; group.add(legs);
  coupeWheel(b); const wheels = new THREE.InstancedMesh(b.geometry(), toy(), 4); wheels.castShadow = wheels.receiveShadow = true; wheels.frustumCulled = false; group.add(wheels);
  // Where each wheel comes to rest: two leaning on the car's side of the plinth, two stacked flat.
  const rest = [[3.55, y + 0.17, -6.6, Math.PI / 2, 0], [3.6, y + 0.49, -6.62, Math.PI / 2, 0.5], [-2.9, y + 0.17, -5.6, Math.PI / 2, 0], [-2.0, y + 0.42, -4.9, 0.0, 0.25]];
  const on = [[COUPE.front, 1], [COUPE.front, -1], [COUPE.rear, 1], [COUPE.rear, -1]];

  // The long drive: a painted road in front of the line, and the car already packed.
  const bend = new Path([[X - 9, 5.4, 2], [X - 3, 4.6, 3], [X + 2, 7.8, 3], [X + 8, 4.8, 3], [X + 13.5, 6.4, 2.4], [X + 14, 11.5, 2.4], [X + 8, 13.4, 3], [X + 2, 11.0, 3], [X - 4, 13.6, 3], [X - 9.4, 11.6, 2.4]], { round: 3 });
  const track = []; for (let s = 0; s < bend.length; s += 0.5) { const p = bend.at(s); track.push([p.x, p.z]); }
  floor.ribbon(track, 2.3, C.white, true).ribbon(track, 2.0, C.charcoal, true);
  for (let s = 0; s < bend.length; s += 1.5) { const p = bend.at(s), q = bend.at(s + 0.75); floor.line(p.x, p.z, q.x, q.z, 0.1, C.white); }
  coupe(b, C.white, { hubs: false, rack: true }); for (const [x, s] of on) coupeWheel(b, x, COUPE.y, s * COUPE.z, s);
  const tourer = b.mesh(); tourer.scale.setScalar(0.46); group.add(tourer);

  crowd.add({ x: X - 0.6, z: -5.6, y, ry: 1.9, coat: C.charcoal, hat: C.red }); const under = crowd.add({ x: X + 0.7, z: -8.0, y: y + 0.1, ry: 0.4, coat: C.white, hat: C.blue });
  crowd.add({ x: X + 6.3, z: -5.2, y, ry: 2.9, coat: C.red, hat: C.white });

  const at = {};
  return {
    group, half: 17, carAt: (p) => lerp(-6, 7, p),
    pose: () => { const k = smooth(0.6, 1.4, ctx.aspect()); return { x: lerp(1.6, 2.6, k), y: 0.8, z: lerp(-5.4, -3.8, k), w: lerp(20, 22.5, k), h: lerp(18, 20.5, k), az: 0.52, pitch: 0.66, sx: 0.52, sy: 0.55 }; },
    update(p, t) {
      const up = ctx.still ? 1 : smooth(0.02, 0.36, p), h = lerp(0.75, 2.5, up) + (ctx.still ? 0 : Math.sin(t * 0.6) * 0.02);
      car.position.set(lx, y + h, lz);
      const L = 3.5, a = Math.asin(clamp((h - 0.35) / L, 0, 1));
      for (let i = 0; i < 4; i++) { const s = i < 2 ? 1 : -1, d = i % 2 ? 1 : -1; legs.setMatrixAt(i, pose(lx, y + 0.12 + (h - 0.3) / 2, lz + s * (0.62 + (i % 2) * 0.13), 0, [L, 1, 1], 0, d * a)); }
      legs.count = 4; legs.instanceMatrix.needsUpdate = true; under.hidden = h < 1.7;
      for (let i = 0; i < 4; i++) {
        const [wx, s] = on[i], k = ctx.still ? 1 : smooth(0.34 + i * 0.11, 0.52 + i * 0.11, p), R = rest[i];
        const ax = lx + wx, ay = y + h + 0.02 + COUPE.y, az = lz + s * COUPE.z, out = smooth(0, 0.3, k), go = smooth(0.25, 1, k);
        wheels.setMatrixAt(i, pose(lerp(ax, R[0], go), lerp(ay, R[1], go * go) + Math.sin(go * Math.PI) * 0.9, lerp(az + s * out * 0.8, R[2], go), 0, 1, lerp(0, R[3], go), lerp(0, R[4] + 6.28, go)));
      }
      wheels.instanceMatrix.needsUpdate = true;
      bend.at(t * 3.2, at); tourer.position.set(at.x - X, 0.01, at.z); tourer.rotation.y = at.ry; tourer.rotation.x = 0;
    },
  };
}

// An invented country with a real route: mountains, a coast, and a red line with pins.
function routeMap(x, y, z) {
  const cv = document.createElement('canvas'), k = cv.getContext('2d'); cv.width = 768; cv.height = 512;
  k.fillStyle = '#dcebdc'; k.fillRect(0, 0, 768, 512); k.fillStyle = '#a9d3e6'; k.beginPath(); k.moveTo(0, 360); k.bezierCurveTo(120, 300, 160, 420, 300, 400); k.bezierCurveTo(420, 380, 440, 512, 520, 512); k.lineTo(0, 512); k.fill();
  k.fillStyle = '#c4dcb8'; for (const [a, b, r] of [[600, 120, 110], [470, 210, 80], [180, 130, 90]]) { k.beginPath(); k.ellipse(a, b, r, r * 0.6, 0.3, 0, 7); k.fill(); }
  k.fillStyle = '#9aa7a0'; k.strokeStyle = '#fff'; for (const [a, b, s] of [[560, 130, 46], [610, 110, 60], [665, 140, 44], [470, 214, 34], [170, 140, 40], [214, 120, 52]]) { k.fillStyle = '#8f9b98'; k.beginPath(); k.moveTo(a - s, b + s * 0.7); k.lineTo(a, b - s * 0.6); k.lineTo(a + s, b + s * 0.7); k.fill(); k.fillStyle = '#fff'; k.beginPath(); k.moveTo(a - s * 0.35, b - s * 0.14); k.lineTo(a, b - s * 0.6); k.lineTo(a + s * 0.35, b - s * 0.14); k.lineTo(a + s * 0.1, b); k.lineTo(a - s * 0.1, b - s * 0.06); k.fill(); }
  k.strokeStyle = '#fff'; k.lineWidth = 9; for (const c of [[0, 90, 200, 300, 420, 200, 768, 330], [120, 0, 260, 180, 380, 330, 640, 512], [768, 60, 560, 260, 420, 300, 330, 380]]) { k.beginPath(); k.moveTo(c[0], c[1]); k.bezierCurveTo(...c.slice(2)); k.stroke(); }
  k.strokeStyle = C.red; k.lineWidth = 10; k.lineJoin = k.lineCap = 'round'; const way = [[90, 210], [180, 250], [250, 200], [330, 262], [410, 236], [470, 300], [560, 250], [640, 210], [700, 262]]; k.beginPath(); way.forEach(([a, b], i) => (i ? k.lineTo(a, b) : k.moveTo(a, b))); k.stroke();
  for (const i of [0, 3, 5, 8]) { const [a, b] = way[i]; k.fillStyle = C.ink; k.beginPath(); k.arc(a, b, 17, 0, 7); k.fill(); k.fillStyle = '#fff'; k.beginPath(); k.arc(a, b, 7, 0, 7); k.fill(); }
  k.strokeStyle = '#17181b22'; k.lineWidth = 2; for (const f of [1 / 3, 2 / 3]) { k.beginPath(); k.moveTo(768 * f, 0); k.lineTo(768 * f, 512); k.stroke(); } k.beginPath(); k.moveTo(0, 256); k.lineTo(768, 256); k.stroke();
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const g = new THREE.Group(), b = new Build(); b.box(C.charcoal, 0, -1.22, 0, 3.55, 2.42, 0.08, { r: 0.03 }); g.add(b.mesh());
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.36, 2.24), new THREE.MeshStandardMaterial({ map, roughness: 0.9 })); m.position.z = 0.05; m.receiveShadow = true; g.add(m); g.position.set(x, y, z);
  return g;
}
