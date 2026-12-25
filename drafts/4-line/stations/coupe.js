// A small classic coupe, drawn the way a toy maker would: a rounded lower body, a narrower cabin, round lamps.
import { Build, C, METAL, box, cyl, slab, warp, pipe } from '../toy.js';

export const COUPE = { front: 1.62, rear: -1.52, y: 0.42, z: 0.86, r: 0.42 };

export function coupe(b, color, { hubs = true, rack = false } = {}) {
  // Tapers the plan towards nose and tail and leans the cabin sides in.
  const form = (x, y, z) => { const k = Math.min(1, Math.abs(x) / 2.72); return [x, y, z * (1 - 0.2 * k ** 4) * (1 - 0.13 * Math.max(0, y - 0.98))]; };
  const low = slab([[-2.62, 0.4, 0.12], [-2.7, 0.8, 0.2], [-2.35, 1.06, 0.4], [-1.2, 1.12, 0.4], [0.9, 1.06, 0.4], [2.1, 0.98, 0.5], [2.66, 0.72, 0.3], [2.62, 0.4, 0.12], [0.5, 0.32, 0.3], [-0.6, 0.32, 0.3]], 2.02, { bevel: 0.16, steps: 3 });
  b.add(warp(low, form), color, 0, 0, 0, { rough: 0.24 });
  const roof = [[-2.35, 0.95, 0.2], [-1.35, 1.44, 0.6], [-0.5, 1.64, 0.7], [0.25, 1.6, 0.4], [1.12, 1.02, 0.2], [0.9, 0.9, 0.1], [-2.0, 0.9, 0.1]];
  b.add(warp(slab(roof, 1.62, { bevel: 0.14, steps: 3 }), form), color, 0, 0, 0, { rough: 0.24 });
  // Glass: side windows a hair wider than the cabin, screens a hair longer.
  b.add(warp(slab([[-1.62, 1.12, 0.12], [-1.05, 1.42, 0.2], [-0.45, 1.53, 0.2], [0.2, 1.5, 0.12], [0.84, 1.1, 0.08]], 1.665, { bevel: 0.03 }), form), '#1b2230', 0, 0, 0, { rough: 0.12 });
  b.add(warp(slab([[-0.42, 1.06, 0.02], [-0.42, 1.55, 0.02], [-0.33, 1.55, 0.02], [-0.33, 1.06, 0.02]], 1.69, { bevel: 0.01 }), form), color, 0, 0, 0, { rough: 0.24 });
  b.add(box(0.82, 0.03, 1.12, 0.01), '#1b2230', 0.72, 1.33, 0, { rz: -0.585, rough: 0.12 });
  b.add(box(0.72, 0.03, 1.0, 0.01), '#1b2230', -1.5, 1.385, 0, { rz: 0.46, rough: 0.12 });
  // Lamps, bumpers, sills, door handles.
  for (const s of [-1, 1]) {
    b.add(cyl(0.18, 0.12, { seg: 18, b: 0.03 }), C.steel, 2.36, 0.9, s * 0.66, { rz: -1.0, ...METAL }).add(cyl(0.145, 0.13, { seg: 18, b: 0.04 }), '#fff6d8', 2.37, 0.905, s * 0.66, { rz: -1.0, glow: 0.35, rough: 0.2 });
    b.box(C.red, -2.62, 0.72, s * 0.6, 0.1, 0.13, 0.36, { r: 0.03, glow: 0.25 });
    b.box(C.steel, 0.3, 0.93, s * 1.01, 0.22, 0.05, 0.05, { r: 0.015, ...METAL });
    b.add(cyl(0.09, 0.05, { seg: 12 }), C.steel, 0.95, 1.2, s * 0.98, { rz: Math.PI / 2, ...METAL });
    for (const x of [COUPE.front, COUPE.rear]) {
      b.barZ('#0c0d0f', x, COUPE.y + 0.02, s * 0.82, 0.5, 0.41, { seg: 24, b: 0.02, rough: 0.95 });
      if (hubs) b.barZ(C.steel, x, COUPE.y, s * 1.0, 0.27, 0.08, { seg: 22, b: 0.01, ...METAL }).barZ(C.charcoal, x, COUPE.y, s * 1.04, 0.1, 0.12, { seg: 12 }).box(C.red, x - 0.2, COUPE.y + 0.02, s * 1.02, 0.12, 0.24, 0.12, { r: 0.02 });
    }
  }
  b.box(C.steel, 2.6, 0.42, 0, 0.14, 0.12, 1.5, { r: 0.05, ...METAL }).box(C.steel, -2.66, 0.42, 0, 0.14, 0.12, 1.5, { r: 0.05, ...METAL });
  if (rack) {
    for (const x of [-0.75, 0.05]) b.box(C.charcoal, x, 1.66, 0, 0.07, 0.07, 1.3, { r: 0.02 });
    b.box(C.card, -0.62, 1.73, 0.3, 0.9, 0.34, 0.56, { r: 0.06 }).box('#7c4a22', -0.62, 1.73, 0.3, 0.1, 0.35, 0.57, { r: 0.02 });
    for (const z of [-0.16, -0.34]) b.box(C.red, -0.3, 1.73, z, 2.7, 0.05, 0.13, { r: 0.02 }); b.add(box(0.3, 0.05, 0.13, 0.02), C.red, 1.16, 1.8, -0.16, { rz: 0.5 }).add(box(0.3, 0.05, 0.13, 0.02), C.red, 1.16, 1.8, -0.34, { rz: 0.5 });
  }
  return b;
}

export function coupeWheel(b, x = 0, y = 0, z = 0, side = 1, k = 1) {
  b.add(pipe(COUPE.r * k, 0.24 * k, 0.3 * k, { seg: 24, b: 0.07 * k }), C.rubber, x, y, z, { rx: Math.PI / 2, rough: 0.8 });
  b.barZ(C.steel, x, y, z, 0.245 * k, 0.2 * k, { seg: 20, ...METAL });
  for (let i = 0; i < 5; i++) { const a = i * 1.2566; b.add(box(0.2 * k, 0.07 * k, 0.03 * k, 0.01), C.charcoal, x + Math.cos(a) * 0.12 * k, y + Math.sin(a) * 0.12 * k, z + side * 0.1 * k, { rz: a }); }
  return b;
}
