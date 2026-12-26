// Cylinder 5, binder jetting. The title is printed into a bed of metal powder pass by pass, dug
// out and sintered. Then the part it is about: a cyclone separator, cut open, with gas in it.
import * as THREE from 'three';
import { revolve, contour, face, box as rect, disc } from '../geometry.js';
import { box, cyl, lathe, ball } from '../toy.js';
import { byId } from '../content.js';
import { lerp, inv, clamp, smooth, seeded } from '../kit.js';
import { stage, paint, solid, drawn } from './stage.js';

const BED = [4.4, 3.5], LAYERS = 30, STEP = 0.018, DEEP = LAYERS * STEP, PASSES = 6, RAD = Math.PI / 180;

export default function jet(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#1b1e21', glow: '#4b5157', floor: -0.75, lamp: [-4, 8, 4], reach: 5, shade: 0.5 });
  const words = byId['cyclone-separator'].title.toUpperCase().split(' '), rand = seeded(5);
  const letters = (ink) => drawn(1320, 1050, (g, w, h) => {
    g.fillStyle = '#000'; if (ink === '#fff') g.fillRect(0, 0, w, h);
    g.fillStyle = ink; g.textBaseline = 'alphabetic'; g.font = '800 300px Anybody, "Arial Black", Arial';
    words.forEach((word, i) => { const m = g.measureText(word); g.save(); g.translate(60, 60 + (i + 1) * 232); g.scale((w - 120) / m.width, 0.94); g.fillText(word, 0, 0); g.restore(); });
  });

  // Machine: a tray of powder, a gantry with the print head, and the roller that spreads each layer.
  const rig = new THREE.Group(), dark = paint('#3a4046', 0.45, 0.4), steel = paint('#cfd5d9', 0.25, 1); scene.add(rig);
  const grain = drawn(512, 512, (g) => { g.fillStyle = '#b9b0a4'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 26000; i++) { const v = 130 + rand() * 90; g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.88})`; g.fillRect(rand() * 512, rand() * 512, 1.4, 1.4); } });
  const powder = solid(new THREE.PlaneGeometry(...BED).rotateX(-Math.PI / 2), paint('#ffffff', 1, 0, { map: grain }), rig);
  for (const s of [-1, 1]) { solid(box(BED[0] + 0.5, 0.75, 0.25, 0.04), dark, rig, [0, -0.32, s * (BED[1] / 2 + 0.12)]); solid(box(0.25, 0.75, BED[1], 0.04), dark, rig, [s * (BED[0] / 2 + 0.12), -0.32, 0]); solid(cyl(0.04, 7).rotateZ(Math.PI / 2), steel, rig, [0, 0.32, s * (BED[1] / 2 + 0.12)]); }
  const before = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), sheet = new THREE.PlaneGeometry(BED[0] - 0.3, BED[1] - 0.3).rotateX(-Math.PI / 2);
  const wet = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ map: letters('#4b4138'), transparent: true, depthWrite: false, clippingPlanes: [before] })); wet.position.y = 0.004; wet.renderOrder = 2; rig.add(wet);
  const head = new THREE.Group(), roller = new THREE.Group(); rig.add(head, roller);
  solid(box(0.62, 0.42, BED[1] + 0.5, 0.06), dark, head, [0, 0.42, 0]); solid(box(0.1, 0.05, BED[1] - 0.2, 0.01), new THREE.MeshBasicMaterial({ color: '#ff7a1a' }), head, [0, 0.19, 0]);
  const barrel = solid(cyl(0.17, BED[1], { seg: 24 }).rotateX(Math.PI / 2), steel, roller, [0, 0.18, 0]);

  // The printed title: a stack of thin sheets with the letters cut out, exactly like the layers.
  const metal = paint('#b9b0a4', 0.95, 0, { alphaMap: letters('#fff'), alphaTest: 0.5, emissive: '#ff3600', emissiveIntensity: 0 }), stack = new THREE.InstancedMesh(sheet, metal, LAYERS), m4 = new THREE.Matrix4(), tint = new THREE.Color();
  for (let i = 0; i < LAYERS; i++) { stack.setMatrixAt(i, m4.makeTranslation(0, (i + 1 - LAYERS) * STEP - 0.004, 0)); stack.setColorAt(i, tint.setScalar(i === LAYERS - 1 ? 1 : i % 3 ? 0.5 : 0.36)); }
  stack.castShadow = stack.receiveShadow = true; stack.frustumCulled = false; scene.add(stack);
  const sand = paint('#b9b0a4').color.clone(), iron = new THREE.Color('#d4dade');

  // Loose powder being blown away.
  const dust = new THREE.BufferGeometry(), D = 900, spots = Float32Array.from({ length: D * 3 }, (_, i) => (i % 3 === 0 ? (rand() - 0.5) * BED[0] : i % 3 === 1 ? rand() : (rand() - 0.5) * BED[1]));
  dust.setAttribute('position', new THREE.BufferAttribute(spots, 3));
  const blow = { k: { value: 0 } }, cloud = new THREE.Points(dust, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: blow,
    vertexShader: 'uniform float k; varying float a; void main() { float l = clamp(k * 2.0 - position.y, 0.0, 1.0); a = l * (1.0 - l) * 3.0; vec3 p = vec3(position.x + l * l * (3.0 + position.y * 2.0), l * (0.4 + 1.5 * position.y) + 0.15 * sin(position.z * 9.0 + l * 5.0), position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); gl_PointSize = 3.0; }',
    fragmentShader: 'varying float a; void main() { gl_FragColor = vec4(0.78, 0.73, 0.66, a); }' }));
  cloud.frustumCulled = false; scene.add(cloud);

  // The separator, cut open towards the viewer. Heights run along x here and are turned upright.
  const part = new THREE.Group(), cast = paint('#c2c8cc', 0.42, 0.75, { side: THREE.DoubleSide }), from = 152 * RAD, sweep = 236 * RAD; scene.add(part);
  const wall = (x, r) => Math.max(Math.min(rect(x, r, 0, 1.78, 0.74, 0.88, 0.03), disc(x, r, 1.92, 1.02, 0.37)), -disc(x, r, 1.92, 1.02, 0.27), -rect(x, r, 1.74, 1.9, 0.6, 0.86));
  const upright = new THREE.Group(); upright.rotation.z = Math.PI / 2; part.add(upright);
  for (const { outer, holes } of contour(wall, [-0.1, 2.4], [0.5, 1.5], 0.016)) {
    for (const loop of [outer, ...holes]) solid(revolve([...loop, loop[0]].reverse(), { from, sweep, seg: 72, smooth: true }), cast, upright);
    for (const a of [from, from + sweep]) solid(face(outer, 0, holes).rotateX(a), paint('#ff8a3c', 0.6, 0, { side: THREE.DoubleSide }), upright);
  }
  solid(box(2.6, 0.16, 2.6, 0.04), cast, part, [0, -0.08, 0]);
  solid(lathe([[0, 0.22], [0.12, 0.26], [0.2, 0.42], [0.22, 0.9], [0.16, 1.06], [0, 1.12]], 32), cast, part);
  const vane = [], tris = []; for (let v = 0; v < 6; v++) for (let i = 0; i <= 10; i++) for (let j = 0; j <= 4; j++) { const h = i / 10, r = lerp(0.2, 0.75, j / 4), a = (v / 6) * Math.PI * 2 + h * h * 1.15; vane.push(r * Math.cos(a), 0.34 + h * 0.6, r * Math.sin(a)); if (i && j) { const q = v * 55 + i * 5 + j; tris.push(q - 6, q - 5, q - 1, q - 5, q, q - 1); } }
  const blades = new THREE.BufferGeometry(); blades.setAttribute('position', new THREE.Float32BufferAttribute(vane, 3)); blades.setIndex(tris); blades.computeVertexNormals(); solid(blades, cast, part);
  const N = 320, drops = new THREE.InstancedMesh(ball(0.028, 8), paint('#5cc4ff', 0.15, 0, { emissive: '#1d6fae', emissiveIntensity: 0.7 }), N), G = 110, gas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.3, 0.012), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }), G);
  const seeds = Array.from({ length: N }, () => [rand(), rand(), rand() * 7]), o = new THREE.Object3D(); drops.frustumCulled = gas.frustumCulled = false; part.add(drops, gas);
  function flow(time) {
    for (let i = 0; i < N; i++) {
      const [a, b, c] = seeds[i], p = (a + time * 0.16) % 1, y = p < 0.2 ? lerp(0.02, 0.34, p / 0.2) : p < 0.36 ? lerp(0.34, 0.94, (p - 0.2) / 0.16) : p < 0.8 ? lerp(0.94, 1.8, (p - 0.36) / 0.44) : 1.82;
      const turn = c + (p > 0.2 ? clamp((p - 0.2) / 0.16) ** 2 * 1.15 : 0) + (p > 0.36 ? (p - 0.36) * 15 : 0), r = p < 0.8 ? lerp(lerp(0.3, 0.68, b), 0.71, smooth(0.36, 0.55, p)) : lerp(0.71, 1.2, smooth(0.8, 0.9, p));
      o.position.set(r * Math.cos(turn), y - (p > 0.9 ? (p - 0.9) * 0.6 : 0), r * Math.sin(turn)); o.rotation.set(0, 0, 0); o.scale.setScalar(p > 0.97 ? 0.01 : lerp(0.6, 1.3, b)); o.updateMatrix(); drops.setMatrixAt(i, o.matrix);
      if (i < G) { const g = (b + time * 0.35) % 1, q = 0.12 + 0.5 * a, h = g * 3.4, w = c + clamp((h - 0.34) / 0.6) * 1.2 + Math.max(0, h - 0.9) * 0.9; o.position.set(q * Math.cos(w), h, q * Math.sin(w)); o.rotation.set(0, 0, 0); o.scale.setScalar(1); o.updateMatrix(); gas.setMatrixAt(i, o.matrix); }
    }
    drops.instanceMatrix.needsUpdate = gas.instanceMatrix.needsUpdate = true;
  }
  return {
    scene, camera,
    update({ t, time }) {
      const print = inv(0, 0.42, t) * PASSES, k = print >= PASSES ? 1 : print % 1, out = lerp(-2.8, 2.8, smooth(0, 0.5, k)), back = lerp(2.9, -2.9, smooth(0.5, 1, k));
      head.position.x = k < 0.5 ? out : lerp(2.8, -2.8, smooth(0.55, 1, k)); roller.position.x = k < 0.5 ? 2.9 : back; barrel.rotation.z = back * 6;
      before.constant = k < 0.5 ? out : back - 0.02; wet.visible = t > 0 && t < 0.42;
      const dig = smooth(0.43, 0.54, t), lift = smooth(0.52, 0.63, t), oven = inv(0.62, 0.75, t), away = smooth(0.76, 0.86, t), show = smooth(0.77, 0.89, t);
      powder.position.y = -dig * (DEEP + 0.03); blow.k.value = inv(0.43, 0.6, t); cloud.visible = t > 0.43 && t < 0.62;
      head.position.y = roller.position.y = dig * 2.5; head.visible = roller.visible = dig < 0.95; rig.position.y = -lift * 5; rig.visible = lift < 0.99;
      stack.position.y = lift * 0.55 + away * 5; stack.rotation.x = lift * 0.35; stack.visible = away < 0.99;
      metal.emissiveIntensity = 1.15 * Math.sin(oven * Math.PI) ** 1.5; metal.color.lerpColors(sand, iron, smooth(0.5, 1, oven)).multiplyScalar(1 - 0.75 * Math.sin(oven * Math.PI) ** 1.5); metal.metalness = smooth(0.5, 1, oven) * 0.85; metal.roughness = lerp(0.95, 0.35, smooth(0.5, 1, oven));
      part.visible = show > 0; part.position.y = lerp(-6, -0.5, show); part.rotation.y = lerp(-0.5, 0.25, inv(0.8, 1, t)); if (part.visible) flow(time);
      return { shot: { at: [0, lerp(0, 0.7, show), 0], az: lerp(-24, 18, t), el: lerp(lerp(52, 60, lift), 24, show), w: lerp(5.9, 3.6, show), h: lerp(5, 4.3, show) } };
    },
  };
}
