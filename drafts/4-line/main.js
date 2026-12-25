// Runs the line: scroll position in, camera, car and machines out.
import * as THREE from 'three';
import { View } from './view.js';
import { C, clock } from './toy.js';
import { Floor } from './floor.js';
import { Line, DECK, pallet } from './line.js';
import { Fleet } from './robot.js';
import { Crowd, Traffic, Steam, Sparks, Lamps, loadPhotos } from './life.js';
import { Car, SETS, paintJob } from './car.js';
import { openCase, caseEvents, narrow, STOPS } from './page.js';
import { Quality, clamp, lerp, smooth, damp, reduced } from './shared/kit.js';
import { hero } from './stations/hero.js';
import { title } from './stations/title.js';
import { corner } from './stations/corner.js';
import { press } from './stations/press.js';
import { scrub } from './stations/scrub.js';
import { tunnel } from './stations/tunnel.js';
import { layout } from './stations/layout.js';
import { yard } from './stations/yard.js';
import { jar } from './stations/jar.js';

const root = document.documentElement;
const PLACES = { hero: 0, corner: 46, title: 74, press: 104, scrub: 144, tunnel: 184, layout: 230, yard: 282 };

function start() {
  const canvas = document.getElementById('stage'), view = new View(canvas), { scene } = view;
  const floor = new Floor(scene), still = reduced.matches;
  const ctx = {
    view, scene, floor, still, places: PLACES,
    line: new Line(scene, floor, PLACES.hero - 21, PLACES.yard - 6),
    fleet: new Fleet(scene), crowd: new Crowd(scene), traffic: new Traffic(scene), steam: new Steam(scene), sparks: new Sparks(scene), lamps: new Lamps(scene),
    pointer: { px: innerWidth * 0.62, py: innerHeight * 0.62, x: 0, z: 0, moved: false, nx: 0, ny: 0 },
    aspect: () => innerWidth / innerHeight,
    car: new Car(), pallet: pallet(), jar: jar(),
  };
  scene.add(ctx.pallet, ctx.car.group, ctx.jar.group);

  const stops = [
    [hero, 'top', PLACES.hero], [corner, 'about', PLACES.corner], [title, 'projects', PLACES.title], [press, 'injection-moulding', PLACES.press], [scrub, 'scrubbing-tool', PLACES.scrub],
    [tunnel, 'formula-sae', PLACES.tunnel], [layout, 'ingenics', PLACES.layout], [yard, 'contact', PLACES.yard],
  ].map(([make, id, x]) => ({ ...make(ctx, x), id, x, el: document.getElementById(id) }));
  floor.finish(); ctx.lamps.finish();

  // Every visitor gets a different car.
  const paint = (seed) => {
    paintJob.last.value = paintJob.seed.value; paintJob.seed.value = seed; paintJob.wipe.value = still ? 9 : -2.2;
    const set = SETS[Math.floor(seed) % SETS.length], css = `linear-gradient(100deg, ${set[0]}, ${set[1]} 38%, ${set[3]} 62%, ${set[2]})`;
    root.style.setProperty('--swatch', css);
  };
  const first = new URLSearchParams(location.search).get('colours'); // ?colours=3 repeats a car
  paint(first ? +first : Math.random() * SETS.length * 12); paintJob.last.value = paintJob.seed.value;
  const button = document.querySelector('.recolour');
  button.addEventListener('click', () => {
    let s; do s = Math.random() * SETS.length * 12; while (Math.floor(s) % SETS.length === Math.floor(paintJob.seed.value) % SETS.length);
    paint(s); button.classList.remove('spun'); void button.offsetWidth; button.classList.add('spun'); dirty = true;
  });

  // Sizes and offsets are read only when the page changes shape.
  let W = 1, H = 1, ratio = 1, room = 1, dirty = true, header = 64;
  const free = (s) => {
    const p = s.el.querySelector('.panel');
    if (s.wholeWindow?.()) return { x: 0, y: header * 0.6, w: W, h: H - header * 0.6 - (narrow.matches ? Math.min(p.offsetHeight, H * 0.36) - 20 : 0) };
    if (narrow.matches) { const h = s.id === 'about' ? H * 0.52 - header : clamp(H - header - p.offsetHeight + 46, H * 0.36, H * 0.62); return { x: 0, y: header, w: W, h }; }
    const left = p.offsetLeft + p.offsetWidth; return { x: left, y: header * 0.7, w: W - left, h: H - header * 0.7 };
  };
  const measure = () => {
    W = innerWidth; H = innerHeight; header = narrow.matches ? 54 : 64;
    view.resize(W, H, ratio); room = root.scrollHeight - H;
    // on a narrow window the text covers the lower part, so only a thin strip at the top goes soft
    view.lens.uniforms.top.value = narrow.matches ? 0.12 : 0.26; view.lens.uniforms.bottom.value = narrow.matches ? 0.02 : 0.2;
    stops.forEach((s) => s.relayout?.());
    stops.forEach((s, i) => {
      const top = s.el.offsetTop, tall = s.el.offsetHeight, slack = H * 0.1;
      s.a = i ? Math.max(0, top - slack) : 0; s.b = i === stops.length - 1 ? room : Math.max(s.a + 1, top + tall - H + slack);
      s.free = free(s); dirty = true;
    });
  };
  const quality = new Quality((r) => { ratio = r; view.soft = r > 0.8; view.resize(innerWidth, innerHeight, r); dirty = true; }, { max: Math.min(devicePixelRatio, 1.6), min: 0.62 });
  measure(); new ResizeObserver(measure).observe(document.querySelector('main')); addEventListener('resize', measure);

  // From a scroll position to a place on the line.
  const locate = (y) => {
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      if (y <= s.b || i === stops.length - 1) {
        if (y >= s.a) return { i, j: i, k: 0, p: clamp((y - s.a) / (s.b - s.a)) };
        const q = stops[i - 1], t = clamp((y - q.b) / (s.a - q.b)); return { i: i - 1, j: i, k: t * t * t * (t * (6 * t - 15) + 10), p: 1 };
      }
    }
  };
  // What the camera does at a stop, in window pixels and floor units.
  const framing = (s, p, t) => {
    const o = s.pose(p, t), f = s.free, units = Math.max(o.w / f.w, o.h / f.h);
    return { x: s.x + o.x, y: o.y || 0, z: o.z, az: o.az, pitch: o.pitch, units, cx: f.x + f.w * (o.sx ?? 0.5), cy: f.y + f.h * (o.sy ?? 0.5) };
  };
  const mix = (a, b, k) => { const o = {}; for (const n in a) o[n] = lerp(a[n], b[n], k); o.units *= 1 + 0.1 * Math.sin(k * Math.PI); return o; };

  // Pointer: a place on the floor for the arm, and a slight lean of the whole view.
  const P = ctx.pointer, hit = new THREE.Vector3(); let quiet = 99, downAt = null;
  addEventListener('pointermove', (e) => { P.px = e.clientX; P.py = e.clientY; if (e.pointerType !== 'touch') quiet = 0; }, { passive: true });
  addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; }, { passive: true });
  addEventListener('click', (e) => {
    if (e.target.closest?.('a, button, dialog, input') || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 12 || String(getSelection())) return;
    P.px = e.clientX; P.py = e.clientY; view.floorAt(P.px, P.py, 0, hit); stops[here.k > 0.5 ? here.j : here.i].press?.(hit.x, hit.z, e); dirty = true;
  });

  // Case studies: push in while the shutter falls, rest while it is down.
  let push = 0, pushTo = 0, covered = false;
  caseEvents.addEventListener('case', ({ detail: { type, id } }) => {
    if (type === 'open') pushTo = 1;
    if (type === 'shut') covered = true;
    if (type === 'closing') { covered = false; pushTo = 0; dirty = true; }
    if (type === 'swap') { const s = stops.find((q) => q.id === id); scrollTo({ top: s.el.offsetTop + 4, behavior: 'instant' }); cur = scrollY; push = 1; }
  });

  // Plan of the line, bottom right.
  const marks = [...document.querySelectorAll('[data-stop]')], at = STOPS.map(([id]) => stops.findIndex((s) => s.id === id));
  const marker = document.querySelector('.plan'), heads = [...document.querySelectorAll('.bar nav a')];
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]'), s = a && stops.find((q) => `#${q.id}` === a.getAttribute('href')); if (!s) return;
    e.preventDefault(); scrollTo({ top: s.id === 'top' ? 0 : s.el.offsetTop + H * 0.02, behavior: still ? 'instant' : 'smooth' }); history.replaceState(null, '', `#${s.id}`);
    const h = s.el.querySelector('h1, h2'); h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true });
  });
  let shown = -1;
  const mark = (w) => {
    const u = w.i + w.k, far = w.k > 0.5 ? w.j : w.i; let g = 0;
    while (g < at.length - 2 && at[g + 1] <= u) g++;
    const f = clamp((u - at[g]) / (at[g + 1] - at[g])); marker.style.setProperty('--at', `${((g + f) * marks[0].parentNode.offsetWidth).toFixed(1)}px`);
    if (far === shown) return; shown = far;
    marks.forEach((m) => (m.dataset.stop === stops[far].id ? m.setAttribute('aria-current', 'step') : m.removeAttribute('aria-current')));
    const area = far === 0 ? '' : far === 1 ? '#about' : far === stops.length - 1 ? '#contact' : '#projects';
    heads.forEach((h) => (h.getAttribute('href') === area ? h.setAttribute('aria-current', 'true') : h.removeAttribute('aria-current')));
  };

  let cur = scrollY, last = 0, t = 0, was = null, here = locate(cur), intro = still ? 1 : 0;
  const state = {}, patch = document.querySelector('.clear'); let cleared = -1;
  ctx.state = state;

  const frame = (now) => {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000; last = now;
    if (covered || document.hidden) return;
    const dt = clamp(raw, 0.001, 0.05); if (!still) quality.tick(raw);
    if (still && !dirty && Math.abs(scrollY - cur) < 0.5) return;
    t += still ? 0 : dt; clock.value = t; quiet += dt; dirty = false;
    cur = still ? scrollY : Math.abs(scrollY - cur) < 0.3 ? scrollY : damp(cur, scrollY, 6.5, dt);
    const w = here = locate(cur), A = stops[w.i], B = stops[w.j];
    intro = Math.min(1, intro + dt / 2.6);
    push = still ? 0 : damp(push, pushTo, pushTo ? 5 : 3.2, dt);

    // Camera
    const pa = framing(A, w.k ? 1 : w.p, t), o = w.k ? mix(pa, framing(B, 0, t), w.k) : pa;
    P.nx = damp(P.nx, P.px / W * 2 - 1, 2.5, dt); P.ny = damp(P.ny, P.py / H * 2 - 1, 2.5, dt);
    if (!still) { o.az += P.nx * -0.018 + Math.sin(t * 0.21) * 0.006; o.pitch += P.ny * -0.014 + Math.sin(t * 0.17 + 1) * 0.005; o.units *= 1 - 0.34 * push; const e = 1 - intro; o.units *= 1 + 0.16 * e * e * e; }
    view.aim(o); floor.follow(view.mid.x, view.mid.z, view.reach);
    if (quiet < 0.2 || !P.set) { view.floorAt(P.px, P.py, 0, hit); P.x = hit.x; P.z = hit.z; P.set = true; } P.moved = quiet < 0.1;

    // The carrier and what stands on it
    const u = w.k ? lerp(A.x + A.carAt(1), B.x + B.carAt(0), w.k) : A.x + A.carAt(w.p), step = was === null ? 0 : u - was; was = u;
    ctx.line.turn(step + (still ? 0 : 1.15 * dt));
    Object.assign(state, { jar: 1, body: 0, wheels: 0, engine: 0, cover: 0, flap: 0, helmet: 0, lamps: 0, free: false, x: u, lift: 0, index: w.i, travel: w.k });
    ctx.car.home(); ctx.car.group.position.set(u, DECK + ctx.pallet.userData.top, 0); ctx.car.group.rotation.set(0, 0, 0); ctx.pallet.position.set(u, DECK, 0); ctx.pallet.visible = true;
    for (const c of ctx.car.wheels) c.rotation.set(0, 0, 0);
    ctx.jar.group.position.copy(ctx.car.group.position); ctx.jar.level(1); ctx.car.skin.userData.uniforms.melt.value = 0;
    stops.forEach((s, i) => {
      const p = i < w.i || (i === w.i && w.k) ? 1 : i === w.i ? w.p : 0, near = Math.abs(s.x - view.mid.x) < s.half + view.wide;
      if (s.group.visible !== near) s.group.visible = near;
      s.stage?.(p); if (near) s.update(p, t, dt, i === w.i || i === w.j);
    });
    ctx.car.show(state); ctx.jar.group.visible = !!state.jar;
    if (paintJob.wipe.value < 3) paintJob.wipe.value = paintJob.wipe.value + dt * 3.4;

    const x = view.mid.x, wide = view.wide + 5;
    ctx.line.follow(x, wide); ctx.fleet.draw(x, wide + 6); ctx.crowd.draw(x, wide, t); ctx.traffic.draw(x, wide, t); ctx.steam.draw(dt); ctx.sparks.draw(dt);
    loadPhotos(x, wide + 30);
    view.draw(); mark(w);
    // clean floor behind the text wherever there is a text column
    const text = (s) => (s.wholeWindow?.() ? 0 : 1), k = Math.round(lerp(text(A), text(B), w.k) * 50) / 50; if (k !== cleared) patch.style.opacity = cleared = k;
  };
  requestAnimationFrame((n) => { last = n; frame(n); root.classList.add('running'); });
  window.__line = { view, stops, ctx, fix: (r = 1) => { quality.tick = () => {}; quality.apply((quality.ratio = r)); }, info: () => ({ calls: view.renderer.info.render.calls, triangles: view.renderer.info.render.triangles, ratio }) };
}

Promise.race([Promise.all(['800 100px "Big Shoulders Stencil"', '800 40px "Big Shoulders"', '600 20px Barlow'].map((f) => document.fonts.load(f))), new Promise((k) => setTimeout(k, 3000))])
  .catch(() => {}).then(() => { try { start(); } catch (e) { console.warn('The 3D line could not start, showing the plain page.', e); root.classList.add('flat'); } });
