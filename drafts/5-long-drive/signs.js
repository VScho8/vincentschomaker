// Road signs that are real page elements. Each one is laid out in window pixels for the moment it is read,
// then planted in the landscape at the spot where the camera sees it exactly like that. From there on it
// follows the camera through a CSS matrix, so text stays sharp, selectable and clickable.
import { Matrix4, Vector3, PerspectiveCamera, Group, TextureLoader, Quaternion, LinearMipmapLinearFilter } from 'three';
import { smooth, lerp, damp } from './shared/kit.js';
import { Rig } from './rig.js';
import { Heap, solid, C, V, UP } from './props.js';
import { at, heading, nearRoad } from './route.js';
import { ground } from './land.js';
import { board } from './road.js';

const fwd = new Vector3(), ray = new Vector3(), side = new Vector3(), M = new Matrix4(), P = new Matrix4();

export class Signs {
  constructor(world) {
    this.world = world;
    this.list = [];
    this.eye = new PerspectiveCamera(36, 1, 0.3, 9000);
    this.rig = new Rig(this.eye);
    this.material = solid();
    this.steel = new Group();
    world.scene.add(this.steel);
  }

  // sign: { el, stop, s: where the car is when it is read, kind: 'post' | 'gantry' | 'panel', place() -> { x, w, y or mid (its middle), away, turn } }
  add(sign) {
    if (sign.kind === 'panel') {
      const img = sign.el.querySelector('img');
      new TextureLoader().load(img.src, (t) => { t.minFilter = LinearMipmapLinearFilter; sign.map = t; });
    }
    this.list.push({ shown: '', seen: -1, clear: 1, ...sign });
    return this.list.at(-1);
  }

  layout(w, h) {
    this.w = w; this.h = h;
    this.view = new Matrix4().set(w / 2, 0, 0, w / 2, 0, -h / 2, 0, h / 2, 0, 0, 0, 0, 0, 0, 0, 1);
    for (const m of this.steel.children) m.geometry.dispose();
    this.steel.clear();
    const heap = new Heap(), { eye } = this;
    eye.aspect = w / h;
    for (const sign of this.list) {
      sign.el.style.transform = 'none';
      const spot = sign.place();
      sign.el.style.width = `${spot.w}px`;
      const tall = sign.el.offsetHeight, y = spot.mid !== undefined ? Math.max(spot.y ?? 24, spot.mid - tall / 2) : spot.y;
      const face = sign.el.querySelector('.face');
      Object.assign(sign, { px: spot.w, py: tall, top: y, tab: face ? face.offsetTop / tall : 0 });
      this.rig.px = this.rig.py = 0;
      this.rig.update(1, { s: sign.s, side: 1.75, speed: 0, pointer: { x: 0, y: 0 }, time: 0, calm: true });
      eye.getWorldDirection(fwd);
      const per = (2 * spot.away * Math.tan((eye.fov * Math.PI) / 360)) / h; // metres to a pixel at that distance
      ray.set(((spot.x + spot.w / 2) / w) * 2 - 1, 1 - ((y + tall / 2) / h) * 2, 0.5).unproject(eye).sub(eye.position);
      const c = (sign.at = ray.multiplyScalar(spot.away / ray.dot(fwd)).add(eye.position).clone());
      const road = nearRoad(c.x, c.z).s;
      const yaw = sign.kind !== 'post' ? -heading(road) : Math.atan2(eye.position.x - c.x, eye.position.z - c.z) + (spot.turn ?? 0);
      const q = (sign.q = new Quaternion().setFromAxisAngle(UP, yaw)), wm = (sign.wm = spot.w * per), hm = (sign.hm = tall * per);
      sign.css = new Matrix4().compose(c, q, V(1, 1, 1)).multiply(new Matrix4().set(per, 0, 0, -wm / 2, 0, -per, 0, hm / 2, 0, 0, 1, 0, 0, 0, 0, 1));
      this.stand(heap, sign, road);
    }
    heap.build(this.steel, this.material);
  }

  // What holds the sign up.
  stand(heap, { kind, at: c, q, px, wm, hm, wood, wide, tab, spread = 0.34 }, road) {
    const W = (x, y, z) => V(x, y, z).applyQuaternion(q).add(c), foot = (x, z) => { const p = W(x, 0, z); p.y = ground(p.x, p.z) - 0.4; return p; };
    const edge = (wm / px) * 12; // the rounded corners stay clear of what is behind them
    if (kind === 'gantry') {
      heap.box(W(0, -tab * hm * 0.5, -0.07), q, V(wm - edge, hm * (1 - tab) - edge, 0.1), C.dark);
      side.set(1, 0, 0).applyQuaternion(q);
      const mid = at(road), off = side.dot(c.clone().sub(mid)), ends = wide ? [Math.min(-8.4 - off, -wm / 2 - 0.6), Math.max(12.6 - off, 0)] : [-8.4 - off, 8.4 - off], y0 = Math.min(hm * 0.24, 0.9), under = mid.y - c.y;
      for (const x of ends) for (const z of [-0.45, -1.25]) heap.bar(W(x, under - 1, z), W(x, y0 + 0.5, z), 0.17, C.galv, 0.05);
      for (const z of [-0.45, -1.25]) for (const y of [-y0, y0]) heap.bar(W(ends[0], y, z), W(ends[1], y, z), 0.085, C.galv, 0.05);
      const n = Math.round((ends[1] - ends[0]) / 1.7);
      for (let i = 0; i < n; i++) { const a = lerp(ends[0], ends[1], i / n), b = lerp(ends[0], ends[1], (i + 1) / n), up = i % 2 ? 1 : -1; heap.bar(W(a, -y0 * up, -0.45), W(b, y0 * up, -0.45), 0.045, C.galv, 0.05); heap.bar(W(a, y0 * up, -1.25), W(b, -y0 * up, -1.25), 0.045, C.galv, 0.05); }
    } else if (kind === 'post') {
      heap.box(W(0, 0, -0.05), q, V(wm - edge, hm - edge, 0.07), wood ? C.wood : C.steel);
      for (const x of [-spread, spread]) heap.bar(W(x * wm, hm * 0.42, -0.2), foot(x * wm, -0.2), wood ? 0.11 : 0.075, wood ? C.wood : C.galv, 0, undefined);
    } else { // the lit photo on the same gantry
      heap.box(W(0, 0, -0.12), q, V(wm - edge, hm - edge, 0.18), C.dark);
      for (const k of [-1, 1]) { heap.box(W(0, k * (hm / 2 + 0.08), -0.06), q, V(wm + 0.32, 0.16, 0.3), C.steel, 0.25); heap.box(W(k * (wm / 2 + 0.08), 0, -0.06), q, V(0.16, hm, 0.3), C.steel, 0.25); }
      for (const x of [-0.36, 0.36]) heap.bar(W(x * wm, hm / 2, -0.3), W(x * wm, hm / 2 + 0.8, -0.3), 0.08, C.galv, 0.05);
    }
  }

  // Can the camera see it, or is there a hill in between?
  open(sign, eye) {
    for (let i = 1; i < 8; i++) { const t = i / 8; if (ground(lerp(eye.x, sign.at.x, t), lerp(eye.z, sign.at.z, t)) > lerp(eye.y, sign.at.y + sign.hm * 0.25, t)) return 0; }
    return 1;
  }

  // Follows the camera, every frame.
  update(dt) {
    const { camera } = this.world;
    P.multiplyMatrices(this.view, M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let lit = null;
    for (const sign of this.list) {
      const e = M.multiplyMatrices(P, sign.css).elements, a = e[15], b = a + e[3] * sign.px, c = a + e[7] * sign.py, d = b + c - a;
      const near = Math.min(a, b, c, d), inSight = near > 2.4 && near < 190;
      if (inSight) sign.clear = damp(sign.clear, near < 40 ? 1 : this.open(sign, camera.position), dt ? 9 : 1e3, dt || 1);
      const seen = inSight ? smooth(2.4, 5.5, near) * (1 - smooth(130, 190, near)) * sign.clear : 0;
      if (seen > 0.004) {
        const f = (i) => (e[i] / a).toFixed(8);
        const t = `matrix3d(${f(0)},${f(1)},0,${f(3)},${f(4)},${f(5)},0,${f(7)},0,0,1,0,${f(12)},${f(13)},0,1)`;
        if (t !== sign.shown) sign.el.style.transform = sign.shown = t;
        if (sign.map && (!lit || near < lit.near)) lit = { sign, near, seen };
      }
      const o = Math.round(seen * 50) / 50;
      if (o !== sign.seen) { sign.seen = o; sign.el.style.opacity = o; sign.el.style.pointerEvents = o > 0.5 ? 'auto' : 'none'; }
    }
    // the wet road mirrors the billboard that is coming up
    if (lit) {
      const { sign } = lit;
      board.uBoardPos.value.copy(sign.at); board.uBoardX.value.set(sign.wm / 2, 0, 0).applyQuaternion(sign.q);
      board.uBoardH.value = sign.hm / 2; board.uBoardMap.value = sign.map;
    }
    board.uBoardOn.value = lit ? lit.seen : 0;
  }
}
