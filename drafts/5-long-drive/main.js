// Scroll is the throttle: the page position becomes a distance along the road, and everything else follows from that.
import { clamp, damp, lerp, smooth, reduced, Quality, make } from './shared/kit.js';
import { buildPage } from './page.js';
import { PLACES } from './route.js';
import { rampSide } from './road.js';
import { U } from './palette.js';
import { tall } from './rig.js';
import { World } from './world.js';
import { Signs } from './signs.js';

const $ = (q) => document.querySelector(q), root = document.documentElement;
const projects = buildPage(), canvas = $('#scene'), hero = $('.hero'), cruise = $('#cruise');
const veil = make('div', { className: 'cut' });
document.body.append(veil);
const calm = reduced.matches;
root.classList.toggle('calm', calm);

// ---- where the car waits while each thing is read
const LEAD = 1722, FAR = { wide: 28, tall: 25 }, BACK = 12.5; // metres: the first gantry, camera to gantry, camera to car
const stops = [
  { el: hero },
  { el: $('#about'), slow: 0.055 },
  { el: $('#projects'), slow: 0.2 },
  ...projects.map((p, i) => ({ el: $(`#${p.id}`), exit: i, slow: 0.11 })),
  { el: $('#contact'), slow: 0.08 },
];

let world, signs, quality, keys = [], w = 0, h = 0;
let s = null, lane = 1.75, last = 0, raf = 0, rollIn = 0, flash = 0, still = -1, drawn = true, busy = false;

function plantSigns() {
  signs = new Signs(world);
  const flat = () => w / h < 1.05, away = () => (flat() ? FAR.tall : FAR.wide);
  signs.add({ el: $('.brown'), stop: 1, kind: 'post', wood: true, spread: 0.4, place: () => (flat() ? { x: w * 0.05, w: w * 0.9, y: 72, away: 13 } : { x: w * 0.055, w: Math.min(w * 0.45, h * 0.8), mid: h * 0.47, y: 40, away: 15 }) });
  signs.add({ el: $('.lead'), stop: 2, kind: 'gantry', place: () => { const wide = flat() ? w * 0.9 : Math.min(w * 0.62, h); return { x: (w - wide) / 2, w: wide, mid: h * 0.24, y: 66, away: 30 }; } });
  for (const p of projects) {
    const i = projects.indexOf(p), el = $(`#${p.id}`);
    const guide = signs.add({ el: el.querySelector('.guide'), stop: 3 + i, kind: 'gantry', wide: true, place: () => (flat() ? { x: w * 0.05, w: w * 0.9, y: 66, away: away() } : { x: w * 0.045, w: w * 0.545, mid: 76 + h * 0.21, y: 70, away: away() }) });
    signs.add({ el: el.querySelector('.board'), stop: 3 + i, kind: 'panel', place: () => {
      if (!flat()) { const wide = Math.min(w * 0.35, h * 0.56); return { x: w * 0.605, w: wide, mid: 76 + h * 0.21, y: 70, away: away() }; }
      const top = guide.top + guide.py + 12, wide = Math.min(w * 0.9, (h * 0.575 - top) * 1.6);
      return { x: (w - wide) / 2, w: wide, y: top, away: away() };
    } });
  }
  signs.add({ el: $('.blue'), stop: stops.length - 1, kind: 'post', spread: 0.4, place: () => (flat() ? { x: w * 0.05, w: w * 0.9, y: 72, away: 13 } : { x: w * 0.055, w: Math.min(w * 0.43, h * 0.74), mid: h * 0.46, y: 40, away: 15 }) });
}

function layout() {
  w = canvas.clientWidth; h = canvas.clientHeight;
  quality.max = Math.min(devicePixelRatio, 1.75);
  world.resize(w, h, quality.ratio);
  const t = tall(w / h), narrow = w / h < 1.05;
  stops.forEach((stop, i) => {
    stop.y = i ? stop.el.getBoundingClientRect().top + scrollY : 0;
    if (i === 0) stop.s = world.start;
    else if (stop.exit !== undefined) stop.s = PLACES.exits[stop.exit] - (narrow ? FAR.tall : FAR.wide) + BACK * lerp(1, 1.5, t);
    else stop.s = [0, 1332, LEAD - 30 + BACK * lerp(1, 1.5, t)][i] ?? PLACES.end;
  });
  // a fast stretch between two signs, a slow one while each is read
  keys = [[0, stops[0].s]];
  stops.slice(1).forEach((stop, i, all) => {
    keys.push([stop.y - 0.24 * h, stop.s - (i === all.length - 1 ? 9 : 5)]);
    keys.push([stop.y + (i === all.length - 1 ? 0 : 0.42 * h), stop.s + (i === all.length - 1 ? 0 : 2.4)]);
  });
  const d = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0]));
  keys.forEach((k, i) => { k[2] = i === 0 ? d[0] * 0.5 : i === keys.length - 1 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]); });
  for (const sign of signs.list) sign.s = stops[sign.stop].s;
  signs.layout(w, h);
  drawn = false;
}

function distance(y) {
  let i = 0;
  while (i < keys.length - 2 && y > keys[i + 1][0]) i++;
  const [y0, s0, m0] = keys[i], [y1, s1, m1] = keys[i + 1], span = y1 - y0, t = clamp((y - y0) / span), t2 = t * t, t3 = t2 * t;
  return s0 * (2 * t3 - 3 * t2 + 1) + m0 * span * (t3 - 2 * t2 + t) + s1 * (3 * t2 - 2 * t3) + m1 * span * (t3 - t2);
}

// ---- a film cut, for long jumps
async function cutTo(change) {
  if (busy) return; busy = true;
  await veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, fill: 'forwards', easing: 'ease-in' }).finished;
  change(); drawn = false; draw(0);
  await veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, fill: 'forwards', easing: 'ease-out' }).finished;
  busy = false;
}
function goTo(i) {
  const { y } = stops[i];
  if (calm || Math.abs(distance(y) - s) > 420) cutTo(() => { scrollTo({ top: y, behavior: 'instant' }); s = calm ? stops[i].s : Math.max(world.start, stops[i].s - 46); still = i; });
  else scrollTo({ top: y, behavior: 'smooth' });
}

// ---- every frame
function draw(dt) {
  world.frame(dt, { s: s - rollIn, lane, calm });
  signs.update(dt);
  const away = calm ? +(still !== 0) : smooth(0.06, 0.42, scrollY / h);
  hero.style.opacity = 1 - away; hero.style.visibility = away === 1 ? 'hidden' : 'visible';
}

function frame(now) {
  raf = 0;
  const gap = (now - last) / 1000, dt = clamp(gap, 0, 0.05); last = now;
  if (calm) {
    let i = stops.length - 1; while (i && scrollY < stops[i].y - h * 0.5) i--;
    if (still < 0) { still = i; s = stops[i].s; }
    if (i !== still && !busy) { const to = i; cutTo(() => { still = to; s = stops[to].s; }); }
    if (!drawn && !busy) { draw(0); drawn = true; }
    return run();
  }
  quality.tick(gap);
  if (cruise.ariaPressed === 'true') cruiseOn(dt);
  const want = distance(scrollY);
  if (Math.abs(want - s) > 800 && !busy) cutTo(() => { const to = distance(scrollY); s = to - Math.sign(to - s) * 40; });
  if (!busy || Math.abs(want - s) < 500) s = damp(s, want, 5, dt);
  rollIn = damp(rollIn, 0, 1.7, dt); if (rollIn < 0.01) rollIn = 0;
  flash = damp(flash, 0, 5, dt); U.uFlash.value = flash;
  draw(dt);
  run();
}
const covered = () => document.hidden || root.classList.contains('covered');
function run() { if (!raf && world && !covered()) raf = requestAnimationFrame(frame); }

// ---- cruise control
let cruiseY = 0;
function cruiseOn(dt) {
  let pace = 0.34;
  for (const stop of stops) if (stop.slow) pace = lerp(pace, stop.slow, smooth(0.5, 0.2, Math.abs(scrollY / h - stop.y / h - 0.08)));
  cruiseY += pace * h * dt;
  scrollTo({ top: cruiseY, behavior: 'instant' });
  if (cruiseY >= root.scrollHeight - innerHeight - 1) setCruise(false);
}
function setCruise(on) { cruise.ariaPressed = String(on); cruiseY = scrollY; }

// ---- case studies: the exit sign grows until it fills the window
const box = (el) => { const r = el.getBoundingClientRect(), W = root.clientWidth, H = innerHeight; return `inset(${clamp(r.top, 0, H - 40)}px ${clamp(W - r.right, 0, W - 40)}px ${clamp(H - r.bottom, 0, H - 40)}px ${clamp(r.left, 0, W - 40)}px round 16px)`; };
const FULL = 'inset(0px 0px 0px 0px round 0px)';

async function openCase(id, from) {
  const d = $(`#case-${id}`), i = projects.findIndex((p) => p.id === id);
  setCruise(false);
  const start = box(from);
  lane = rampSide(-6);
  d.showModal(); d.scrollTop = 0;
  if (!calm) {
    const t = { duration: 780, easing: 'cubic-bezier(.72,0,.18,1)' };
    d.querySelector('.rim').animate([{ transform: 'translateY(46px) scale(.94)' }, { transform: 'none' }], t);
    await d.animate([{ clipPath: start }, { clipPath: FULL }], t).finished.catch(() => {});
    for (const v of d.querySelectorAll('video')) v.play().catch(() => {});
  } else for (const v of d.querySelectorAll('video')) v.controls = true;
  if (!d.open) return;
  for (const other of document.querySelectorAll('dialog[open]')) if (other !== d) other.close();
  root.classList.add('covered');
  if (world && Math.abs(scrollY - stops[3 + i].y) > h * 0.5) { scrollTo({ top: stops[3 + i].y, behavior: 'instant' }); s = still = null; s = stops[3 + i].s; still = 3 + i; drawn = false; }
}

async function closeCase(d) {
  const id = d.id.slice(5), exit = $(`#${id}`);
  for (const v of d.querySelectorAll('video')) v.pause();
  root.classList.remove('covered'); lane = 1.75; last = performance.now(); run();
  if (world && !calm) { draw(0); await d.animate([{ clipPath: FULL }, { clipPath: box(exit.querySelector('.guide')) }], { duration: 620, easing: 'cubic-bezier(.6,0,.2,1)' }).finished.catch(() => {}); }
  d.close();
  exit.querySelector('.only').focus({ preventScroll: Boolean(world) });
}

addEventListener('click', (e) => {
  const open = e.target.closest('[data-open]'), next = e.target.closest('[data-next]'), back = e.target.closest('.back'), link = e.target.closest('a[href^="#"]');
  if (open) openCase(open.dataset.open, open.closest('.sign'));
  else if (next) openCase(next.dataset.next, next);
  else if (back) closeCase(back.closest('dialog'));
  else if (link && world) { e.preventDefault(); setCruise(false); goTo(stops.findIndex((stop) => stop.el.id === link.hash.slice(1))); }
  else if (!e.target.closest('a, button, dialog') && !String(getSelection())) flash = 1;
});
addEventListener('cancel', (e) => { if (e.target.matches?.('dialog.case')) { e.preventDefault(); closeCase(e.target); } }, true);
cruise.addEventListener('click', () => { if (scrollY >= root.scrollHeight - innerHeight - 2) goTo(0); else setCruise(cruise.ariaPressed !== 'true'); });
for (const kind of ['wheel', 'touchmove', 'keydown']) addEventListener(kind, (e) => { if (e.target !== cruise) setCruise(false); }, { passive: true });
addEventListener('pointermove', (e) => { if (w && e.pointerType === 'mouse' && !calm) { world.pointer.x = (e.clientX / w) * 2 - 1; world.pointer.y = (e.clientY / h) * 2 - 1; } }, { passive: true });
// tabbing to a link that stands further down the road takes the car there
addEventListener('focusin', (e) => {
  const sign = world && signs.list.find((x) => x.el.contains(e.target));
  if (sign && Math.abs(scrollY - stops[sign.stop].y) > h * 0.45) goTo(sign.stop);
});
document.addEventListener('visibilitychange', () => { last = performance.now(); run(); });
addEventListener('scroll', () => { drawn &&= !calm; run(); }, { passive: true });

// ---- start
async function start() {
  try { world = new World(canvas); } catch { world = null; root.classList.add('flat'); root.classList.remove('waiting'); cruise.hidden = true; return; }
  const jobs = world.jobs();
  let t = Date.now();
  for (const job of jobs) { job(); if (Date.now() - t > 24) { await new Promise((k) => setTimeout(k)); t = Date.now(); } }
  await document.fonts.ready;
  quality = new Quality((ratio) => { if (w) world.resize(w, h, ratio); });
  plantSigns(); layout();
  s = calm ? null : distance(scrollY);
  rollIn = scrollY < 40 && !calm ? 44 : 0;
  world.renderer.compile(world.scene, world.camera);
  await new Promise((k) => setTimeout(k));
  new ResizeObserver(() => { if (canvas.clientWidth !== w || canvas.clientHeight !== h) { layout(); if (!calm) draw(0); run(); } }).observe(canvas);
  last = performance.now();
  root.classList.remove('waiting');
  run();
}
start();
export { world };
