// Scrolling is the crankshaft. The position on the page decides where the crank stands, which
// cylinder the camera is at, which project scene is open and how far its animation has run.
import * as THREE from 'three';
import { buildPage, order } from './page.js';
import { Charge, Name, measure } from './type.js';
import { lerp, inv, smooth, damp, reduced, coarse, Quality } from './kit.js';
import { look, shoot } from './view.js';
import { Extras } from './extras.js';

buildPage();

// One file per project. Each builds its scene once and then only answers "how does it look at t?".
const SCENES = {
  'scrubbing-tool': () => import('./scenes/scrub.js'),
  'formula-sae': () => import('./scenes/tufts.js'),
  ingenics: () => import('./scenes/floor.js'),
  'injection-moulding': () => import('./scenes/mould.js'),
  'cyclone-separator': () => import('./scenes/jet.js'),
  'bionic-wrench': () => import('./scenes/wrench.js'),
};

const html = document.documentElement, $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const canvas = $('#view'), nameEl = $('.name'), overview = $('.overview'), map = $('.map'), caption = $('.caption');
const name = new Name(nameEl), labels = $$('.cyl'), RAD = Math.PI / 180;
const stops = order.map(({ n, project }, k) => ({ n, k, id: project.id, bore: $$('.bore')[k], text: document.getElementById(project.id), exit: $$('.exit')[k], charge: new Charge($$('.charge')[k]), link: $(`.map [data-n="${n}"]`) }));

let W, H, V, wide, at, beats, turns, engine, section, CYL, home, camera, renderer, flame, slice, quality, studio, extras, way;

// ---- Where everything happens on the page, read once per window size
function layout() {
  W = html.clientWidth; H = canvas.clientHeight || innerHeight; V = innerHeight; wide = W >= 900;
  const top = (el) => el.getBoundingClientRect().top + scrollY, end = (el) => top(el) + el.offsetHeight, phone = W < 560;
  const pad = parseFloat(getComputedStyle($('.tagline')).left) || 20;
  name.fit(W - pad * 2, H * (wide ? 0.205 : 0.15), 820);
  if (!section) return;
  way = flame.constructor.reach(W, H);
  const about = $('.about'), contact = $('.contact'), fit = (w, h) => Math.max(h, (w * H) / W);
  at = { over: top(overview), overEnd: end(overview) - V, contact: top(contact), bottom: html.scrollHeight - V };
  const P = wide ? {
    hero: { x: 0, y: 0.5, z: 0.1, az: 33, el: 7, frame: fit(9.2, 6.9), fov: 27, sx: 0.015, sy: 0.02 },
    about: { x: -0.1, y: 1.35, z: 0.9, az: -24, el: 34, frame: fit(6, 3.9), fov: 24, sx: 0.25, sy: 0.02 },
    aboutOut: { x: 0.1, y: 1.1, z: 0.6, az: 2, el: 44, frame: fit(7, 4.6), fov: 24, sx: 0.22, sy: 0.02 },
    top: { x: 0, y: 0, z: -0.1, az: 0, el: 78, frame: fit(10.4, 5.5), fov: 17, sx: 0, sy: 0.03 },
    contact: { x: 0.2, y: 0.35, z: 0, az: 27, el: 13, frame: fit(13, 7.6), fov: 27, sx: -0.25, sy: 0.01 },
  } : {
    hero: { x: 0, y: 0.5, z: 0.1, az: 36, el: 9, frame: fit(phone ? 6.6 : 7.6, 6.4), fov: 27, sx: 0, sy: 0 },
    about: { x: 0, y: 1.4, z: 0.9, az: -18, el: 36, frame: fit(4.4, 5), fov: 24, sx: 0, sy: -0.24 },
    aboutOut: { x: 0.1, y: 1.2, z: 0.6, az: 30, el: 46, frame: fit(5.4, 6), fov: 24, sx: 0, sy: -0.2 },
    top: { x: 0, y: 0, z: -0.1, az: 90, el: 78, frame: fit(5.2, 10.4), fov: 17, sx: 0, sy: 0.02 },
    contact: { x: 0, y: 0.5, z: 0, az: 30, el: 13, frame: fit(phone ? 7 : 7.6, 6), fov: 27, sx: 0, sy: -0.24 },
  };
  beats = [[0, P.hero], [top(about) + V * 0.15, P.about], [end(about) - V * 0.95, P.aboutOut], [at.over + V * 0.7, P.top], [at.overEnd, P.top]];
  turns = [[0, -420], [at.over + V * 0.7, -215], [at.overEnd, -175]];
  for (const s of stops) {
    const c = CYL[s.n - 1], pose = { x: c.side * 1.5, y: 0, z: c.z, az: 0, el: 80, frame: fit(wide ? 3.5 : 2.7, 2.1), fov: 15, sx: 0, sy: 0 };
    Object.assign(s, { c, b0: top(s.bore), b1: end(s.bore) - V, x0: top(s.exit) - V * 0.3, x1: end(s.exit) - V });
    s.spark = lerp(s.b0, s.b1, 0.5); s.full = s.b1 - V * 0.05;
    beats.push([s.b0 + V * 0.1, pose], [s.x1, pose]);
    turns.push([s.b0, 120 * s.k - 95], [s.spark, 120 * s.k], [s.b1, 120 * s.k + 10], [s.x0, 120 * s.k + 10], [s.x1 + V * 0.5, 120 * s.k + 25]);
  }
  beats.push([Math.min(at.contact + V * 0.5, at.bottom - 1), P.contact], [1e9, P.contact]);
  turns.push([1e9, 625]);
}

function between(list, y, mix) {
  const i = Math.max(1, list.findIndex(([at]) => at > y)), [y0, a] = list[i - 1], [y1, b] = list[i];
  return mix(a, b, inv(y0, y1, y));
}
const poseAt = (y) => between(beats, y, (a, b, t) => {
  const p = {}; t = t * t * (3 - 2 * t);
  for (const k in a) p[k] = k === 'frame' || k === 'fov' ? a[k] * (b[k] / a[k]) ** t : lerp(a[k], b[k], t);
  return p;
});
const crankAt = (y) => between(turns, y, lerp);

const spot = new THREE.Vector3();
const onScreen = (x, y, z) => { spot.set(x, y, z).project(camera); return [(spot.x * 0.5 + 0.5) * W, (0.5 - spot.y * 0.5) * H]; };

// ---- One frame
let y = scrollY, was = 0, crank = 0, idle = 0, grip = 0, last = 0, tick = 0, running = false, intro = 0, warm = -1, still = 0, jump = null, strike = 0, on, noted = '';
const mouse = { x: 0, y: 0, tx: 0, ty: 0 }, glance = { c: null, want: 0, now: 0 };

function frame(now) {
  if (!running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016), time = now / 1000;
  last = now; tick++;
  quality.tick(dt);
  follow(dt);
  intro = Math.min(1, intro + dt / 2.1);
  mouse.x = damp(mouse.x, mouse.tx, 4, dt); mouse.y = damp(mouse.y, mouse.ty, 4, dt);

  // At the top a starter turns the engine slowly. In between it follows the page, and once all six
  // cylinders have fired it runs on its own.
  const done = y > stops[5].x1, want = crankAt(y), starter = 44 * smooth(0.6, 1, intro) * (1 - smooth(V * 0.1, V * 0.9, y));
  idle = damp(idle, done ? 1 : 0, done ? 1.2 : 4, dt);
  const own = starter + idle * (700 + 2300 * extras.revs);
  grip = own > 1 ? damp(grip, 0, 6, dt) : damp(grip, 14, 1.5, dt);
  crank += want - was + own * dt; was = want;
  crank = damp(crank, want + 720 * Math.round((crank - want) / 720), grip, dt);

  // Which cylinder are we at, and how wide is the hole into its scene?
  const s = stops.findLast((q) => y > q.b0 - V * 0.6) ?? null;
  let r = 0, smoke = 0, t = 0;
  if (s) {
    if (y < s.x0) r = inv(lerp(s.spark, s.full, 0.16), s.full, y) ** 1.6 * way; // the cylinder burns first else { r = (1 - inv(s.x0, s.x1, y)) ** 1.5 * way; smoke = 1; }
    t = inv(s.b1 - V * 0.1, s.x0 + V * 0.1, jump ? scrollY : y);
    if (r >= way * 0.985) r = Infinity;
    if (y < s.spark) s.lit = false; else if (!s.lit) { s.lit = true; if (y < s.full) strike = 1; }
  }
  strike = Math.max(0, strike - dt / 0.5);
  ahead(now);
  if (r > 0 && !s.scene) r = 0;

  const pose = poseAt(y), full = r === Infinity;
  if (!full) drawEngine(pose, s, time, r, dt);
  if (r > 0) drawScene(s, t, time, dt, r, smoke);
  extras.update(dt, full ? { made: s.scene, t } : null, idle);
  words(s, r);
}

// `y` trails the scroll position a little. After a jump into a project it starts just before the
// spark, so that the cylinder still fires, and it waits there until the scene has been loaded.
function follow(dt) {
  const q = stops.find((q) => scrollY > q.spark && scrollY < q.x0) ?? null;
  if (jump !== q) jump = null;
  if (!jump && Math.abs(scrollY - y) > V * 2.5) { jump = q; y = q ? q.spark - V * 0.12 : scrollY; }
  else if (q && !q.scene && !q.failed && y > q.spark) jump = q;
  if (!jump) { y = damp(y, scrollY, 10, dt); return; }
  y = Math.min(y + V * 0.6 * dt, jump.scene || jump.failed ? jump.full : jump.spark + V * 0.05);
  if (y >= Math.min(jump.full, scrollY)) { y = scrollY; jump = null; }
}

// Scenes are built before they are needed: at the latest three windows ahead, and on computers
// earlier, whenever the page stands still for a moment.
function ahead(now) {
  if (scrollY !== still) { still = scrollY; ahead.since = now; }
  const near = stops.find((q) => !q.loading && y > q.b0 - V * 3 && y < q.x1 + V);
  if (near) near.loading = prepare(near);
  else if (!coarse.matches && intro === 1 && now - (ahead.since ?? 0) > 400 && !stops.some((q) => q.loading && !q.scene && !q.failed)) {
    const next = stops.find((q) => !q.loading && q.b0 > y) ?? stops.find((q) => !q.loading);
    if (next) next.loading = prepare(next);
  }
}
async function prepare(q) {
  try {
    const made = await (await SCENES[q.id]()).default({ renderer, env: home.environment }), { scene, camera: eye } = made;
    shoot(eye, W, H, wide, made.update({ t: 0, time: 0, dt: 0.016, mouse, wide, open: 0, spin: 0 }).shot);
    // Shaders differ between the off-screen picture and the window, so both are compiled now.
    renderer.setRenderTarget(flame.target); const off = renderer.compileAsync(scene, eye);
    renderer.setRenderTarget(null); await Promise.all([off, renderer.compileAsync(scene, eye)]);
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(flame.target); renderer.render(scene, eye); renderer.setRenderTarget(null);
    q.scene = made;
  } catch (e) { q.failed = true; console.error(q.id, e); }
}

const COOL = new THREE.Color('#e6f1ff'), WARM = new THREE.Color('#ffd9a6'), gas = { grow: 0, arc: 0, ash: 0, fade: 1 };
function drawEngine(p, s, time, r, dt) {
  const back = stops[5], loose = 1 - smooth(at.over, at.over + V, y) + smooth(back.x1, at.contact, y), shake = extras.revs ** 2 * idle * 0.012;
  p.az += (mouse.x * 3 + Math.sin(time * 0.23) * 2) * loose; p.el += mouse.y * 1.6 * loose;
  p.x += Math.sin(time * 71) * shake; p.y += Math.sin(time * 83) * shake;
  if (s && r > 0) { const k = Math.min(1, r); p.frame *= lerp(1, 0.6, k); p.x = lerp(p.x, s.c.side * 1.95, k); }
  // The light starts out cool and gets a little warmer with every cylinder.
  const heat = smooth(0, at.contact, y);
  if (Math.abs(heat - warm) > 0.004) { warm = heat; html.style.setProperty('--warm', heat.toFixed(3)); studio.key.color.lerpColors(COOL, WARM, heat); studio.key.intensity = lerp(2.3, 2.9, heat); }
  // Slicing: a plane sinks through the whole engine and leaves the opened one below it.
  const cut = smooth(at.over + V * 0.1, at.over + V * 0.7, y) - smooth(back.x1 + V * 0.1, back.x1 + V * 0.8, y), open = smooth(at.over - V * 0.55, at.over + V * 0.3, y) - smooth(back.x1 + V * 0.5, back.x1 + V * 1.2, y);
  slice.constant = lerp(4.6, 0, cut);
  // While parts are in the air their shadows would only confuse.
  studio.floor.material.opacity = 0.42 * (1 - smooth(at.over - V * 0.6, at.over - V * 0.1, y) + smooth(at.over + V * 0.72, at.over + V * 1.05, y) - smooth(back.x1, back.x1 + V * 0.15, y) + smooth(back.x1 + V, back.x1 + V * 1.4, y));
  engine.root.visible = cut < 0.999; section.root.visible = cut > 0.001;
  if (engine.root.visible) {
    engine.assemble(intro, open); engine.turn(crank - 360, crank * 1.6);
    engine.root.rotation.z = damp(engine.root.rotation.z, extras.held ? -0.02 : 0, 7, dt) + idle * 0.0012 * Math.sin(time * 57);
    engine.materials.pipe.emissiveIntensity = 0.8 * extras.revs ** 2;
  }
  if (section.root.visible) {
    section.turn(crank);
    glance.now = damp(glance.now, s ? 0 : glance.want, 5, dt);
    if (s) Object.assign(gas, { grow: inv(s.spark, lerp(s.spark, s.full, 0.55), y), arc: Math.max(Math.sqrt(strike), 0.5 * smooth(s.spark - V * 0.1, s.spark, y) * (y < s.spark) * (Math.sin(time * 47) * Math.sin(time * 31) > 0.2)), ash: smooth(s.x0, lerp(s.x0, s.x1, 0.8), y), fade: 1 - smooth(s.x1, s.x1 + V * 0.6, y) });
    else Object.assign(gas, { grow: glance.now, arc: 0, ash: 0, fade: 1 });
    section.burn(s ? s.c : glance.c ?? CYL[0], crank, gas, time);
  }
  look(camera, W, H, p);
  if (tick % 3 === 0 || intro < 1) renderer.shadowMap.needsUpdate = true;
  renderer.render(home, camera);
}

function drawScene(s, t, time, dt, r, smoke) {
  const full = r === Infinity, { scene, camera: eye, update } = s.scene, { shot, note = '' } = update({ t, time, dt, mouse, wide, open: full ? 1 : r / way, spin: extras.spin });
  shoot(eye, W, H, wide, shot);
  if (quality.ratio > 0.8 || tick % 2 === 0) renderer.shadowMap.needsUpdate = true;
  if (full) renderer.render(scene, eye);
  else {
    renderer.setRenderTarget(flame.target); renderer.render(scene, eye); renderer.setRenderTarget(null);
    const [x, yy] = onScreen(s.c.side * 2.15, 0, s.c.z), k = Math.min(1, (r / way) * 1.25);
    flame.draw(renderer, { x: lerp(x, W / 2, k), y: lerp(yy, H / 2, k), r, w: W, h: H, time, smoke });
  }
  s.note = note;
}

// ---- Everything on the page that follows the engine
function words(s, r) {
  if (y < V * 1.1 && (tick % 2 === 0 || intro < 1)) name.breathe((i) => 19 * Math.cos((crank - i * 120) * RAD) * smooth(0.4, 1, intro));
  const show = smooth(at.over + V * 0.55, at.over + V * 0.8, y) * (1 - smooth(at.overEnd, at.overEnd + V * 0.4, y));
  for (const el of labels) {
    el.style.opacity = show.toFixed(2); el.style.visibility = show ? 'visible' : 'hidden';
    if (!show) continue;
    const c = CYL[el.dataset.n - 1], [x, yy] = onScreen(c.side * 3.45, 0, c.z);
    el.classList.toggle('left', c.side < 0);
    el.style.transform = wide ? `translate(${(x + (c.side < 0 ? -200 : 0)).toFixed(1)}px,${yy.toFixed(1)}px) translateY(-50%)` : `translate(${(x - 52).toFixed(1)}px,${yy.toFixed(1)}px)${c.side < 0 ? ' translateY(-100%)' : ''}`;
  }
  for (const q of stops) {
    const live = q === s && r < 0.1 && y > q.b0 - V * 0.3 && y < q.full, el = q.charge.el;
    if (q.live !== live) el.style.visibility = (q.live = live) ? 'visible' : 'hidden';
    if (live) {
      const [a, b] = section.chamber(q.c, crank), [x0, y0] = onScreen(a.x, a.y, a.z), [x1, y1] = onScreen(b.x, b.y, b.z), w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
      el.style.cssText = `visibility:visible;opacity:${smooth(q.b0 - V * 0.3, q.b0, y)};width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;transform:translate(${Math.min(x0, x1).toFixed(1)}px,${Math.min(y0, y1).toFixed(1)}px);`;
      q.charge.layout(w, h, 0.86, lerp(560, 880, inv(q.b0, q.spark, y)));
      q.charge.burn(inv(q.spark, lerp(q.spark, q.full, 0.2), y) * 1.4, q.c.side);
    }
    // At the end the six numbers light up in the order in which the running engine fires.
    q.link.classList.toggle('fired', y > q.spark && idle < 0.5);
    q.link.classList.toggle('firing', idle > 0.5 && (((crank - q.c.at) % 720) + 720) % 720 < 115);
  }
  const now = s && y > s.spark && y < s.x1 ? s : null;
  if (on !== now) { on?.link.removeAttribute('aria-current'); now?.link.setAttribute('aria-current', 'true'); on = now; }
  map.classList.toggle('on', y > at.overEnd);
  const note = r === Infinity ? s.note : '';
  if (note !== noted) { if (note) caption.textContent = note; caption.classList.toggle('on', !!note); noted = note; }
}

function play() { if (running || html.classList.contains('flat')) return; running = true; last = 0; requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else play(); });
canvas.addEventListener('webglcontextlost', () => { running = false; html.classList.add('flat'); });
// Pointing at a name in the opened engine lights that cylinder.
for (const el of labels) {
  const c = () => CYL?.[el.dataset.n - 1];
  for (const type of ['pointerenter', 'focus']) el.addEventListener(type, () => { glance.c = c(); glance.now = 0; glance.want = 0.8; });
  for (const type of ['pointerleave', 'blur']) el.addEventListener(type, () => { if (glance.c === c()) glance.want = 0; });
}
if (!coarse.matches) addEventListener('pointermove', (e) => { mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });
reduced.addEventListener('change', () => location.reload());

// ---- Start. The words are on the page already; the engine follows when it is ready.
async function start() {
  if (reduced.matches) { html.classList.add('flat'); return; }
  try {
    const [{ buildEngine }, sec, { light }, { Flame }] = await Promise.all([import('./engine.js'), import('./section.js'), import('./studio.js'), import('./flame.js'), Promise.race([document.fonts.load('800 100px Anybody', 'VINCENT').catch(() => {}), new Promise((go) => setTimeout(go, 3000))])]);
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.localClippingEnabled = true;
    home = new THREE.Scene(); camera = new THREE.PerspectiveCamera(26, 1, 1, 120);
    engine = buildEngine(); slice = new THREE.Plane(new THREE.Vector3(0, -1, 0), 4.6);
    for (const m of Object.values(engine.materials)) m.clippingPlanes = [slice];
    CYL = sec.CYL; section = sec.buildSection(); flame = new Flame();
    studio = light(renderer, home); extras = new Extras(() => [W, H]);
    home.add(engine.root, section.root);
  } catch (e) { console.warn('No 3D here, so the page shows its plain version.', e); html.classList.add('flat'); return; }
  measure([...name.strings, ...stops.flatMap((s) => s.charge.words.map((w) => w.text))]);
  layout();
  const size = () => { renderer.setSize(W, H, false); const p = renderer.getPixelRatio(); flame.resize(Math.round(W * p * 0.8), Math.round(H * p * 0.8)); };
  quality = new Quality((ratio) => { renderer.setPixelRatio(ratio); size(); });
  let seen = `${W}x${H}`;
  const again = () => { layout(); if (seen !== `${W}x${H}`) { seen = `${W}x${H}`; size(); } };
  addEventListener('resize', again);
  new ResizeObserver(again).observe(document.body);
  crank = was = crankAt(scrollY);
  play();
}
start();
