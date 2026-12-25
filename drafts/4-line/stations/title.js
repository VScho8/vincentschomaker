// The way into the project hall: the words on the floor, and a gantry the line runs under.
import * as THREE from 'three';
import { Build, C, METAL } from '../toy.js';
import { projectsTitle } from '../shared/content.js';
import { Path } from '../life.js';
import { clamp, lerp, smooth } from '../shared/kit.js';

export function title(ctx, X) {
  const { floor, crowd, traffic, lamps } = ctx, group = new THREE.Group(); group.position.x = X; ctx.scene.add(group);
  const [a, b2] = projectsTitle.toUpperCase().split(' '), h = 5.3;
  floor.word([a], X - 12, -2.9 - h / 2, h, { density: 52 }); floor.word([b2], X - 12, 2.9 + h / 2, h, { density: 52 });

  const b = new Build();
  // Gantry with a row of lamps.
  for (const s of [-1, 1]) { b.box(C.charcoal, 14.5, 0, s * 3.4, 0.9, 0.14, 0.9, { r: 0.04 }); b.box(C.white, 14.5, 0, s * 3.4, 0.36, 6.0, 0.36, { r: 0.06 }); b.box(C.blue, 14.5, 0.14, s * 3.4, 0.42, 1.0, 0.42, { r: 0.06 }); floor.blob(X + 14.5, s * 3.4, 0.9, 0.9); }
  b.box(C.white, 14.5, 5.6, 0, 0.5, 0.6, 7.3, { r: 0.08 }).box(C.charcoal, 14.5, 5.5, 0, 0.3, 0.12, 6.0, { r: 0.03 });
  for (let i = -2; i <= 2; i++) { b.post(C.charcoal, 14.5, 5.1, i * 1.2, 0.34, 0.42, { top: 0.14, seg: 16 }); b.post(C.lamp, 14.5, 5.06, i * 1.2, 0.27, 0.06, { seg: 16, glow: 1 }); }
  lamps.add(X + 14.5, 6.2, 3.3).add(X + 14.5, 6.2, -3.3);
  group.add(b.mesh());

  const lane = new Path([[X - 16, 10.6], [X + 13, 10.6], [X + 13, 13.2], [X - 16, 13.2]], { round: 1.2 }); floor.dashes(X - 18, 11.9, X + 16, 11.9);
  for (let i = 0; i < 3; i++) traffic.add({ path: lane, from: i * lane.length / 3, speed: 2, tint: [C.blue, C.card, C.white][i] });
  const walk = new Path([[X - 12, -9.6], [X + 12, -9.6], [X + 12, -9.3], [X - 12, -9.3]], { round: 0.1 }); floor.line(X - 18, -9.0, X + 16, -9.0).line(X - 18, -10, X + 16, -10);
  crowd.add({ path: walk, speed: 1, coat: C.white, hat: C.red }); crowd.add({ path: walk, speed: 0.9, from: 14, coat: C.blue }); crowd.add({ x: X + 12.6, z: 4.2, ry: 2.2, coat: C.blue, hat: C.red });

  return {
    group, half: 17, wholeWindow: () => true, carAt: (p) => lerp(-7, 5, p),
    pose: () => { const k = smooth(0.6, 1.4, ctx.aspect()); return { x: 0.6, y: 0, z: 0.2, w: lerp(30.5, 33, k), h: lerp(26, 20, k), az: lerp(0.3, 0.44, k), pitch: lerp(0.9, 0.72, k) }; },
    update() {},
  };
}
