import * as THREE from 'three';
export function tunnel(ctx, X) {
  const group = new THREE.Group(); group.position.x = X; ctx.scene.add(group);
  return { group, half: 16, carAt: () => 0, pose: () => ({ x: 0, y: 0, z: -2, w: 30, h: 22, az: 0.5, pitch: 0.68 }), update() {} };
}
