// Cylinder 5, binder jetting. As soon as the scene opens, the printer finishes the project's title by
// itself: a roller spreads the last layer of steel powder, the head comes back and prints the letters
// into it, and they are lifted out of the bed. From then on scrolling takes over: the letters are
// sintered, then the separator comes out of the same powder and is cut open.
import * as THREE from 'three';
import { bar, contour, rounded, TAU } from '../geometry.js';
import { box, cyl } from '../toy.js';
import { byId } from '../content.js';
import { lerp, inv, clamp, smooth, seeded } from '../kit.js';
import { stage, paint, solid, join, drawn, track, between, pause } from './stage.js';
import { cyclone } from './cyclone.js';

const BED = [4.5, 3.5], DEEP = 0.46, RIM = 0.42, FLOOR = -4.3, PARK = BED[0] / 2 + RIM + 0.62;
const ROLL = [0.1, 1.05], JET = [1.15, 2.35], LIFT = [2.7, 3.7], END = 3.8; // seconds: the roller goes one way, the head comes back, the title rises
const SAND = '#a3a8ab';

// The title's four words, each stretched to the full width of the powder bed with the font's own
// width axis. Returns the letters as solid shapes and as a picture of the binder on the powder.
async function title() {
  const U = 260, w = Math.round(BED[0] * U), h = Math.round(BED[1] * U), edge = 0.17 * U, words = byId['cyclone-separator'].title.toUpperCase().split(' ');
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = w; c.height = h;
  const widths = ['ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'normal', 'semi-expanded', 'expanded', 'extra-expanded', 'ultra-expanded'], line = (h - edge * 2) / words.length;
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  words.forEach((word, i) => {
    let best; for (const name of widths) { const font = `800 ${name} 200px Anybody, "Arial Black", Arial`; g.font = font; const m = g.measureText(word), tall = m.actualBoundingBoxAscent, off = Math.abs(Math.log(((w - edge * 2) / m.width) / ((line * 0.8) / tall))); if (!best || off < best.off - 1e-3) best = { font, m, tall, off }; }
    g.font = best.font; g.save(); g.translate(edge, edge + (i + 1) * line - line * 0.1); g.scale((w - edge * 2) / best.m.width, (line * 0.8) / best.tall); g.fillText(word, 0, 0); g.restore();
  });
  const rgba = g.getImageData(0, 0, w, h).data; let ink = new Float32Array(w * h); for (let i = 0; i < w * h; i++) ink[i] = rgba[i * 4 + 3] / 255;
  // Softened a little, so that the outlines run smoothly between the points of the grid.
  const soften = (src, step, across, n, m, r) => { const to = new Float32Array(src.length); for (let q = 0; q < m; q++) { let sum = 0; for (let i = -r; i < n; i++) { if (i + r < n) sum += src[q * across + (i + r) * step]; if (i - r - 1 >= 0) sum -= src[q * across + (i - r - 1) * step]; if (i >= 0 && i < n) to[q * across + i * step] = sum / (2 * r + 1); } } return to; };
  for (const r of [3, 3]) { ink = soften(ink, 1, w, w, h, r); ink = soften(ink, w, 1, h, w, r); }
  await pause();
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : ink[y * w + x]);
  const field = (x, y) => { const u = (x + BED[0] / 2) * U - 0.5, v = (BED[1] / 2 - y) * U - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return 0.5 - lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b); };
  const shapes = contour(field, [-BED[0] / 2, BED[0] / 2], [-BED[1] / 2, BED[1] / 2], 0.018, false).map(({ outer, holes }) => bar(outer, -DEEP + 0.03, 0, { holes, bevel: 0.012 }));
  return { letters: join(shapes).rotateX(-Math.PI / 2), picture: new THREE.CanvasTexture(c) };
}

// Sintering; the separator rises, is cut open, and gas and droplets come in; the vanes; the ring and the supports; all of it.
export const steps = [[[0.16, 3.4], [0.34, 3.6], [0.45, 2.4], [0.57, 3]], [[0.68, 2.4]], [[0.79, 2.4], [0.89, 2.4]], [[1, 2.6]]];

export default async function jet(ctx) {
  const { scene, camera } = stage(ctx, { wall: '#1a1d20', glow: '#4d545a', mirror: '#8f989f', floor: FLOOR, lamp: [-4, 9, 5], reach: 4.6, shade: 0.5, power: 2.6, map: 1536 });
  await pause();
  const rand = seeded(5), { letters, picture } = await title(), rig = new THREE.Group(); scene.add(rig);
  const dark = paint('#2d3338', 0.42, 0.55), mid = paint('#59636a', 0.36, 0.7), steel = paint('#dfe4e7', 0.16, 1), orange = paint('#c23a00', 0.45, 0, { envMapIntensity: 0.5 });

  await pause();
  // ---- The printer: a cabinet with the powder bed in its top, two rails, and a carriage with a
  // roller at each end and the print head between them.
  const rect = (x, z, r) => rounded([[-x, -z, r], [x, -z, r], [x, z, r], [-x, z, r]], 0, true, 6), [bx, bz] = [BED[0] / 2, BED[1] / 2];
  solid(bar(rect(bx + RIM + 0.75, bz + RIM + 0.2, 0.2), -0.95, 0.03, { bevel: 0.03, holes: [rect(bx, bz, 0.07).reverse()] }).rotateX(-Math.PI / 2), dark, rig);
  solid(box((bx + RIM + 0.6) * 2, 3, (bz + RIM + 0.05) * 2, 0.1).translate(0, -2.45, 0), mid, rig);
  for (const s of [-1, 1]) { solid(cyl(0.045, (bx + RIM + 0.6) * 2).rotateZ(Math.PI / 2).translate(0, 0.2, s * (bz + 0.3)), steel, rig); solid(join([-1, 1].map((e) => box(0.16, 0.26, 0.2, 0.03).translate(e * (bx + RIM + 0.6), 0.13, s * (bz + 0.3)))), dark, rig); }
  const grain = drawn(512, 512, (g) => { g.fillStyle = SAND; g.fillRect(0, 0, 512, 512); const dots = g.getImageData(0, 0, 512, 512), d = dots.data; for (let i = 0; i < d.length; i += 4) if (rand() < 0.2) { const v = 128 + rand() * 96; d[i] = v; d[i + 1] = v * 1.01; d[i + 2] = v * 1.02; } g.putImageData(dots, 0, 0); }, [2.6, 2]);
  const edge = { value: new THREE.Vector4(-9, -9, 1, 0) }, inked = { value: picture }, powderPaint = paint('#b4b9bc', 0.95, 0, { map: grain });
  // The binder's picture on the powder. x: where the head is, y: where the roller is, z: direction, w: how much there is.
  powderPaint.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { edge, inked });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBed;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBed = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBed; uniform vec4 edge; uniform sampler2D inked;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float ink = texture2D(inked, vec2(vBed.x / ${BED[0].toFixed(2)} + 0.5, 0.5 - vBed.y / ${BED[1].toFixed(2)})).a, side = vBed.x * edge.z, fresh = step(side, edge.x), old = step(edge.y, side) * edge.w;
        float wet = fresh * smoothstep(1.6, 0.0, edge.x - side);
        diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.24, 0.25, 0.27), vec3(0.13, 0.13, 0.15), wet), ink * max(fresh, old * 0.92));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.35, ink * wet);');
  };
  const powder = solid(new THREE.PlaneGeometry(...BED).rotateX(-Math.PI / 2), powderPaint, rig); powder.castShadow = false;

  const carriage = new THREE.Group(), long = BED[1] + 0.5; rig.add(carriage);
  // In the middle the print head, a bar of nozzles, and a roller at either side.
  solid(join([box(0.5, 0.26, long + 0.3, 0.07).translate(0, 0.58, 0), box(1.62, 0.12, 0.34, 0.03).translate(0, 0.36, bz + 0.3), box(1.62, 0.12, 0.34, 0.03).translate(0, 0.36, -bz - 0.3), box(0.4, 0.2, 0.2, 0.03).translate(0, 0.46, bz + 0.3), box(0.4, 0.2, 0.2, 0.03).translate(0, 0.46, -bz - 0.3)]), dark, carriage);
  solid(box(0.26, 0.14, BED[1] - 0.06, 0.02).translate(0, 0.4, 0), mid, carriage); solid(box(0.38, 0.035, long - 0.6, 0.015).translate(0, 0.72, 0), orange, carriage);
  const eye = new THREE.MeshBasicMaterial({ color: '#ff7a1a' }); solid(box(0.1, 0.03, BED[1] - 0.1, 0.01).translate(0, 0.33, 0), eye, carriage).castShadow = false;
  // Fine flutes in the rollers, so that one can see them turn.
  const flutes = drawn(256, 4, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 4); for (let i = 0; i < 16; i++) { g.fillStyle = '#4d565c'; g.fillRect(i * 16, 0, 5, 4); } });
  const fluted = paint('#e8ecee', 0.24, 0.9, { map: flutes }), ROLLER = 0.155, rollers = [-1, 1].map((s) => { const r = solid(new THREE.CylinderGeometry(ROLLER, ROLLER, BED[1] - 0.02, 40, 1, true).rotateX(Math.PI / 2), fluted, carriage, [s * 0.62, ROLLER, 0]); solid(join([cyl(0.05, long + 0.24, { seg: 14 }), cyl(ROLLER - 0.004, BED[1] - 0.026, { seg: 40 })]).rotateX(Math.PI / 2), steel, r); return r; });
  // The powder that the roller pushes along: a long, uneven mound.
  const mound = new THREE.PlaneGeometry(1, 1, 12, 90), spot = mound.attributes.position, lump = Array.from({ length: 24 }, () => [rand() * 6.3, 2 + rand() * 22, rand()]);
  for (let i = 0; i < spot.count; i++) { const a = (spot.getX(i) + 0.5) * Math.PI, z = -spot.getY(i) * (BED[1] - 0.05), r = 0.115 + lump.reduce((q, [p, f, k]) => q + 0.0035 * k * Math.sin(z * f + p + a * k * 2), 0); spot.setXYZ(i, -Math.cos(a) * r * 1.9, Math.sin(a) * r, z); }
  mound.computeVertexNormals(); const heap = solid(mound, paint('#b4b9bc', 0.95, 0, { map: grain, side: THREE.DoubleSide }), carriage);
  // Binder on its way from the nozzles to the powder.
  const jets = new THREE.Mesh(new THREE.PlaneGeometry(BED[1] - 0.2, 0.32).rotateY(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, inked, at: { value: 0 } },
    vertexShader: 'varying vec2 v; varying float z; void main() { v = uv; z = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 v; varying float z; uniform float time, at; uniform sampler2D inked;
      void main() { float on = texture2D(inked, vec2(at / ${BED[0].toFixed(2)} + 0.5, 0.5 - z / ${BED[1].toFixed(2)})).a, line = smoothstep(0.5, 0.2, abs(fract(z * 26.0) - 0.5)), drop = smoothstep(0.35, 0.5, fract(v.y * 3.0 + time * 9.0 + fract(sin(floor(z * 26.0) * 91.7) * 437.5))); gl_FragColor = vec4(1.0, 0.62, 0.3, on * line * drop * 0.9); }` }));
  jets.position.y = 0.16; carriage.add(jets);

  // ---- The letters: brown green part first, then glowing, then steel.
  const iron = paint('#8d9194', 0.9, 0, { emissive: '#ff4200', emissiveIntensity: 0 }), sign = new THREE.Group(), type = solid(letters, iron, sign); type.castShadow = true; scene.add(sign);
  const green = new THREE.Color('#3f4346'), bright = new THREE.Color('#a9b2b8'), hot = new THREE.Color('#2a0f08');

  const warmth = new THREE.Mesh(new THREE.PlaneGeometry(BED[0] * 1.5, BED[1] * 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: drawn(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#ff5a10'); r.addColorStop(0.55, '#5a1602'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); warmth.position.y = 0.06; rig.add(warmth); // the heat on everything around

  // Loose powder: a cloud that is drawn off sideways, and powder pouring off what comes out of the bed.
  const spots = (n, f) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n }, f).flat(), 3)); return g; };
  const dusty = (g, vertex) => { const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 }, time: { value: 0 }, base: { value: 0 } }, vertexShader: `uniform float k, time, base; varying float a; void main() { vec3 p = position; ${vertex} vec4 e = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * e; gl_PointSize = clamp(46.0 / -e.z, 1.5, 5.0); }`, fragmentShader: 'varying float a; void main() { if (a < 0.02 || length(gl_PointCoord - 0.5) > 0.5) discard; gl_FragColor = vec4(0.74, 0.76, 0.78, a); }' })); m.frustumCulled = false; scene.add(m); return m; };
  const cloud = dusty(spots(1500, () => [(rand() - 0.5) * BED[0], rand(), (rand() - 0.5) * BED[1]]), 'float l = clamp(k * 1.9 - p.y * 0.9, 0.0, 1.0); a = l * (1.0 - l) * 3.4; p = vec3(p.x + l * l * (3.4 + p.y * 2.0), 0.02 + l * (0.3 + 1.6 * p.y) + 0.12 * sin(p.z * 9.0 + l * 5.0), p.z);');
  const pour = dusty(spots(1300, () => { const q = rand() * TAU, r = lerp(0.35, 1.75, Math.sqrt(rand())); return [r * Math.sin(q), rand(), r * Math.cos(q)]; }), 'float l = fract(p.y + time * 0.9); a = k * (1.0 - l) * step(base, base + 3.0 * (1.0 - l * l) * p.y) * 0.9; p.y = base + 2.6 * fract(p.y * 7.31) * k * (1.0 - l * l);');

  await pause();
  const part = await cyclone(); scene.add(part.group);
  const show = track([
    [0, { at: [0, 0, 0.1], az: -26, el: 40, w: 5.6, h: 4.8 }],
    [ROLL[1], { at: [-0.1, 0, 0.1], az: -34, el: 31, w: 5.3, h: 4.4 }],
    [JET[1], { at: [0.1, 0, 0.1], az: -20, el: 33, w: 5.3, h: 4.4 }],
    [END, { at: [0, 0.75, 0], az: -10, el: 22, w: 5.3, h: 4.2 }],
  ]), path = track([
    [0, { at: [0, 0.75, 0], az: -10, el: 22, w: 5.3, h: 4.2 }],
    [0.09, { at: [0, 0.95, 0], az: 6, el: 14, w: 5, h: 4 }],
    [0.16, { at: [0, 0.95, 0], az: 18, el: 13, w: 5, h: 4 }],
    [0.24, { at: [0, 0.3, 0], az: 10, el: 30, w: 5.6, h: 4.8 }],
    [0.34, { at: [0, 1.2, 0], az: -14, el: 20, w: 4.6, h: 4.5 }],
    [0.45, { at: [0, 1.4, 0], az: 0, el: 17, w: 4.2, h: 4.5 }],
    [0.57, { at: [0, 1.3, 0], az: 6, el: 20, w: 3.7, h: 3.9 }],
    [0.68, { at: [0, 0.95, 0], az: -10, el: 27, w: 2.4, h: 2.4 }],
    [0.79, { at: [0.35, 2.05, 0], az: 14, el: 17, w: 1.9, h: 1.9 }],
    [0.89, { at: [0.3, 1.15, 0], az: 46, el: 13, w: 3, h: 3.2 }],
    [1, { at: [0, 1.4, 0], az: 58, el: 16, w: 4.3, h: 4.6 }],
  ]);

  let clock = 0, fresh = true;
  return {
    scene, camera, turns: [0.4, 1], hint: 'Drag to turn it',
    update({ t, time, dt, open = 1, spin = 0 }) {
      // The printer runs on its own clock, faster for whoever scrolls on. Whoever arrives further down
      // finds the title finished, and it is printed again for whoever opens the project again.
      if (fresh && t > 0.02) clock = END; if (open > 0) fresh = false;
      if (open === 0 && t === 0) { clock = 0; fresh = true; } else if (open > 0.6) clock = Math.min(END, clock + dt * (1 + 5 * smooth(0, 0.02, t)));
      const c = clock, back = c > ROLL[1], way = back ? 1 : -1, x = back ? lerp(-PARK, PARK, smooth(...JET, c)) : lerp(PARK, -PARK, smooth(...ROLL, c)), done = c >= JET[1], up = smooth(ROLL[1] - 0.05, JET[0], c);
      // Before the roller lies the print of the layer below, behind it fresh powder, and behind the head the new print.
      carriage.position.x = x; edge.value.set(back ? (done ? 9 : x) : -9, back ? 9 : 0.62 - x, way, back ? 0 : 1);
      rollers.forEach((r) => { r.position.y = ROLLER + 0.08 * up; r.rotation.z = (back ? 0.3 : 1.6) * x / ROLLER; });
      heap.visible = !back && x < bx - 0.3 && x > 0.9 - bx; heap.position.set(-0.94, 0.02, 0); heap.scale.setScalar(lerp(0.75, 1.15, inv(-bx, bx, x)));
      jets.visible = back && Math.abs(x) < bx; jets.material.uniforms.time.value = time; jets.material.uniforms.at.value = x; eye.color.set(back && !done ? '#ff7a1a' : '#5b2a08');

      const dug = smooth(JET[1] - 0.05, LIFT[0] + 0.1, c), gone = inv(JET[1] - 0.1, LIFT[0] + 0.55, c);
      cloud.visible = gone > 0 && gone < 1; cloud.material.uniforms.k.value = gone; powder.position.y = -dug * DEEP - 0.002 * (1 - dug); if (dug > 0) edge.value.set(-9, 9, 1, 0);
      type.visible = dug > 0;

      // Out of the powder, through the furnace, and away.
      const lift = smooth(...LIFT, c), heat = inv(0.004, 0.15, t), glow = Math.sin(Math.PI * clamp(heat * 1.15)) ** 1.4 * (heat < 0.87 ? 1 : 0), cooled = smooth(0.45, 0.95, heat), leave = smooth(0.165, 0.24, t), shrink = 1 - 0.15 * smooth(0.1, 0.6, heat);
      sign.visible = leave < 1; sign.position.set(0, lift * 1.15 + leave * 6, -lift * 0.2); sign.rotation.x = lift * 1.02; type.scale.setScalar(shrink); type.position.y = 0.2 * lift;
      iron.emissiveIntensity = 0.82 * glow; warmth.material.opacity = 0.55 * glow * (1 - leave); type.castShadow = leave < 0.02; iron.color.copy(green).lerp(bright, cooled).lerp(hot, glow * 0.9); iron.metalness = cooled * 0.95; iron.roughness = lerp(0.92, 0.27, cooled);

      // The separator comes out of the same bed, then the printer goes.
      const rise = smooth(0.225, 0.325, t), sink = smooth(0.34, 0.42, t); rig.position.y = -4.6 * sink; rig.visible = sink < 1;
      part.group.visible = rise > 0; part.group.position.y = lerp(-3.4, 0.05, rise); part.group.rotation.y = lerp(-1.1, 0, rise) + spin;
      pour.visible = (lift > 0 && lift < 1) || (rise > 0 && rise < 1); pour.material.uniforms.k.value = lift < 1 ? Math.sin(Math.PI * lift) * 0.5 : Math.sin(Math.PI * rise); pour.material.uniforms.time.value = time; pour.material.uniforms.base.value = -DEEP;
      if (rise > 0) part.update({ open: smooth(0.37, 0.445, t), blow: smooth(0.452, 0.53, t), water: smooth(0.475, 0.565, t), time });
      const note = c < ROLL[1] ? 'Rolling out the last layer of powder' : !done ? 'Printing the last layer' : c < END - 0.4 && t < 0.02 ? 'Out of the powder' : heat < 0.05 ? 'Green part' : t < 0.17 ? (heat < 0.6 ? 'Sintering: the part shrinks' : 'Solid steel') : t < 0.35 ? 'The separator, printed in one piece' : t < 0.452 ? 'Cut open' : t < 0.58 ? 'Gas and droplets come in from below' : t < 0.69 ? 'The spin throws the droplets against the wall' : t < 0.8 ? 'The water climbs over the rim' : t < 0.9 ? 'Then it falls back down around the outside' : 'The clean gas goes straight on';
      return { shot: c < END ? between(show(c), path(t), smooth(0, 0.03, t)) : path(t), note, still: c >= END && (rise === 0 || (rise === 1 && t < 0.45)) ? 'metal' : '' };
    },
  };
}
