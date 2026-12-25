// A glass jar of granules in the car's colours: what the line starts with.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Build, C, METAL, pipe, cyl, toy } from '../toy.js';
import { GRANULES } from '../life.js';
import { seeded } from '../shared/kit.js';

// Glass that costs one cheap, see-through draw.
export const glass = (opacity = 0.2, color = '#eaf6ff') => new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0, transparent: true, opacity, depthWrite: false, envMapIntensity: 1.6 });

// One granule that can be welded together with the other shapes.
export function pellet(size) {
  const g = new THREE.IcosahedronGeometry(size, 1); g.deleteAttribute('uv'); g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  return g;
}

export function heap(n, r, h, size = 0.13, seed = 3) {
  const rand = seeded(seed), b = new Build(), g = pellet(size);
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.283, k = Math.sqrt(rand()) * (r - size), y = size + (i / n) * (h - size) + (rand() - 0.5) * size;
    b.add(g, GRANULES[Math.floor(rand() * GRANULES.length)], Math.cos(a) * k, y, Math.sin(a) * k, { rough: 0.35 });
  }
  return b.geometry();
}

export function jar() {
  const group = new THREE.Group(), b = new Build();
  b.post(C.white, 0, 1.56, 0, 0.86, 0.2, { seg: 28, b: 0.05 }).post(C.blue, 0, 1.74, 0, 0.3, 0.14, { seg: 18 });
  b.post(C.steel, 0, 0, 0, 0.86, 0.08, { seg: 28, ...METAL });
  group.add(b.mesh());
  const fill = new THREE.Mesh(heap(170, 0.78, 1.2, 0.135), toy()); fill.position.y = 0.06; fill.castShadow = true; group.add(fill);
  const shell = new THREE.Mesh(cyl(0.84, 1.52, { seg: 28, b: 0.06 }).translate(0, 0.82, 0), glass(0.22)); shell.renderOrder = 6; group.add(shell);
  return { group, level: (v) => { fill.scale.y = Math.max(0.02, v); fill.visible = v > 0.03; } };
}
