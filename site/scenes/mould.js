// Cylinder 4, injection moulding. The car as a drawing, then three shots in the same mould:
// one too short, one with flash, one good. The good one gets its wheels.
import * as THREE from 'three';
import { carBody, carCover, carHelmet, carWheel, marbled, paintJob, WHEELS, COVER, HELMET } from '../car.js';
import { box, cyl } from '../toy.js';
import { lerp, inv, smooth } from '../kit.js';
import { stage, paint, solid } from './stage.js';

const PART = 0.25;                                       // height of the parting line
const SHOTS = [{ from: 0.2, to: 0.48, fill: 0.7, seed: 1, note: 'Short shot' }, { from: 0.48, to: 0.68, fill: 9, seed: 3, note: 'Flash', flash: 1 }, { from: 0.68, to: 0.88, fill: 9, seed: 4, note: 'Good part' }];

// The marbled plastic of draft 4, which now also flows in from the four wheel pins.
function flowing() {
  const m = marbled(), base = m.onBeforeCompile, fill = { value: 9 };
  m.side = THREE.DoubleSide;
  m.userData.uniforms.fill = fill;
  m.onBeforeCompile = (s) => {
    base(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float fill;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float run = length(vec3(abs(vAt.x) - 0.87, vAt.y - 0.25, abs(vAt.z) - 0.5)) + 0.05 * sin(vAt.x * 9.0 + vAt.z * 7.0) + 0.03 * sin(vAt.z * 17.0);
        if (run > fill) discard;`)
      .replace('#include <opaque_fragment>', 'outgoingLight += vec3(1.0, 0.3, 0.02) * smoothstep(0.14, 0.0, fill - run);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'flowing';
  return { m, fill };
}

export default function mould(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#eeb02a', glow: '#ffdc74', floor: -0.8, lamp: [4, 9, 5], reach: 5, shade: 0.22 });
  const { m: plastic, fill } = flowing(), car = new THREE.Group(); scene.add(car);
  const body = solid(carBody(), plastic, car);
  const flash = solid(carBody().scale(1.07, 0.03, 1.13).translate(0, PART - 0.01, 0), plastic, car);
  const cover = solid(carCover(), plastic, car), helmet = solid(carHelmet(), plastic, car);
  const wheels = WHEELS.map((o, i) => { const g = carWheel(o.w).translate(0, 0, o.side * o.w * 0.5); g.attributes.part.array.fill(4.3 + i * 1.7); return solid(g, plastic, car); });

  // The drawing: plain grey with its edges, and the plane where the mould will part.
  const cad = new THREE.Group(), drawing = carBody(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
  solid(drawing, paint('#e9edef', 0.6), cad); cad.add(new THREE.LineSegments(new THREE.EdgesGeometry(drawing, 35), new THREE.LineBasicMaterial({ color: '#10212a' }))); sheet.position.y = PART; cad.add(sheet); scene.add(cad);

  const steel = paint('#c3cad0', 0.38, 0.55, { transparent: true }), hollow = paint('#3a4248', 0.6, 0.3, { transparent: true }), pins = paint('#e8ecef', 0.2, 1);
  const block = (up) => {
    const g = new THREE.Group(); scene.add(g);
    solid(box(4.4, 1, 2.9, 0.06), steel, g, [0, up * 0.5, 0]);
    solid(carBody().scale(1.02, 0.02, 1.03), hollow, g, [0, up * -0.012, 0]).castShadow = false;
    if (up < 0) for (const x of [-1.98, 1.98]) for (const z of [-1.24, 1.24]) solid(cyl(0.09, 0.7), pins, g, [x, 0.3, z]);
    return g;
  };
  const low = block(-1), top = block(1);
  return {
    scene, camera,
    update({ t }) {
      const come = smooth(0.08, 0.2, t), go = smooth(0.88, 0.97, t);
      const i = SHOTS.findLastIndex((s) => t >= s.from), s = SHOTS[Math.max(0, i)], k = i < 0 ? 0 : inv(s.from, s.to, t), last = i === 2;
      const shut = i < 0 ? 0 : smooth(0.08, 0.22, k) * (1 - smooth(0.6, 0.76, k)), clear = i < 0 ? 0 : smooth(0.18, 0.27, k) * (1 - smooth(0.52, 0.6, k));
      top.position.y = PART + lerp(2.05, 0, shut) + (1 - come) * 3.5 + go * 4; low.position.y = PART - (1 - come) * 3 - go * 3.4;
      steel.opacity = lerp(1, 0.2, clear); hollow.opacity = lerp(1, 0, clear); steel.depthWrite = clear < 0.05; top.children[0].castShadow = clear < 0.5;
      // While the mould closes, the part before it is still on its way out.
      const old = i > 0 && k < 0.2 ? SHOTS[i - 1] : null, shot = old ?? s, out = old ? inv(0, 0.13, k) ** 1.5 : 0;
      body.visible = i >= 0 && (!!old || k > 0.24); flash.visible = body.visible && !!shot.flash; paintJob.seed.value = shot.seed;
      fill.value = old ? shot.fill : k < 0.54 ? Math.min(shot.fill, 1.2 * inv(0.24, 0.54, k)) : shot.fill;
      const free = last ? smooth(0.86, 0.92, t) : 0, press = smooth(0.92, 0.98, t);
      car.position.set(-7 * out, 1.2 * Math.sin(Math.min(1, out * 1.5) * Math.PI * 0.5) * (out > 0) + free * 0.45, 0); car.rotation.set(0, free * 0.5, 0);
      wheels.forEach((w, j) => { const o = WHEELS[j]; w.visible = free > 0.5; w.position.set(o.x, o.y, o.z + o.side * (1 - press) * 1.5); w.rotation.z = (1 - press) * 4; });
      cover.visible = helmet.visible = free > 0.5; cover.position.set(COVER.x, COVER.y + (1 - press) * 1.6, 0); helmet.position.set(HELMET.x, HELMET.y + (1 - press) * 2, 0);
      cad.visible = shut < 0.9 && i <= 0 && k < 0.2; cad.position.y = lerp(0.75, 0, come); cad.rotation.y = lerp(-0.5, 0, come); sheet.material.opacity = 0.45 * (1 - smooth(0.13, 0.19, t));
      return { shot: { at: [0, lerp(lerp(0.9, 1.1, come), 0.75, go), 0], az: lerp(-34, 34, t), el: lerp(22, 26, t), w: lerp(5.4, 4.6, go), h: lerp(5.4, 4, go) }, note: i >= 0 && k > 0.66 && !go ? s.note : '' };
    },
  };
}
