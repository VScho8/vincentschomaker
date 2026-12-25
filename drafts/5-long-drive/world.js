// The scene as a whole: builds it in small steps, then draws one frame at a time.
import { WebGLRenderer, Scene, PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, lerp, Quality } from './shared/kit.js';
import { U, paint } from './palette.js';
import { makeSky } from './sky.js';
import { landJobs, makeWater, makeCloudSea, paintPlain } from './land.js';
import { makeRoad, makeRails } from './road.js';
import { makeName, shadowOutline } from './name.js';
import { Car } from './car.js';
import { treeJobs } from './trees.js';
import { propJobs, finishProps, screen } from './props.js';
import { Rig, startAt } from './rig.js';
import { at, heading, bend, slope, PLACES } from './route.js';

export class World {
  constructor(canvas) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.info.autoReset = true;
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(36, 1, 0.3, 9000);
    this.rig = new Rig(this.camera);
    this.pointer = { x: 0, y: 0 };
    this.time = 0; this.rolled = 0; this.lastS = null; this.speed = 0; this.steer = 0; this.roll = 0; this.brake = 0; this.squat = 0; this.lane = 1.75;
    this.sky = makeSky(this.scene);
    this.car = new Car(this.scene);
    this.extras = [];
  }

  jobs() {
    const { scene } = this;
    return [
      () => makeName(scene),
      () => makeRoad(scene), () => makeRails(scene),
      ...treeJobs(scene), ...propJobs(this),
      () => paintPlain(shadowOutline), () => finishProps(this),
      ...landJobs(scene).map((j) => () => j.run()),
      () => makeWater(scene), () => { this.clouds = makeCloudSea(scene); },
    ];
  }

  resize(w, h, ratio) {
    if (ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.start = startAt(w / h);
    this.sky.setPixelRatio(this.renderer.getPixelRatio());
    this.tall = h * this.renderer.getPixelRatio();
  }

  frame(dt, { s, lane = 1.75, up = 0, calm = false }) {
    if (window.__s !== undefined) s = window.__s;
    const { car } = this;
    this.time += dt;
    if (this.lastS === null) this.lastS = s;
    const v = dt > 0 ? (s - this.lastS) / dt : 0;
    this.speed = damp(this.speed, clamp(v, -120, 160), 6, dt);
    const push = this.speed - (this.lastSpeed ?? this.speed); this.lastSpeed = this.speed;
    this.rolled = (this.rolled + (s - this.lastS)) % 1000; this.lastS = s;
    this.brake = damp(this.brake, v < -1.5 || push < -1.2 ? 1 : 0, 7, dt);
    this.lane = damp(this.lane, lane, 3, dt);
    const k = bend(s);
    this.steer = damp(this.steer, clamp(k * 26, -0.5, 0.5) + clamp((lane - this.lane) * 0.12, -0.2, 0.2), 6, dt);
    this.roll = damp(this.roll, clamp(k * Math.abs(this.speed) * 0.09, -0.045, 0.045), 4, dt);
    this.squat = damp(this.squat, clamp(push * 0.02, -0.02, 0.02), 5, dt);
    const pos = at(s, this.lane, up, this.pos ??= new Vector3());
    car.set({ pos, yaw: heading(s) + clamp((lane - this.lane) * 0.05, -0.1, 0.1), pitch: Math.atan(slope(s)), roll: this.roll, steer: this.steer, rolled: this.rolled, squat: this.squat });

    paint(s);
    U.uTime.value = this.time; U.uBrake.value = this.brake;
    const [a, b] = PLACES.tunnel, cs = s - this.rig.read(s).back;
    U.uTunnel.value = clamp((cs - a) / 6) * clamp((b - cs) / 6);
    this.rig.update(dt, { s, side: this.lane, speed: this.speed, pointer: this.pointer, time: this.time, calm });
    screen.value = this.tall / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    if (this.clouds) this.clouds.visible = s > 3560;
    for (const f of this.extras) f(dt, s, this);
    this.renderer.render(this.scene, this.camera);
  }
}
export { lerp, Quality };
