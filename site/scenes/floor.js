// Cylinder 3, Ingenics. An invented factory: the route of one part starts as a tangle, the
// machines move into a U-shaped line, and then there is room for a new one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, cyl } from '../toy.js';
import { lerp, inv, smooth } from '../kit.js';
import { stage, paint, solid, drawn } from './stage.js';

const W = 11.4, D = 7.6;
// Where each machine stands: in the tangle, in the U, and once the new one has joined.
const STEPS = [
  [[-3.5, -2.3], [-3.6, -1.75], [-3.7, -1.75]], [[2.5, 2.2], [-1.2, -1.75], [-1.5, -1.75]], [[-1.2, 2.3], [1.2, -1.75], [0.7, -1.75]], [[3.8, -2.1], [3.6, -1.75], [2.9, -1.75]],
  [[4.6, 0], [4.6, 0], [4.5, 0]],
  [[-3.3, 1.3], [3.6, 1.75], [2.9, 1.75]], [[0.9, -2.3], [1.2, 1.75], [0.7, 1.75]], [[-0.6, 0], [-1.2, 1.75], [-1.5, 1.75]], [[3.9, 0.6], [-3.6, 1.75], [-3.7, 1.75]],
];
const NEW = 4;

export default function floor(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#2c4585', glow: '#6d8bd6', floor: -0.2, lamp: [-5, 9, 4], reach: 8, shade: 0.35 });
  const plan = drawn(1536, 1024, (g, w, h) => {
    g.fillStyle = '#3a5dbd'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 2;
    for (let i = 1; i < 24; i++) { g.beginPath(); g.moveTo((i * w) / 24, 0); g.lineTo((i * w) / 24, h); g.moveTo(0, (i * h) / 16); g.lineTo(w, (i * h) / 16); g.stroke(); }
    g.strokeStyle = '#fff'; g.lineWidth = 9; g.strokeRect(34, 34, w - 68, h - 68);
    g.strokeStyle = '#3a5dbd'; g.lineWidth = 14; for (const y of [0.27, 0.73]) { g.beginPath(); g.moveTo(34, h * y - 50); g.lineTo(34, h * y + 50); g.stroke(); }
  });
  const slab = solid(box(W, 0.2, D, 0.05), paint('#1b3594', 0.7), scene, [0, -0.1, 0]);
  const top = solid(new THREE.PlaneGeometry(W - 0.1, D - 0.1).rotateX(-Math.PI / 2), paint('#ffffff', 0.75, 0, { map: plan }), scene, [0, 0.004, 0]); slab.castShadow = top.castShadow = false;

  // Three kinds of plain machines, numbered in the order the part visits them.
  const kinds = [
    () => mergeGeometries([box(1.25, 0.62, 0.95, 0.06).translate(0, 0.31, 0), box(0.55, 0.42, 0.7, 0.05).translate(-0.28, 0.8, 0)]),
    () => mergeGeometries([box(1.35, 0.4, 0.85, 0.06).translate(0, 0.2, 0), cyl(0.2, 0.75, { seg: 20 }).translate(-0.35, 0.7, 0), box(0.7, 0.16, 0.26, 0.04).translate(-0.1, 1.05, 0)]),
    () => mergeGeometries([box(0.95, 0.95, 0.95, 0.08).translate(-0.15, 0.475, 0), box(0.5, 0.35, 0.7, 0.05).translate(0.5, 0.175, 0)]),
  ];
  const white = paint('#f4f7ff', 0.45), yellow = paint('#ffc93a', 0.45);
  const machines = STEPS.map((_, i) => {
    const g = new THREE.Group(); scene.add(g); solid(kinds[i % 3](), i === NEW ? yellow : white, g);
    const label = drawn(128, 128, (q) => { q.fillStyle = '#fff'; q.font = '800 104px Anybody, Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(i + 1, 64, 70); });
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: label, transparent: true, depthWrite: false })); n.position.set(0, 0.012, 0.86); g.add(n);
    return g;
  });

  const N = 460, dashes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.02, 0.075), new THREE.MeshBasicMaterial({ color: '#ffd44f' }), N), o = new THREE.Object3D();
  dashes.frustumCulled = false; scene.add(dashes);
  return {
    scene, camera,
    update({ t, time }) {
      const join = smooth(0.7, 0.8, t), stops = [new THREE.Vector3(-6.3, 0.03, -1.75)];
      STEPS.forEach(([a, u, v], i) => {
        const k = i > NEW ? i - 1 : i, move = smooth(0.14 + k * 0.05, 0.27 + k * 0.05, t), g = machines[i];
        g.position.set(lerp(lerp(a[0], u[0], move), v[0], join), i === NEW ? lerp(7, 0, smooth(0.74, 0.86, t)) : Math.sin(move * Math.PI) * 0.55, lerp(lerp(a[1], u[1], move), v[1], join));
        g.visible = i !== NEW || t > 0.74;
        if (i !== NEW) stops.push(new THREE.Vector3(g.position.x, 0.03, g.position.z)); else if (t > 0.84) stops.push(new THREE.Vector3(lerp(4.05, g.position.x, smooth(0.84, 0.9, t)), 0.03, 0));
      });
      stops.push(new THREE.Vector3(-6.3, 0.03, 1.75));
      const path = new THREE.CatmullRomCurve3(stops, false, 'centripetal'), length = path.getLength(), n = Math.min(N, Math.floor(length / 0.21)), run = (time * 0.7) % 0.21;
      dashes.count = n;
      for (let i = 0; i < n; i++) {
        const k = Math.min(1, (i * 0.21 + run) / length), p = path.getPointAt(k), d = path.getTangentAt(k);
        o.position.copy(p); o.rotation.y = Math.atan2(-d.z, d.x); o.updateMatrix(); dashes.setMatrixAt(i, o.matrix);
      }
      dashes.instanceMatrix.needsUpdate = true;
      return { shot: { at: [0, 0, 0], az: lerp(-34, 14, t), el: lerp(44, 62, t), w: 13.2, h: 9 } };
    },
  };
}
