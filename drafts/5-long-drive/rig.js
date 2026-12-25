// The camera: low and close on the plains, high over the hairpins, swinging past the car at the pass.
import { Vector3 } from 'three';
import { clamp, lerp, smooth, damp } from './shared/kit.js';
import { at, heading, slope, heightAt, PLACES } from './route.js';
import { widthOf, ROWS } from './name.js';

const RAD = Math.PI / 180;
export const tall = (aspect) => smooth(1.45, 0.5, aspect); // 0 for a laptop, 1 for a phone
export const lens = (aspect) => lerp(36, 53, tall(aspect));

// Where to wait at the start so that the front row of the name fills the width of the window.
export function startAt(aspect) {
  const half = Math.tan((lens(aspect) * RAD) / 2) * aspect;
  return clamp(PLACES.letters + 7 - widthOf(ROWS.last) / (2 * lerp(0.9, 0.93, tall(aspect)) * half), 20, 560);
}

// back/up/side: where the camera sits behind the car. ahead/aim: the point on the road it watches. pitch: degrees above level.
// orbit swings the camera round the car; free (0..1) hands the view over to a fixed compass bearing az.
const KEYS = [
  { s: 0, back: 12.5, up: 1.95, side: -0.6, ahead: 60, pitch: 3.5, follow: 0.1, orbit: 0, free: 0, az: 0, zoom: 1 },
  { s: 760, back: 7, up: 1.75, side: -0.5, ahead: 40, pitch: 5.5, follow: 0.5 },
  { s: 850, back: 6.6, up: 1.5, ahead: 26, pitch: 9, follow: 0.6, zoom: 1.18 },
  { s: 930, back: 8, up: 2.0, ahead: 34, pitch: 6, zoom: 1.1 },
  { s: 1120, back: 9, up: 2.6, ahead: 46, pitch: 4, zoom: 1 },
  { s: 1250, back: 13, up: 1.3, side: -1.2, ahead: 60, pitch: 8.6, follow: 0.25 },
  { s: 1500, pitch: 8.6 },
  { s: 1700, back: 8.4, up: 2.5, ahead: 44, pitch: 3.4, side: -0.4, follow: 0.6 },
  { s: 2820, back: 8.6, up: 2.6, ahead: 46, pitch: 3.4 },
  { s: 2905, back: 15, up: 6.6, side: -3.2, ahead: 60, pitch: 0.5 },
  { s: 3040, back: 13, up: 5.2, side: -2.4, ahead: 60, pitch: 1.6 },
  { s: 3180, back: 8, up: 2.2, side: -0.4, ahead: 34, pitch: 3.2 },
  { s: 3560, back: 7.2, up: 1.9, ahead: 26, pitch: 2.4 },
  { s: 3690, back: 8, up: 2.1, ahead: 32, pitch: 3 },
  { s: 3760, back: 14, up: 6, ahead: 40, pitch: -1 },
  { s: 3860, back: 27, up: 17, side: -4, ahead: 48, pitch: -13, follow: 0.2 },
  { s: 4090, back: 34, up: 24, side: 4, ahead: 40, pitch: -15 },
  { s: 4270, back: 26, up: 15, side: 0, ahead: 46, pitch: -9 },
  { s: 4390, back: 11, up: 3.4, ahead: 40, pitch: 2, side: 0, follow: 0.2, az: 79 },
  { s: 4462, back: 10.5, up: 2.7, orbit: -38, free: 1, az: 73, pitch: 3.6 },
];
const NAMES = Object.keys(KEYS[0]).filter((k) => k !== 's');
{ let last = {}; KEYS.forEach((k, i) => { KEYS[i] = last = { ...last, ...k }; }); }

const p = new Vector3(), q = new Vector3();
export class Rig {
  constructor(camera) { this.camera = camera; this.k = {}; this.sway = 0; this.lag = 0; this.yaw = null; }

  read(s) {
    let i = 0;
    while (i < KEYS.length - 2 && s > KEYS[i + 1].s) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = smooth(a.s, b.s, s);
    for (const n of NAMES) this.k[n] = lerp(a[n], b[n], t);
    return this.k;
  }

  // car: position on the road; look: -1..1 from the pointer; speed in m/s for a little pull-away lag
  update(dt, { s, side, speed, pointer, time, calm }) {
    const { camera } = this, k = this.read(s), t = tall(camera.aspect);
    this.lag = calm ? 0 : damp(this.lag, clamp(speed * 0.012, -1.2, 1.6), 2.2, dt);
    const back = k.back * lerp(1, 1.5, t) + this.lag, up = k.up * lerp(1, 1.3, t);
    const h0 = heading(s), cs = Math.cos(k.orbit * RAD), sn = Math.sin(k.orbit * RAD);
    // follow the road we have driven, so bends show the car from the side; when orbiting, circle the car instead
    at(s - back * cs, side * 0.55 + k.side, 0, p);
    if (Math.abs(k.orbit) > 0.5) { at(s, side, 0, q); const a = h0 + Math.PI + k.orbit * RAD, w = clamp(Math.abs(k.orbit) / 14); p.lerp(q.add(new Vector3(Math.sin(a) * back, 0, -Math.cos(a) * back)), w); }
    const ground = lerp(heightAt(s), heightAt(s - back), 0.6);
    p.y = Math.max(p.y, ground) + up;
    if (!calm) p.y += Math.sin(time * 0.6) * 0.03 + Math.sin(time * 11 + s) * 0.004 * clamp(Math.abs(speed) / 30);
    at(s + k.ahead, side * 0.3, 0, q);
    let yaw = Math.atan2(q.x - p.x, -(q.z - p.z));
    if (k.free > 0) { let d = k.az * RAD - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * k.free; }
    const pitch = (k.pitch + lerp(0, -0.4, t)) * RAD + Math.atan(slope(s + 14)) * k.follow;
    this.px = damp(this.px || 0, pointer.x, 3, dt); this.py = damp(this.py || 0, pointer.y, 3, dt);
    yaw += this.px * 0.035; const lift = pitch - this.py * 0.018;
    camera.position.copy(p);
    camera.rotation.set(lift, -yaw, calm ? 0 : clamp(-this.sway, -0.03, 0.03), 'YXZ');
    camera.fov = lens(camera.aspect) * k.zoom;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
}
