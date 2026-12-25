// Choreography. Scrolling is the crankshaft: the pinned stage turns the engine through one
// cycle of 720 degrees, and everything on the page follows from that angle.
import { buildPage, order } from './page.js';
import { Charge, Name, measure } from './type.js';
import { clamp, lerp, inv, smooth, damp, reduced, coarse, Quality } from './shared/kit.js';

buildPage();

const html = document.documentElement, $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const canvas = $('#engine'), hero = $('.hero'), aboutEl = $('.about'), lead = $('.lead'), cycle = $('.cycle'), stageEl = $('.stage'), reach = $('.contact');
const shade = $('.hero .falloff'), strokes = $$('.stroke'), quarters = $$('.quarter'), needle = $('.needle'), hub = $('.hub'), rev = $('.rev');
const wall = { dusk: $('#cove .dusk'), ash: $('#cove .ash'), blaze: $('#cove .blaze') };
const name = new Name($('.name')), charges = $$('.charge').map((el) => new Charge(el));
const RAD = Math.PI / 180;

let W = 0, H = 0, at = {}, beats = [], pinned, stage, INTAKE, EXHAUST, ports;

// ---- Scroll to crank angle. Each stroke covers one unit of `s`; the angle lingers where a
// project is being read and hurries through the parts in between.
const KNOTS = [[0, 0], [0.5, 150], [1, 180], [1.5, 238], [1.96, 359], [2.05, 361], [2.42, 500], [3, 540], [3.45, 574], [4, 720]];
const slopes = KNOTS.map(([x, y], i) => {
  if (!i || i === KNOTS.length - 1) return 0;
  const [a, b] = [KNOTS[i - 1], KNOTS[i + 1]], d0 = (y - a[1]) / (x - a[0]), d1 = (b[1] - y) / (b[0] - x);
  return (2 * d0 * d1) / (d0 + d1); // the harmonic mean keeps the curve from ever turning back
});
function crankAt(s) {
  const i = Math.max(0, KNOTS.findIndex((k, n) => n && k[0] >= s) - 1) || 0, [x0, y0] = KNOTS[i], [x1, y1] = KNOTS[i + 1], h = x1 - x0, t = clamp((s - x0) / h);
  const t2 = t * t, t3 = t2 * t;
  return y0 * (2 * t3 - 3 * t2 + 1) + slopes[i] * h * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + slopes[i + 1] * h * (t3 - t2);
}
const DWELL = [0.62, 1.5, 2.55, 3.4];

// ---- Layout, read once per window size
function layout() {
  W = html.clientWidth;
  H = canvas.clientHeight || innerHeight;
  const top = (el) => el.getBoundingClientRect().top + scrollY;
  at = { about: top(aboutEl), aboutEnd: top(aboutEl) + aboutEl.offsetHeight, lead: top(lead), start: top(cycle), end: top(cycle) + cycle.offsetHeight - stageEl.offsetHeight, contact: top(reach), bottom: html.scrollHeight - innerHeight };
  const wide = W >= 900, phone = W < 560, pad = parseFloat(getComputedStyle($('.name')).paddingLeft);
  name.fit(W - pad * 2, H * (wide ? 0.205 : 0.15), 820);

  // Every pose must show at least w by h engine units.
  const fit = (w, h) => Math.max(h, (w * H) / W);
  const perUnit = wide ? Math.min((0.5 * H) / 0.95, W / 3.2) : phone ? W / 1.5 : Math.min(W / 2.2, (0.4 * H) / 0.95), span = W / perUnit;
  pinned = { x: phone ? 1.66 : 3.07 - span / 2, y: 0, z: 1.18, az: 0, el: 0, frame: H / perUnit, fov: 9, sx: 0, sy: (wide ? 0.375 : 0.25) - 0.5 };
  const poses = {
    hero: wide ? { x: 0, y: 0.5, z: 0.1, az: 33, el: 7, frame: fit(9.2, 6.9), fov: 27, sx: 0.015, sy: 0.02 } : { x: 0, y: 0.5, z: 0.1, az: 36, el: 9, frame: fit(phone ? 6.6 : 7.6, 6.4), fov: 27, sx: 0, sy: 0 },
    heroOut: wide ? { x: 0, y: 0.7, z: 0.1, az: 24, el: 16, frame: fit(7.4, 5.4), fov: 27, sx: 0.1, sy: 0.06 } : { x: 0, y: 0.6, z: 0.1, az: 26, el: 16, frame: fit(6.2, 5.6), fov: 27, sx: 0, sy: -0.06 },
    about: wide ? { x: -0.1, y: 1.35, z: 0.9, az: -24, el: 34, frame: fit(6, 3.9), fov: 24, sx: 0.25, sy: 0.02 } : { x: 0, y: 1.4, z: 0.9, az: -18, el: 36, frame: fit(4.4, 5), fov: 24, sx: 0, sy: -0.24 },
    aboutOut: wide ? { x: 0.1, y: 1.3, z: 0.8, az: 2, el: 40, frame: fit(6, 3.9), fov: 24, sx: 0.24, sy: 0.02 } : { x: 0.1, y: 1.4, z: 0.8, az: 6, el: 42, frame: fit(4.6, 5.2), fov: 24, sx: 0, sy: -0.26 },
    lead: wide ? { x: 0.3, y: 0.3, z: 0.6, az: 28, el: 8, frame: fit(7.4, 5.1), fov: 20, sx: 0, sy: 0.21 } : { x: 0.4, y: 0.3, z: 0.6, az: 28, el: 8, frame: fit(phone ? 5.6 : 6.6, 6), fov: 20, sx: 0, sy: 0.12 },
    contact: wide ? { x: 0.35, y: 0.5, z: 0, az: 24, el: 12, frame: fit(10.4, 6.5), fov: 27, sx: -0.255, sy: 0 } : { x: 0, y: 0.5, z: 0, az: 30, el: 13, frame: fit(phone ? 7 : 7.6, 6), fov: 27, sx: 0, sy: -0.24 },
  };
  beats = [[0, poses.hero], [H * 0.75, poses.heroOut], [at.about + H * 0.12, poses.about], [at.aboutEnd - H * 0.95, poses.aboutOut], [at.lead - H * 0.12, poses.lead], [at.lead + H * 0.42, { ...poses.lead, az: poses.lead.az - 9 }], [at.start, pinned], [at.end, pinned], [Math.min(at.contact + H * 0.1, at.bottom), poses.contact], [1e9, poses.contact]];
  if (stage) {
    stage.resize(W, H);
    stage.look(pinned);
    ports = [INTAKE, EXHAUST].map((v) => v.line.map((p) => stage.onScreen(p.x, p.y)));
  }
}

function poseAt(y) {
  const i = Math.max(1, beats.findIndex((b) => b[0] > y)), [y0, a] = beats[i - 1], [y1, b] = beats[i], t = smooth(y0, y1, y), p = {};
  for (const k in a) p[k] = k === 'frame' || k === 'fov' ? a[k] * (b[k] / a[k]) ** t : lerp(a[k], b[k], t);
  return p;
}

// ---- Titles in the chamber
const along = (line, t) => { const x = clamp(t) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(x)); return [lerp(line[i][0], line[i + 1][0], x - i), lerp(line[i][1], line[i + 1][1], x - i)]; };
const FILL = [[0, 0.6, 1, 0.66], [1, 0.66, 1.9, 0.97], [2, 0.97, 2.5, 0.74], [3, 0.62, 3.6, 0.56]];
const HEFT = [[0, 340, 1, 520], [1, 620, 1.9, 900], [2, 900, 2.6, 720], [3, 480, 3.7, 320]];
const ramp = ([s0, a, s1, b], s) => lerp(a, b, inv(s0, s1, s));

function writeCharges(s, show) {
  const box = stage.chamber(crank);
  charges.forEach((c, i) => {
    // Titles change over at the bottom of the stroke, sliding past each other in the bore;
    // at the top the spark hides the change.
    const out = i === 0 ? smooth(0.93, 1.07, s) : i === 2 ? smooth(2.93, 3.07, s) : 0, into = i === 1 ? smooth(0.93, 1.07, s) : i === 3 ? smooth(2.93, 3.07, s) : 1;
    const live = show > 0 && out < 1 && into > 0 && (i < 2 ? s < 2 : s >= 2);
    if (c.live !== live) c.el.style.visibility = (c.live = live) ? 'visible' : 'hidden';
    if (!live) return;
    c.el.style.opacity = show;
    c.el.style.transform = `translate(${box.x.toFixed(1)}px,${box.y.toFixed(1)}px)`;
    c.el.style.width = `${box.w.toFixed(1)}px`;
    c.el.style.height = `${box.h.toFixed(1)}px`;
    c.layout(box.w, box.h, ramp(FILL[i], s), ramp(HEFT[i], s), (1 - into - out) * box.h * 1.04);
    const share = i === 0 ? inv(0.04, 0.5, s) : i === 3 ? 1 - inv(3.5, 3.96, s) : 1;
    c.el.classList.toggle('loose', share < 1);
    if (i === 0 || i === 3) c.stream(share, (t, home) => {
      const line = ports[i ? 1 : 0], [mx, my] = line[0], x0 = mx - box.x, y0 = my - box.y;
      if (t < 0.45) { const [x, y] = along(line, 1.15 - t / 0.39), k = t / 0.45; return { x: x - box.x, y: y - box.y, scale: lerp(0.12, 0.26, k), turn: (1 - k) * -60 + 20, fade: smooth(0, 0.2, t) }; }
      const k = smooth(0.45, 1, t);
      return { x: lerp(x0, home[0], k), y: lerp(y0, home[1], k) - Math.sin(k * Math.PI) * box.h * 0.08, scale: lerp(0.26, 1, k), turn: (1 - k) * 20, fade: 1 };
    });
  });
}

// ---- The loop
let y = scrollY, s = 0, crank = 40, fanAngle = 0, speed = 0.6, revs = 0, heat = 0, flash = 0, held = false, intro = 0, dive = 0, diveTo = 0, last = 0, running = false, covered = false, quality, sound, tick = 0;
const mouse = { x: 0, y: 0, tx: 0, ty: 0 }, shown = {};
const put = (el, key, value) => { if (shown[key] !== value) el.style.opacity = shown[key] = value; };

function frame(now) {
  if (!running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016), time = now / 1000;
  last = now;
  quality.tick(dt);
  tick++;

  y = Math.abs(scrollY - y) > H * 3 ? lerp(y, scrollY, 0.5) : damp(y, scrollY, 9, dt);
  const before = s;
  s = clamp((y - at.start) / (at.end - at.start)) * 4;
  const inCycle = y > at.start - H * 0.45 && y < at.end + H * 0.25;

  // Revs rise fast and fall slowly, like a light flywheel.
  revs = damp(revs, held ? 1 : 0, held ? 1.5 : 1.15, dt);
  heat = damp(heat, held ? 1 : 0, held ? 0.75 : 0.4, dt);
  const angle = crankAt(s);
  if (inCycle) {
    const target = angle + 720 * Math.round((crank - angle) / 720);
    crank = damp(crank, target, 13, dt);
    speed = 0;
  } else {
    speed = damp(speed, 0.55 + 8.2 * revs ** 1.3, 5, dt);
    crank += speed * 360 * dt;
  }
  fanAngle += (90 + speed * 360 * 0.9) * dt;
  if (before < 2 && s >= 2 && inCycle) flash = 1;
  flash = flash < 0.004 ? 0 : flash * Math.exp(-dt / 0.2);
  intro = Math.min(1, intro + dt / 2.1);
  dive = damp(dive, diveTo, diveTo ? 5 : 7, dt);

  // Camera
  const p = poseAt(y), loose = 1 - smooth(at.lead + H * 0.4, at.start, y) + smooth(at.end, at.contact, y);
  mouse.x = damp(mouse.x, mouse.tx, 4, dt);
  mouse.y = damp(mouse.y, mouse.ty, 4, dt);
  p.az += mouse.x * 3.2 * loose;
  p.el += mouse.y * 1.8 * loose;
  if (dive > 0.001) plunge(p, dive);
  const open = smooth(at.lead - H * 0.1, at.start - H * 0.3, y) * (1 - smooth(at.end + H * 0.05, at.contact, y));
  stage.look(p);
  stage.engine.assemble(intro, open);
  stage.engine.root.position.set(revs * 0.011 * Math.sin(time * 171), revs * 0.014 * Math.sin(time * 203 + 1), 0);
  stage.engine.root.rotation.z = revs * 0.0035 * Math.sin(time * 187 + 2);
  stage.run(crank, fanAngle, time, flash, p.frame / H);
  stage.engine.materials.pipe.emissiveIntensity = heat * heat * 2.4;

  // Light follows the charge: it is squeezed out during compression and bursts back.
  const inside = smooth(at.start - H * 0.5, at.start, y) * (1 - smooth(at.end, at.end + H * 0.5, y));
  const squeeze = inside * (s < 2.02 ? smooth(1.05, 1.98, s) : 0), burn = inside * (s >= 2 ? 1 - smooth(2.2, 2.95, s) : 0), ashes = inside * smooth(2.9, 3.35, s);
  put(wall.dusk, 'dusk', (0.42 * inside + 0.52 * squeeze - 0.34 * burn).toFixed(3));
  put(wall.ash, 'ash', (0.8 * ashes).toFixed(3));
  put(wall.blaze, 'blaze', clamp(flash * 0.95 + burn * 0.2).toFixed(3));
  stage.renderer.toneMappingExposure = lerp(1.05, 0.96, inside) - 0.4 * squeeze + 0.2 * burn - 0.1 * ashes + flash * 0.9;

  put(shade, 'shade', (1 - smooth(H * 0.12, H * 0.7, y)).toFixed(2));
  if (y < H * 1.1 && tick % 2 === 0) name.breathe((i) => 19 * Math.cos((crank - i * 120) * RAD) * smooth(0.4, 1, intro));
  if (inCycle || shown.stroke !== undefined) writeStage(angle, inCycle);
  if (sound) sound.update(revs, held, held || revs > 0.02 ? Math.min(1, 0.25 + revs * 3) : 0);
  if (sound && !held && revs < 0.015) { sound.stop(); }
  put(stageEl, 'stage', (1 - smooth(at.end + H * 0.08, at.end + H * 0.4, y)).toFixed(2));
  if (y > at.end) rev.style.setProperty('--revs', revs.toFixed(3));

  stage.draw(intro < 1 || tick % 3 === 0);
  if (covered && dive > 0.985) running = false; // the case study hides everything
}

// Moves the camera into the chamber while keeping it where it is in the window.
let hole = { x: 1.6, sx: 0, sy: 0 };
function plunge(p, t) {
  const e = t * t * (3 - 2 * t);
  p.x = lerp(p.x, hole.x, smooth(0, 0.15, t));
  p.sx = lerp(p.sx, hole.sx, smooth(0, 0.15, t));
  p.frame *= lerp(1, 0.16, e);
}

function writeStage(angle, inCycle) {
  const show = smooth(at.start - H * 0.16, at.start - H * 0.02, y) * (1 - smooth(at.end + H * 0.02, at.end + H * 0.14, y)) * (1 - smooth(0.02, 0.3, dive));
  writeCharges(s, show);
  const now = Math.min(3, Math.floor(s));
  strokes.forEach((el, i) => {
    const on = y > at.start - H * 0.2 && dive < 0.1 && s >= [-1, 1.03, 2.12, 3.03][i] && s < [0.97, 1.93, 2.97, 9][i];
    if (el.on !== on) el.classList.toggle('on', (el.on = on));
  });
  if (shown.stroke !== now) { shown.stroke = now; quarters.forEach((q, i) => (i === now ? q.setAttribute('aria-current', 'step') : q.removeAttribute('aria-current'))); }
  const d = Math.round(angle);
  if (shown.deg !== d) { shown.deg = d; needle.style.transform = `rotate(${angle / 2}deg)`; hub.textContent = `${d}°`; }
  if (!inCycle) shown.stroke = undefined;
}

function play() {
  if (running || !stage || html.classList.contains('calm')) return;
  running = true;
  last = 0;
  requestAnimationFrame(frame);
}

// ---- Case studies
let opener, busy = false;
async function openCase(id, from) {
  if (busy) return;
  busy = true;
  const el = document.getElementById(id), calm = html.classList.contains('calm') || !stage;
  opener = from;
  if (!calm) {
    const c = stage.chamber(crank), x = c.x + c.w / 2, cy = c.y + c.h / 2;
    hole = { x: (stage.crown + 2.1) / 2, sx: x / W - 0.5 };
    el.style.setProperty('--x', `${x}px`);
    el.style.setProperty('--y', `${cy}px`);
    el.style.setProperty('--r', `${Math.hypot(Math.max(x, W - x), Math.max(cy, H - cy)) + 40}px`);
    diveTo = 1;
    await wait(330);
  }
  el.showModal();
  el.scrollTop = 0;
  html.style.overflow = 'hidden';
  el.offsetWidth; // lets the wipe start from its closed state
  el.classList.add('shown');
  for (const v of $$('video', el)) reduced.matches ? (v.controls = true) : v.play().catch(() => { v.controls = true; });
  if (!calm) { await wait(960); covered = true; }
  busy = false;
}

async function closeCase(el) {
  if (busy) return;
  busy = true;
  covered = false;
  play();
  for (const v of $$('video', el)) v.pause();
  diveTo = 0;
  el.classList.remove('shown');
  if (!html.classList.contains('calm')) await wait(640);
  html.style.overflow = '';
  el.close();
  opener?.focus({ preventScroll: true });
  busy = false;
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

for (const el of strokes) for (const b of $$('button', el)) b.addEventListener('click', () => openCase(el.dataset.id, $('.open', el)));
for (const el of $$('.case')) {
  el.addEventListener('cancel', (e) => { e.preventDefault(); closeCase(el); });
  $('.close', el).addEventListener('click', () => closeCase(el));
}
for (const q of quarters) q.addEventListener('click', () => scrollTo({ top: at.start + ((at.end - at.start) * DWELL[q.dataset.stroke]) / 4 }));

// ---- Hold to rev
const hold = async (on) => {
  if (held === on) return;
  held = on;
  rev.classList.toggle('held', on);
  if (!on) return;
  if (!sound) { const { EngineSound } = await import('./sound.js'); sound ??= new EngineSound(); }
  if (held) sound.start();
};
rev.addEventListener('pointerdown', (e) => { if (e.button) return; rev.setPointerCapture(e.pointerId); hold(true); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) rev.addEventListener(t, () => hold(false));
rev.addEventListener('contextmenu', (e) => e.preventDefault());
rev.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } });
rev.addEventListener('keyup', () => hold(false));

if (!coarse.matches) addEventListener('pointermove', (e) => { mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { running = false; hold(false); } else if (!covered) play(); });
reduced.addEventListener('change', () => location.reload());

// ---- Start. The words are on the page already; the engine follows when it is ready.
async function start() {
  if (reduced.matches) html.classList.add('calm');
  await Promise.race([document.fonts.load('800 100px Anybody', 'VINCENT').catch(() => {}), wait(3000)]);
  measure([...name.strings, ...charges.flatMap((c) => c.words.map((w) => w.text))]);
  layout();
  try {
    const [{ Stage }, engine] = await Promise.all([import('./stage.js'), import('./engine.js')]);
    ({ INTAKE, EXHAUST } = engine);
    stage = new Stage(canvas);
  } catch (e) {
    console.warn('The engine cannot be drawn here, so the page shows its plain version.', e.message);
    html.classList.add('calm');
  }
  layout();
  if (stage) quality = new Quality((r) => { stage.renderer.setPixelRatio(r); stage.renderer.setSize(W, H, false); });
  html.classList.add('ready');
  const still = () => { if (!stage) return; stage.look(beats[0][1]); stage.engine.assemble(1, 0); stage.run(70, 20, 1, 0, 0.004); stage.draw(true); };
  if (html.classList.contains('calm')) still(); else play();
  let size = `${W}x${H}`;
  addEventListener('resize', () => {
    const next = `${html.clientWidth}x${canvas.clientHeight || innerHeight}`;
    if (next === size) return;
    size = next;
    layout();
    if (html.classList.contains('calm')) still();
  });
  new ResizeObserver(() => { if (stage || html.classList.contains('calm')) layout(); }).observe(document.body);
}
start();
