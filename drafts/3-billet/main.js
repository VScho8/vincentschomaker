// Runs the page: lays out the cutting programme, starts each station as it scrolls into view,
// follows the pointer with a light, and lets visitors cut the metal themselves.
import { clamp, damp, smooth, reduced, coarse, Quality } from './shared/kit.js';
import { buildPage } from './page.js';
import { loadPaths } from './metal/paths.js';
import { Block } from './metal/block.js';
import { fitHeadings, planPage } from './plan.js';
import { bindSheet } from './sheet.js';

const root = document.documentElement, page = document.getElementById('page');
buildPage();

const view = { width: 1, height: 1, length: 1, scroll: 0, speed: 0 };
let block, quality, stations = [];
const begun = new Set();                                   // stations that have started, kept when the window changes size
const intro = { at: 0, done: false, close: { rise: 0, x: 0, y: 0, elevation: 0.52, azimuth: -0.62, roll: -0.06, distance: 400 } };
const pointer = { x: 0, y: 0, seen: false, lampX: 0, lampY: 0, sway: [0, 0] };
const hand = { down: false, armed: false, x: 0, y: 0, lastX: 0, lastY: 0, travelled: 0, r: 9, z: 40, fade: 0, spin: 0, dx: 1, dy: 0 };

// ---------------------------------------------------------------- layout
const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };

function layout() {
  view.width = root.clientWidth;
  view.height = innerHeight;
  fitHeadings(page, view.width <= 560);
  view.length = page.offsetHeight;
  view.scroll = scrollY;
  if (!block) return;
  block.scale = clamp(view.width / 1200, 0.55, 1);
  block.closeUp = !intro.done;
  block.resize(view.width, view.height, view.length, quality?.ratio);
  stations = planPage(view.width, view.height, box);
  const jobs = [];
  for (const s of stations) {
    const all = s.tracks.flatMap((t) => t.jobs);
    if (begun.has(s.key) || reduced.matches) all.forEach((j) => (j.ready = true));
    jobs.push(...s.fixed, ...all);
    if (all.every((j) => j.ready)) { s.state = 'done'; s.etch?.classList.add('done'); }
  }
  block.load(jobs);
  block.calm = stations.find((s) => s.calm).calm;
  const first = stations[0];
  [intro.close.x, intro.close.y] = first.start;
}

const lengthOf = (track) => track.jobs.reduce((n, j) => n + j.length + j.chains.length * 60, 0);

function begin(s) {
  s.state = 'running';
  begun.add(s.key);
  s.cutting = s.tracks.map((t) => block.start(t.jobs, lengthOf(t) / t.time, t)).filter(Boolean);
}
function complete(s) {
  begun.add(s.key);
  s.state = 'done';
  block.tracks = block.tracks.filter((t) => !s.cutting?.includes(t));
  block.finish(s.tracks.flatMap((t) => t.jobs));
  s.etch?.classList.add('done');
}

function followStations() {
  const top = view.scroll, bottom = top + view.height;
  for (const s of stations) {
    if (s.state === 'done') continue;
    const { y, h } = s.box;
    if (y + h < top - 40) complete(s);                     // passed before it was finished
    else if (!s.state) {
      if (s.now || y < top + view.height * (s.from ?? 0.8) || (y + h / 2 < bottom && top + view.height > view.length - 60)) begin(s);
    } else {
      if (s.etch && !s.etched && s.cutting.every((t) => t.over || t.jobs[t.j].done / t.jobs[t.j].count >= s.etchAt)) { s.etched = true; s.etch.classList.add('done'); }
      if (s.cutting.every((t) => t.over)) s.state = 'done';
    }
  }
}

// ---------------------------------------------------------------- one frame
let last = 0, force = true, drawn = false;
const wake = () => { force = true; };
const pause = { page: false };                             // true while a case study covers the page
let sheet;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  const real = (now - last) / 1000;
  last = now;
  if (document.hidden || dt === 0) return;
  sheet?.frameSheet(dt, real);
  if (!block || pause.page) return;

  const scroll = clamp(scrollY, 0, Math.max(0, view.length - view.height));
  const moved = Math.abs(scroll - view.scroll);
  view.speed = damp(view.speed, moved / dt, 8, dt);
  view.scroll = scroll;
  if (moved > 0.01) force = true;

  let close = null;
  if (!intro.done) {
    intro.at += dt * (moved > 0.5 || scroll > 4 ? 4 : 1);
    intro.close.rise = smooth(0.55, 3.0, intro.at) ** 1.15;
    close = intro.close;
    force = true;
    if (intro.at > 2.5) root.classList.add('risen');
    if (intro.at >= 3) intro.done = true;
  }

  // The light follows the pointer; without one it drifts as the page scrolls.
  const aimX = pointer.seen ? pointer.x : view.width * (0.5 + 0.38 * Math.sin(scroll / 430 + 0.6));
  const aimY = pointer.seen ? pointer.y : view.height * 0.42;
  const wasX = pointer.lampX, wasY = pointer.lampY;
  pointer.lampX = damp(pointer.lampX, aimX, 9, dt);
  pointer.lampY = damp(pointer.lampY, aimY, 9, dt);
  const swayX = pointer.seen && !coarse.matches && !reduced.matches ? (pointer.lampX / view.width - 0.5) * -260 : 0;
  const swayY = pointer.seen && !coarse.matches && !reduced.matches ? (pointer.lampY / view.height - 0.5) * -200 : 0;
  pointer.sway[0] = damp(pointer.sway[0], swayX, 6, dt);
  pointer.sway[1] = damp(pointer.sway[1], swayY, 6, dt);
  if (Math.abs(pointer.lampX - wasX) + Math.abs(pointer.lampY - wasY) > 0.05) force = true;
  block.lamp.set([pointer.lampX, pointer.lampY + scroll, 210, 1]);

  if (stations.length) followStations();
  const tool = cutByHand(dt, scroll);
  if (drawn && intro.done) quality.tick(real);             // may resize the canvas, so before drawing
  drawn = block.draw(dt, { scroll, sway: pointer.sway, close, boost: 1 + Math.min(3, view.speed / 700), hand: tool, force });
  force = false;
  if (drawn) block.canvas.style.transform = `translateY(${scroll - block.over}px)`;
}

// ---------------------------------------------------------------- cutting by hand
function cutByHand(dt, scroll) {
  hand.fade = damp(hand.fade, hand.down ? 1 : 0, hand.down ? 26 : 9, dt);
  if (hand.fade < 0.01) return null;
  force = true;
  hand.spin += dt * 15;
  hand.z = damp(hand.z, hand.down ? -7 : 90, hand.down ? 26 : 5, dt);
  if (hand.down) {
    const x = pointer.x, y = pointer.y + scroll, d = Math.hypot(x - hand.lastX, y - hand.lastY);
    if (d > 0.8 || !hand.started) {
      block.carve(hand.lastX, hand.lastY, x + 0.01, y, hand.r, -7 - (block.strokes.length % 5) * 0.06, hand.travelled);
      hand.travelled += d;
      if (d > 0.8) { hand.dx = (x - hand.lastX) / d; hand.dy = (y - hand.lastY) / d; }
      hand.lastX = x; hand.lastY = y; hand.started = true;
      block.throwChips(Object.assign(hand, { x, y, kind: 'end' }), Math.min(0.12, d / 260));
    }
  }
  return { kind: 'end', x: hand.x || hand.lastX, y: hand.y || hand.lastY, z: hand.z, r: hand.r, spin: hand.spin, fade: hand.fade };
}

const solid = 'a, button, p, dl, figure, .etched, .words .line';
function bindHand() {
  const byHand = document.getElementById('by-hand'), reDye = document.getElementById('re-dye');
  page.addEventListener('pointerdown', (e) => {
    if (e.button || !intro.done || reduced.matches && !coarse.matches && e.target.closest(solid)) return;
    if (e.pointerType !== 'mouse' && !hand.armed) return;
    if (e.target.closest(hand.armed ? 'a, button' : solid)) return;
    e.preventDefault();
    getSelection()?.removeAllRanges();
    page.setPointerCapture(e.pointerId);
    Object.assign(pointer, { x: e.clientX, y: e.clientY, seen: true });
    Object.assign(hand, { down: true, started: false, lastX: e.clientX, lastY: e.clientY + scrollY, x: e.clientX, y: e.clientY + scrollY, z: 60, r: clamp(view.width / 130, 6, 11) });
    root.classList.add('cutting');
    reDye.hidden = false;
    document.getElementById('hint').style.visibility = 'hidden';
  });
  const lift = () => { hand.down = false; root.classList.remove('cutting'); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) page.addEventListener(t, lift);
  reDye.addEventListener('click', () => { block.dye(); reDye.hidden = true; force = true; });
  byHand.addEventListener('click', () => {
    hand.armed = !hand.armed;
    byHand.setAttribute('aria-pressed', hand.armed);
    root.classList.toggle('by-hand', hand.armed);
  });
}

// ---------------------------------------------------------------- case studies
function bindProjects() {
  sheet = bindSheet({ page, bar: document.getElementById('bar'), pointer, pause, wakePage: wake, metalWorks: !!block });
  page.addEventListener('click', (e) => {
    const el = e.target.closest('[data-open]');
    if (!el) return;
    Object.assign(pointer, e.clientX ? { x: e.clientX, y: e.clientY } : {});
    sheet.show(el.dataset.open, page.querySelector(`button[data-open="${el.dataset.open}"]`));
  });
}

// ---------------------------------------------------------------- start
async function start() {
  const fonts = Promise.race([Promise.all(['800 40px Archivo', '400 17px Archivo'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
  await Promise.all([fonts, loadPaths()]);
  try {
    block = new Block(document.getElementById('metal'));
  } catch (e) {
    console.info(e.message);                               // the page still reads: white headings on blue
    layout();
    addEventListener('resize', layout);
    bindProjects();
    return;
  }
  if (reduced.matches || scrollY > innerHeight * 0.5) { intro.done = true; }
  root.classList.add('gl');
  if (intro.done) root.classList.add('risen');
  quality = new Quality((ratio) => { if (block.length > 1) { block.resize(view.width, view.height, view.length, ratio); force = true; } });
  layout();
  bindHand();
  bindProjects();
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || hand.down) Object.assign(pointer, { x: e.clientX, y: e.clientY, seen: true }); }, { passive: true });
  let waiting;
  new ResizeObserver(() => {
    if (root.clientWidth === view.width && Math.abs(page.offsetHeight - view.length) < 2 && Math.abs(innerHeight - view.height) < 130) return;
    clearTimeout(waiting);
    waiting = setTimeout(() => { layout(); force = true; }, 160);
  }).observe(page);
  addEventListener('visibilitychange', wake);
  last = performance.now();
  requestAnimationFrame(frame);
}
start();
