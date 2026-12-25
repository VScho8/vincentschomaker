// Tuft test. The page is a white surface covered in yarn, standing in a live airflow.
// This file starts everything, runs the frame loop and sends sheets in and out on a gust.

import { reduced, Quality, clamp, damp, lerp, smooth } from './shared/kit.js';
import { buildPage } from './page.js';
import { openGL } from './gl.js';
import { Air } from './air.js';
import { Yarn } from './yarn.js';
import { Sheet } from './sheet.js';
import { Wind } from './wind.js';
import { Cases } from './cases.js';

const { cases, mail } = buildPage();
const root = document.documentElement;
const canvas = document.getElementById('surface');
const wind = new Wind(document.getElementById('wind-speed'));

const yarnColours = {
  deep: new Float32Array([.42, .015, .235]),
  base: new Float32Array([.925, .11, .557]),
  light: new Float32Array([1, .56, .80]),
};

class Stage {
  constructor(gl) {
    this.gl = gl;
    this.air = new Air(gl);
    this.yarn = new Yarn(gl);
    this.scene = { w: 0, h: 0, dpr: 1, scroll: 0, air: this.air, backX: 0, backY: 0, time: 0, blow: 0, front: -200, still: reduced.matches ? 0 : 1, clear: new Float32Array(12) };
    this.page = new Sheet(gl, document.getElementById('page'));
    this.sheets = new Map([['page', this.page]]);
    this.sheet = this.page;
    this.ghost = null; // a sheet that is still being blown away
    this.slant = 0;
    this.fieldLook = { ...yarnColours, len: 30, half: 2.3, shag: 0, back: 0, dark: .34 };
    this.nameLook = { ...yarnColours, len: 26, half: 2.4, shag: 1, back: 0, dark: .5, dense: true };
    this.photoLook = { ...yarnColours, len: 20, half: 3, shag: .8, back: 0, dark: .42, dense: true };
  }

  // A case study becomes a sheet the first time it is opened.
  sheetOf({ id, root, dialog }) {
    if (!this.sheets.has(id)) this.sheets.set(id, new Sheet(this.gl, root, dialog));
    return this.sheets.get(id);
  }

  turnTo(view) {
    this.sheet = this.sheetOf(view);
    this.last = this.sheet.scroll;
    if (this.sheet.measured === this.pageKey()) this.clearZones(); else this.measure();
  }

  resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight, { scene } = this;
    const phone = w < 700, changed = w !== scene.w;
    if (!changed && Math.abs(h - scene.h) < 1 && this.sheet.measured === this.pageKey()) return;
    scene.w = w; scene.h = h;
    this.phone = phone;
    this.air.resize(w, h);
    this.sharpen(this.ratio ?? 1);
    this.measure();
  }

  pageKey() { return `${this.scene.w}/${(this.sheet.scroller ?? root).scrollHeight}`; }

  measure() {
    const { sheet, scene, phone } = this;
    if (sheet === this.page) sheet.plantName(document.querySelector('.name'), scene.w, phone);
    sheet.measure(scene.w, scene.h, phone);
    sheet.measured = this.pageKey();
    this.last = sheet.scroll;
    this.clearZones();
  }

  // Yarn keeps off the fixed controls.
  clearZones() {
    const controls = [document.querySelector('.wind'), this.sheet === this.page ? document.querySelector('nav') : this.sheet.scroller.querySelector('.close')];
    this.scene.clear.fill(-9999);
    controls.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      this.scene.clear.set([r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2], i * 4);
    });
  }

  sharpen(ratio) {
    this.ratio = ratio;
    this.scene.dpr = ratio;
    canvas.width = Math.round(this.scene.w * ratio);
    canvas.height = Math.round(this.scene.h * ratio);
  }

  // What the air has to go around in this frame.
  setBodies(scroll) {
    const { air, scene, sheet } = this;
    air.count = 0;
    if (sheet.blow) return;
    for (const b of sheet.solids) {
      const y = b.y - scroll;
      if (y < scene.h + 40 && y + b.h > -40) air.body(b.x, y, b.w, b.h, b.soft);
    }
    for (const p of sheet.photos) {
      const y = p.box.y - scroll;
      if (y < scene.h + 40 && y + p.box.h > -40) air.body(p.box.x, y, p.box.w, p.box.h, 1);
    }
  }

  step(dt) {
    const { scene, sheet, air } = this, scroll = sheet.scroll;
    scene.time += dt;
    const flow = wind.update(dt, scroll - this.last);
    this.last = scroll;
    flow.letters = sheet.name?.shape ?? null;
    if (sheet.name) Object.assign(flow.lettersAt, { x: sheet.name.at.x, y: sheet.name.at.y - scroll, w: sheet.name.at.w, h: sheet.name.at.h });
    this.setBodies(scroll);
    air.step(dt, flow);
    for (const one of [sheet, this.ghost]) if (one) {
      for (const p of one.photos) if (this.near(p, one.scroll, .6)) p.update(dt, one.scroll, scene.h, wind.hand, one.blow !== 0);
    }
    this.lean(dt, scroll, flow);
  }

  near(photo, scroll, room) {
    const y = photo.box.y - scroll, h = this.scene.h;
    return y < h * (1 + room) && y + photo.box.h > -h * room;
  }

  // Headlines slant with the airspeed, and single letters give way to the hand and to gusts.
  lean(dt, scroll, flow) {
    const { scene, sheet } = this, { hand, ring } = wind;
    this.slant = damp(this.slant, 12 * smooth(20, 1050, wind.speed), 4, dt);
    const slant = Math.round(this.slant * 2) / 2;
    for (const line of sheet.letters) {
      const y = line.box.y - scroll;
      if (y > scene.h || y + line.box.h < 0) continue;
      if (line.slant !== slant) line.el.style.fontVariationSettings = `"slnt" ${-(line.slant = slant)}`;
      for (const p of line.parts) {
        const dx = p.x - hand.x, dy = p.y - scroll - hand.y, near = Math.exp(-(dx * dx + dy * dy) / 24000);
        const rx = p.x - ring.x, ry = p.y - scroll - ring.y, r = Math.hypot(rx, ry) || 1;
        const pressed = Math.exp(-(((r - ring.r) / 70) ** 2)) * ring.k * (rx / r) * 900;
        const gust = Math.sin(p.x * .0052 - scene.time * 1.9 + p.y * .004) + .6 * Math.sin(p.x * .013 - scene.time * 3.1);
        const push = near * hand.vx * .5 + pressed + gust * flow.windX * .0075 + wind.gust * .05;
        p.speed += (push - p.lean * 90 - p.speed * 7.5) * dt;
        p.lean = clamp(p.lean + p.speed * dt, -24, 24);
        const lean = Math.round(p.lean * 10) / 10;
        if (lean !== p.shown) p.el.style.transform = `skewX(${-(p.shown = lean)}deg)`;
      }
    }
  }

  draw() {
    const { gl, scene, yarn } = this;
    const v = Math.hypot(wind.air.windX, wind.air.windY) || 1, hold = v / (v + 85);
    scene.backX = (wind.air.windX / v) * hold; scene.backY = (wind.air.windY / v) * hold + (1 - hold) * .4;
    scene.scroll = this.sheet.scroll;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    yarn.drawSurface(scene);
    if (this.ghost) this.drawSheet(this.ghost);
    this.drawSheet(this.sheet);
  }

  drawSheet(sheet) {
    const { gl, scene, yarn } = this, { name } = sheet;
    scene.scroll = sheet.scroll;
    scene.blow = sheet.blow;
    Object.assign(this.fieldLook, sheet.look);
    const [first, count] = sheet.rowsIn(scene.scroll - 60, scene.scroll + scene.h + 60);
    yarn.drawTufts(sheet.field, scene, this.fieldLook, first, count);

    if (name && name.at.y + name.at.h > scene.scroll - 60) {
      Object.assign(this.nameLook, { len: name.len, half: name.half, back: name.len * .42 });
      yarn.drawBacking(name.shape, name.at, scene, this.nameLook);
      yarn.drawTufts(name.tufts, scene, this.nameLook, 0, name.tufts.count);
    }

    for (const p of sheet.photos) {
      if (!this.near(p, scene.scroll, .35) || !p.prepare(gl) || !this.near(p, scene.scroll, .04)) continue;
      this.photoLook.back = p.len * .42;
      yarn.drawPhoto(p, scene, this.photoLook);
    }
  }
}

// Timed changes that run on the frame clock.
const tweens = new Set();
const tween = (seconds, step) => new Promise((done) => {
  if (!stage || reduced.matches) { step(1); done(); return; }
  tweens.add({ t: 0, seconds, step, done });
});
const runTweens = (dt) => {
  for (const w of tweens) {
    w.t = Math.min(1, w.t + dt / w.seconds);
    w.step(w.t);
    if (w.t === 1) { tweens.delete(w); w.done(); }
  }
};

let stage = null, last = 0, running = false;

function frame(now) {
  if (!running) return;
  requestAnimationFrame(frame);
  const real = (now - last) / 1000;
  last = now;
  if (real <= 0) return;
  stage.quality.tick(real);
  const dt = clamp(real, 1 / 240, 1 / 24);
  runTweens(Math.min(real, .08));
  stage.step(dt);
  stage.draw();
}

function run(on) {
  if (!stage || reduced.matches || on === running) return;
  running = on;
  last = performance.now();
  if (on) requestAnimationFrame(frame);
}

// With reduced motion nothing moves by itself: the yarn lies in an even wind and is
// redrawn only when the page scrolls or changes.
let asked = false;
function drawStill() {
  if (asked) return;
  asked = true;
  requestAnimationFrame(() => {
    asked = false;
    const { scene, sheet, air } = stage;
    scene.front = 1e5;
    air.still(wind.steady, 0);
    wind.air.windX = wind.steady;
    for (const p of sheet.photos) { p.settled = 1; p.stirred = false; p.figure.classList.add('sharp'); }
    stage.draw();
  });
}

async function start() {
  await Promise.race([
    Promise.all(['900 100px Geologica', '800 100px Geologica', '400 17px Geologica'].map((f) => document.fonts.load(f, 'Vincent'))).then(() => document.fonts.ready),
    new Promise((done) => setTimeout(done, 3500)),
  ]).catch(() => {});

  const gl = openGL(canvas);
  if (!gl) return;
  stage = new Stage(gl);
  stage.quality = new Quality((ratio) => stage.sharpen(ratio));
  root.classList.add('yarned');
  stage.resize();
  canvas.addEventListener('webglcontextlost', () => { running = false; root.classList.remove('yarned'); stage = null; });

  const relay = () => { stage?.resize(); if (reduced.matches && stage) drawStill(); };
  addEventListener('resize', relay);
  new ResizeObserver(relay).observe(document.getElementById('page'));

  if (reduced.matches) {
    addEventListener('scroll', drawStill, { passive: true, capture: true });
    wind.slider.addEventListener('input', drawStill);
    drawStill();
    return;
  }
  document.addEventListener('visibilitychange', () => run(!document.hidden));
  run(!document.hidden);

  // The first gust stands the yarn up, from left to right.
  tween(2.6, (t) => {
    stage.scene.front = lerp(-160, stage.scene.w + 420, smooth(.04, .8, t));
    wind.gust = 900 * smooth(0, .22, t) * (1 - smooth(.42, 1, t));
  });
}

for (const [on, off] of [['pointerenter', 'pointerleave'], ['focus', 'blur']]) {
  mail.addEventListener(on, () => wind.whirlAt(mail.getBoundingClientRect()));
  mail.addEventListener(off, () => wind.whirlAt(null));
}

new Cases({ cases, wind, tween, stage: () => stage, still: drawStill });
start().catch((error) => { root.classList.remove('yarned'); stage = null; console.error(error); });
