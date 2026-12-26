// Scrolling is the crankshaft. The position on the page decides where the crank stands, which
// cylinder the camera is at, which project scene is open and how far its animation has run.
import * as THREE from 'three';
import { buildPage, order } from './page.js';
import { Charge, Name, measure } from './type.js';
import { clamp, lerp, inv, smooth, damp, reduced, coarse, Quality } from './kit.js';
import { look, shoot } from './view.js';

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
const name = new Name(nameEl), labels = $$('.cyl');
const stops = order.map(({ n, project }, k) => ({ n, k, id: project.id, bore: $$('.bore')[k], text: document.getElementById(project.id), exit: $$('.exit')[k], charge: new Charge($$('.charge')[k]), link: $(`.map [data-n="${n}"]`) }));

let W, H, V, wide, at, beats, turns, engine, section, CYL, home, camera, renderer, flame, slice, quality, floor;

// ---- Where everything happens on the page, read once per window size
function layout() {
  W = html.clientWidth; H = canvas.clientHeight || innerHeight; V = innerHeight; wide = W >= 900;
  const top = (el) => el.getBoundingClientRect().top + scrollY, end = (el) => top(el) + el.offsetHeight, phone = W < 560;
  const pad = parseFloat(getComputedStyle($('.tagline')).left) || 20;
  name.fit(W - pad * 2, H * (wide ? 0.205 : 0.15), 820);
  if (!section) return;
  const about = $('.about'), contact = $('.contact'), fit = (w, h) => Math.max(h, (w * H) / W);
  at = { over: top(overview), overEnd: end(overview) - V, contact: top(contact), bottom: html.scrollHeight - V };
  const P = wide ? {
    hero: { x: 0, y: 0.5, z: 0.1, az: 33, el: 7, frame: fit(9.2, 6.9), fov: 27, sx: 0.015, sy: 0.02 },
    about: { x: -0.1, y: 1.35, z: 0.9, az: -24, el: 34, frame: fit(6, 3.9), fov: 24, sx: 0.25, sy: 0.02 },
    aboutOut: { x: 0.1, y: 1.1, z: 0.6, az: 2, el: 44, frame: fit(7, 4.6), fov: 24, sx: 0.22, sy: 0.02 },
    top: { x: 0, y: 0, z: -0.1, az: 0, el: 78, frame: fit(10.4, 5.5), fov: 17, sx: 0, sy: 0.03 },
    contact: { x: 0.35, y: 0.5, z: 0, az: 24, el: 12, frame: fit(10.4, 6.5), fov: 27, sx: -0.255, sy: 0 },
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
let y = scrollY, crank = -420, idle = 0, last = 0, tick = 0, running = false, intro = 0, on, noted = '';
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

function frame(now) {
  if (!running) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016), time = now / 1000;
  last = now; tick++;
  quality.tick(dt);
  y = Math.abs(scrollY - y) > V * 2.5 ? scrollY : damp(y, scrollY, 10, dt);
  intro = Math.min(1, intro + dt / 2.1);
  mouse.x = damp(mouse.x, mouse.tx, 4, dt); mouse.y = damp(mouse.y, mouse.ty, 4, dt);

  // The crank follows the page. Once all six have fired the engine runs on its own.
  const end = stops[5], want = crankAt(y);
  if (y > end.x1) { idle = damp(idle, 1, 1.2, dt); crank += idle * 700 * dt; }
  else { idle = 0; crank = damp(crank, want + 720 * Math.round((crank - want) / 720), 14, dt); }

  // Which cylinder are we at, and how wide is the hole into its scene?
  const s = stops.findLast((q) => y > q.b0 - V * 0.6) ?? null;
  let r = 0, smoke = 0, t = 0;
  if (s) {
    const way = 1.35 * Math.hypot(1, W / H);
    if (y < s.x0) r = inv(s.spark, s.full, y) ** 1.7 * way; else { r = (1 - inv(s.x0, s.x1, y)) ** 1.5 * way; smoke = 1; }
    t = inv(s.b1 - V * 0.1, s.x0 + V * 0.1, y);
    const covered = r >= way * 0.985;
    if (covered) r = Infinity;
  }
  for (const q of stops) if (!q.loading && y > q.b0 - V * 3 && y < q.x1 + V) q.loading = SCENES[q.id]().then(async (m) => { q.scene = await m.default({ renderer, env: home.environment }); }).catch((e) => console.error(q.id, e));
  if (r === Infinity && !s.scene) r = 0;

  const pose = poseAt(y);
  if (r !== Infinity) drawEngine(pose, s, time, r, dt);
  if (r > 0 && s?.scene) drawScene(s, t, time, dt, r, smoke);
  words(s, r, time);
}

function drawEngine(p, s, time, r) {
  const back = stops[5], loose = 1 - smooth(at.over, at.over + V, y) + smooth(back.x1, at.contact, y);
  p.az += mouse.x * 3 * loose; p.el += mouse.y * 1.6 * loose;
  if (s && r > 0) { const k = Math.min(1, r); p.frame *= lerp(1, 0.6, k); p.x = lerp(p.x, s.c.side * 1.95, k); }
  // Slicing: a plane sinks through the whole engine and leaves the opened one below it.
  const cut = smooth(at.over + V * 0.1, at.over + V * 0.7, y) - smooth(back.x1 + V * 0.1, back.x1 + V * 0.8, y), open = smooth(at.over - V * 0.55, at.over + V * 0.3, y) - smooth(back.x1 + V * 0.5, back.x1 + V * 1.2, y);
  slice.constant = lerp(4.6, 0, cut);
  // While parts are in the air their shadows would only confuse.
  floor.material.opacity = 0.42 * (1 - smooth(at.over - V * 0.6, at.over - V * 0.1, y) + smooth(at.over + V * 0.72, at.over + V * 1.05, y) - smooth(back.x1, back.x1 + V * 0.15, y) + smooth(back.x1 + V, back.x1 + V * 1.4, y));
  engine.root.visible = cut < 0.999; section.root.visible = cut > 0.001;
  if (engine.root.visible) { engine.assemble(intro, open); engine.turn(crank - 360, crank * 1.6); }
  if (section.root.visible) {
    section.turn(crank);
    const heat = s ? smooth(s.spark - 4, s.spark + 6, y) * (1 - smooth(s.x1, s.x1 + V * 0.7, y)) : 0;
    section.burn(s ? s.c : CYL[0], crank, heat, time);
  }
  look(camera, W, H, p);
  if (tick % 3 === 0 || intro < 1) renderer.shadowMap.needsUpdate = true;
  renderer.render(home, camera);
}

function drawScene(s, t, time, dt, r, smoke) {
  const { scene, camera: eye, update } = s.scene, { shot, note = '' } = update({ t, time, dt, mouse, wide });
  shoot(eye, W, H, wide, shot);
  renderer.shadowMap.needsUpdate = true;
  if (r === Infinity) renderer.render(scene, eye);
  else {
    renderer.setRenderTarget(flame.target); renderer.render(scene, eye); renderer.setRenderTarget(null);
    const [x, yy] = onScreen(s.c.side * 2.15, 0, s.c.z);
    flame.draw(renderer, { x: lerp(x, W / 2, Math.min(1, r / 2)), y: lerp(yy, H / 2, Math.min(1, r / 2)), r, w: W, h: H, time, smoke });
  }
  s.note = r === Infinity ? note : '';
}

// ---- Everything on the page that follows the engine
function words(s, r) {
  if (y < V * 1.1 && tick % 2 === 0) name.breathe((i) => 19 * Math.cos(((crank - i * 120) * Math.PI) / 180) * smooth(0.4, 1, intro));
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
      el.style.cssText = `visibility:visible;opacity:${smooth(q.b0 - V * 0.3, q.b0, y)};width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;transform:translate(${Math.min(x0, x1).toFixed(1)}px,${Math.min(y0, y1).toFixed(1)}px);color:${y > q.spark ? '#3a0d02' : '#fff'}`;
      q.charge.layout(w, h, 0.86, lerp(560, 880, inv(q.b0, q.spark, y)));
    }
    q.link.classList.toggle('fired', y > q.spark);
  }
  const now = s && y > s.spark && y < s.x1 ? s : null;
  if (on !== now) { on?.link.removeAttribute('aria-current'); now?.link.setAttribute('aria-current', 'true'); on = now; }
  map.classList.toggle('on', y > at.overEnd && y < stops[5].x1 + V * 0.4);
  const note = now?.note ?? '';
  if (note !== noted) { if (note) caption.textContent = note; caption.classList.toggle('on', !!note); noted = note; }
}

function play() { if (running || html.classList.contains('flat')) return; running = true; last = 0; requestAnimationFrame(frame); }
document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else play(); });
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
    ({ floor } = light(renderer, home));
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
  crank = crankAt(scrollY);
  play();
}
start();
