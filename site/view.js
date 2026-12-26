// Cameras. A pose is a target, a direction in degrees, the height of the picture in scene
// units, a lens, and a shift of the finished picture across the window.
const RAD = Math.PI / 180;

export function look(camera, W, H, { x, y, z, az, el, frame, fov, sx = 0, sy = 0 }) {
  const d = frame / 2 / Math.tan((fov / 2) * RAD), a = az * RAD, e = el * RAD;
  Object.assign(camera, { fov, aspect: W / H, near: Math.max(0.3, d - 14), far: d + 40 });
  camera.position.set(x + d * Math.sin(a) * Math.cos(e), y + d * Math.sin(e), z + d * Math.cos(a) * Math.cos(e));
  camera.lookAt(x, y, z);
  camera.setViewOffset(W, H, -sx * W, -sy * H, W, H);
  camera.updateMatrixWorld();
}

// The same for a project scene: shows at least w by h units in the part of the window that
// the text leaves free, which is the left side on wide windows and the top half on phones.
export function shoot(camera, W, H, wide, { at = [0, 0, 0], az = 0, el = 20, w = 4, h = 4, fov = 24 }) {
  const frame = Math.max((w * H) / (wide ? W * 0.56 : W), h / (wide ? 1 : 0.56));
  look(camera, W, H, { x: at[0], y: at[1], z: at[2], az, el, frame, fov, sx: wide ? -0.21 : 0, sy: wide ? 0 : -0.2 });
}
