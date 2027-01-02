// The engine, and behind it the six project scenes. On the home page the scroll position moves the
// camera round the running engine. Picking a project fires its cylinder and the flame opens into
// that project's scene; leaving it, the scene goes up in smoke and the engine is back.
import * as THREE from 'three';
import { order } from './page.js';
import { route, show } from './route.js';
import { Charge } from './type.js';
import { Story } from './story.js';
import { timeline } from './timeline.js';
import { lerp, inv, smooth, damp, coarse, CONTEXT, Quality } from './kit.js';
import { look, shoot } from './view.js';
import { light } from './studio.js';
import { buildEngine, CUT, materials, specks } from './engine.js';
import { buildSection, crown, CYL } from './section.js';
import { Gas, cycle, heatOf, mixGas, since } from './gas.js';
import { Flame } from './flame.js';
import { Extras } from './extras.js';

// One file per project. Each builds its scene once and then only answers "how does it look at t?".
const SCENES = {
  'scrubbing-tool': () => import('./scenes/scrub.js'),
  'formula-sae': () => import('./scenes/tufts.js'),
  ingenics: () => import('./scenes/plant.js'),
  'injection-moulding': () => import('./scenes/mould.js'),
  'cyclone-separator': () => import('./scenes/jet.js'),
  'bionic-wrench': () => import('./scenes/wrench.js'),
};
// Side by side or stacked. style.css uses the same two conditions.
const WIDE = matchMedia('(min-width: 900px) and (min-height: 560px)'), SPLIT = matchMedia('(min-width: 900px), (min-width: 640px) and (max-height: 520px)');
// How the engine stands on the title: the direction it is seen from, and the room it takes from there
// in its own units: width, height, and how far it reaches below the crankshaft.
const HERO = { wide: { az: 25, el: 17, w: 7.4, h: 5.1, low: 2.04 }, narrow: { az: 21, el: 30, w: 7.3, h: 5.1, low: 2.04 } };
// A journey into a project in seconds: the camera has arrived and the title of the project stands in the
// cylinder, the piston starts to squeeze it, the plug fires, the scene is open. And out of it: the text
// has slid away, the scene is gone, the camera is back.
const FLY = 0.7, READ = 1.6, SPARK = 2.4, OPEN = 3.3, LET = 0.34, SHUT = 0.85, BACK = 1.55;
const BURN = { mist: 0, arc: 0, grow: 1, ash: 0, fade: 1 }, FRESH = { mist: 1.9, arc: 0, grow: 0, ash: 0, fade: 1 }, SMOKE = { mist: 0, arc: 0, grow: 1, ash: 1, fade: 1 };

const html = document.documentElement, $ = (s) => document.querySelector(s);
const canvas = $('#view'), overview = $('.overview'), pin = $('.pin'), caption = $('.caption'), track = $('.track'), pedal = $('.pedal'), RAD = Math.PI / 180;
const stops = order.map(({ n, project }) => ({
  n, c: CYL[n - 1], id: project.id, title: project.title, aim: 0, heat: 0,
  article: document.getElementById(project.id), card: $(`.card[data-n="${n}"]`), bore: $(`.bores [data-n="${n}"]`), lead: document.querySelectorAll(`.leads [data-n="${n}"] path`), sign: $(`.mark [data-n="${n}"]`),
})), charge = new Charge($('.charge'));

let W, H, V, wide, split, way, room, shut, at, beats, engine, section, gas, camera, home, renderer, flame, slice, quality, studio, extras, lamp;

const story = new Story();

// ---- Where everything is, read once per window size and page
function layout() {
  W = html.clientWidth; H = canvas.clientHeight || innerHeight; V = innerHeight; wide = WIDE.matches; split = SPLIT.matches;
  way = Flame.reach(W, H); shut = html.hasAttribute('data-shut'); drawn = '';
  if (route.id) {
    // The scene gets what the text leaves free: the left of a wide window, the top of a narrow one. A
    // heading counts as read once it has come up a third of the way.
    const { article, steps, intro } = stops.find((s) => s.id === route.id), high = parseFloat(getComputedStyle(article).paddingTop);
    // On phones the model stands above the caption, which lies over the lowest part of the picture.
    const low = H <= 520; room = split ? { x: 0, y: low ? 54 : 0, w: W - article.offsetWidth, h: low ? H - 112 : H, cut: H } : { x: 0, y: 56, w: W, h: (high - 56) * 0.8, cut: high };
    story.lay(article, shut ? null : steps, { view: H, intro, ...(split ? { top: 76, line: H * 0.66 } : { top: high + 34, line: high + (H - high) * 0.7 }) });
    return;
  }
  const top = (el) => el.getBoundingClientRect().top + scrollY, fit = (w, h) => Math.max(h, (w * H) / W), phone = W < 560;
  const text = $('#about'), over = top(overview), overEnd = Math.max(over, over + overview.offsetHeight - V), rest = html.scrollHeight - V;
  at = { over, overEnd, rest, contact: wide ? rest : Math.min(top($('.contact')) + V * 0.1, html.scrollHeight - innerHeight - 2), about: wide ? top(text) - 84 : top($('.about')) - V * 0.3 };
  // The opened engine lies between the two columns of cards, or on narrow windows above the cards.
  const head = pin.querySelector('.head').offsetHeight, list = $('.cards').getBoundingClientRect(), left = stops[0].card.getBoundingClientRect().right;
  const box = wide ? { x: left, w: W - 2 * left, y: head, h: V - head - 84 } : { x: 0, w: W, y: head, h: list.top + scrollY - over - head - 16 };
  const topFrame = Math.max((7.4 * H) / box.w, (4.7 * H) / box.h);
  // On the title the engine stands on the last name. Its blower rises in front of the first one.
  const [one, two] = [...document.querySelectorAll('.name .word')].map((w) => ({ y: top(w), h: w.offsetHeight })), broad = wide || W > H;
  const see = HERO[broad ? 'wide' : 'narrow'], hi = one.y + one.h * (broad ? 0.2 : 0.75), lo = two.y - 10, heroFrame = Math.max((see.h * H) / (lo - hi), (see.w * H) / W);
  const hero = { x: 0, y: 0, z: 0, az: see.az, el: see.el, frame: heroFrame, fov: 24, sx: 0, sy: (lo - (see.low * H) / heroFrame) / H - 0.5 };
  const P = wide ? {
    hero,
    about: { x: -0.1, y: 1.35, z: 0.9, az: -24, el: 34, frame: fit(6, 3.9), fov: 24, sx: 0.25, sy: 0.02 },
    aboutOut: { x: 0.1, y: 1.1, z: 0.6, az: -4, el: 46, frame: fit(7, 4.6), fov: 24, sx: 0.2, sy: 0.02 },
    contact: { x: 0.2, y: 0.5, z: 0, az: 27, el: 11, frame: fit(12.6, 7.4), fov: 27, sx: -0.24, sy: -0.03 },
  } : {
    hero,
    about: { x: 0, y: 1.4, z: 0.9, az: -18, el: 30, frame: fit(4.6, 7.4), fov: 24, sx: 0, sy: -0.24 },
    aboutOut: { x: 0.1, y: 1.2, z: 0.6, az: 0, el: 46, frame: fit(5.4, 7.6), fov: 24, sx: 0, sy: -0.22 },
    contact: { x: 0, y: 0.6, z: 0, az: 30, el: 11, frame: fit(phone ? 7 : 7.6, 9.6), fov: 27, sx: 0, sy: -0.24 },
  };
  P.top = { x: 0, y: 0, z: -0.05, az: 0, el: 78, frame: topFrame, fov: 17, sx: (box.x + box.w / 2) / W - 0.5, sy: (box.y + box.h / 2) / H - 0.5 };
  at.sy = P.top.sy;
  beats = [[0, P.hero], [at.about, P.about], [Math.max(at.about + 1, over - V * 0.85), P.aboutOut], [over, P.top], [overEnd, P.top], [at.contact, P.contact], [1e9, P.contact]];
  // Every lead ends at the number of its card.
  for (const s of stops) { const r = s.card.lastElementChild.getBoundingClientRect(); s.end = [s.c.side < 0 ? r.right : r.left, r.top - pin.getBoundingClientRect().top + r.height / 2]; }
}

const between = (list, y, mix) => { const i = Math.max(1, list.findIndex(([at]) => at > y)), [y0, a] = list[i - 1], [y1, b] = list[i]; return mix(a, b, inv(y0, y1, y)); };
const blend = (a, b, t) => { const p = {}; for (const k in a) p[k] = k === 'frame' || k === 'fov' ? a[k] * (b[k] / a[k]) ** t : lerp(a[k], b[k], t); return p; };
// `lift` takes away what sits on top of the engine, `cut` sinks a plane through it and leaves the
// opened engine below.
function homePose(y) {
  const p = between(beats, y, (a, b, t) => blend(a, b, t * t * (3 - 2 * t)));
  p.lift = smooth(at.over - V * 0.95, at.over - V * 0.35, y) - smooth(at.overEnd + V * 0.3, at.overEnd + V * 0.85, y);
  p.cut = smooth(at.over - V * 0.6, at.over - V * 0.06, y) - smooth(at.overEnd + V * 0.06, at.overEnd + V * 0.55, y);
  // In narrow windows the opened engine scrolls with its headline instead of standing still.
  if (!wide) p.sy = lerp(p.sy, at.sy + (at.over - y) / H, smooth(at.over - V * 0.85, at.over - V * 0.4, y) - smooth(at.over + V * 0.3, at.over + V * 0.75, y));
  return p;
}
// Close to one cylinder. Where the text of the project is there before its scene, the cylinder moves
// into the room that the text leaves.
function nearPose(q, push = 0) {
  const { aside } = trip, at = aside ? room : { x: 0, y: 0, w: W, h: H }, middle = (wide ? 2.5 : 1.8) / W;
  return {
    x: q.c.side * lerp(wide ? 1.62 : 1.72, 1.95, push), y: 0, z: q.c.z, az: 0, el: 80, fov: 15, lift: 1, cut: 1,
    frame: Math.max(1.5, H * (aside && split ? lerp(middle, 2.1 / at.w, aside) : middle)) * lerp(1, 0.7, push),
    sx: aside * ((at.x + at.w / 2) / W - 0.5), sy: aside * ((at.y + at.h / 2) / H - 0.5),
  };
}
// Degrees of crank angle per second. Among the projects the engine runs in slow motion.
const pace = (y) => between([[0, 560], [at.about, 420], [at.over, 120], [at.overEnd, 120], [at.contact, 560], [1e9, 560]], y, lerp);

// ---- One frame
let titled = false, y = 0, crank = 0, rate = 120, last = 0, tick = 0, running = false, intro = 0, warm = -1, loose = 1, blind = 0, noted = null, cards = 0, seen = 0, calm = 0, rested = 0, drawn = '', resting = false, stood = 0;
const cam = {}, mouse = { x: 0, y: 0, tx: 0, ty: 0 };
// Where the visitor is: 'home', on the way 'in' to project q, in it ('open'), or on the way 'out'.
const trip = { phase: 'home', q: null, next: null, clock: 0, since: 0, pace: 1, hole: 0, hurry: 1, from: null, aside: 0, late: false };

function frame(now) {
  if (!running) return;
  requestAnimationFrame(frame);
  // Fast screens of phones and tablets would draw twice as often as it takes to look smooth.
  if (coarse.matches && now - last < 9.4) return;
  const took = last ? (now - last) / 1000 : 0.016, dt = Math.min(0.05, took), time = now / 1000;
  last = now; tick++;
  quality.busy = stops.some((s) => s.loading && !s.scene && !s.failed);
  if (!resting) quality.tick(Math.min(took, 0.25));
  if (!running) return;
  intro = Math.min(1, intro + dt / 1.9);
  mouse.x = damp(mouse.x, mouse.tx, 4, dt); mouse.y = damp(mouse.y, mouse.ty, 4, dt);
  if (scrollY !== seen) { seen = scrollY; calm = now; }
  ahead(now);
  rehearse(now);
  const measured = quality.ask > 0 && !resting, from = measured && finished();
  y = damp(y, scrollY, 10, dt);
  travel(dt);
  // Where the text is there before its scene, the blind is up for it.
  const up = trip.phase === 'open' || (trip.phase === 'in' && trip.aside > 0 && !split);
  blind = split && !up ? 0 : damp(blind, up ? 1 : 0, up ? 6 : 20, dt);
  turn(dt);
  // The intro of a scene begins as soon as the flame has opened far enough to see it.
  const { q, phase, hole } = trip, open = phase === 'open' && !!q.scene, t = open || (phase === 'in' && hole > 0.35) ? story.follow(dt, y) : story.t;
  // Whoever moves the bar below the caption moves the text as well.
  if (open && story.led) { scrollTo({ top: story.place + story.off, behavior: 'instant' }); y = scrollY; }
  // How much of the show the engine has, for the throttle and the sound.
  const stage = phase === 'open' ? 0 : (1 - hole) * (phase === 'home' ? inv(120, 560, pace(y)) : 0);
  // On the way in and out the engine is drawn over the scene, of which a picture is left for the flame.
  const shown = hole > 0 && !!q.scene, blank = shut && html.classList.contains('arrived');
  quality.turn(phase === 'home' || phase === 'open' ? phase : shown ? 'flame' : 'near');
  resting = blank;
  if (shown) drawScene(q, t, time, dt); else { drawn = ''; quality.still(false); }
  if (!open && !blank) drawEngine(time, dt);
  if (shown && !open) drawFlame(q, time);
  extras.update(dt, open && shown ? { made: q.scene, t } : null, stage, phase === 'open' ? 0 : 0.4 + 0.6 * stage);
  words(open && shown);
  if (measured && !resting) quality.judge((finished() - from) / 1000);
}
// Waits until the graphics card has drawn everything, and gives the time.
const speck = new Uint8Array(4);
function finished() { const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, speck); return performance.now(); }

// Called when the address names another page.
function go(id) {
  const q = stops.find((s) => s.id === id) ?? null;
  if (trip.phase === 'home') enter(q); else { trip.next = q; if (trip.phase !== 'out') leave(); }
}
function enter(q, clock = 0) {
  // Whoever comes by a direct link has the text already, and starts beside the cylinder.
  story.reset(); charge.set(q.title); trip.aside = clock ? 1 : 0; if (clock) { Object.assign(cam, nearPose(q)); blind = split ? 0 : 1; }
  // The crank runs on to the bottom of this cylinder's stroke, creeps through it while the title can be
  // read, and then squeezes it, once. Each entry is a time, an angle and a speed.
  const low = crank + 100 + ((((q.c.at - 306 - crank) % 360) + 360) % 360);
  Object.assign(trip, { phase: 'in', q, next: null, clock, since: performance.now(), pace: 1, hole: 0, hurry: 1, late: false, from: { ...cam }, turn: [[0, crank, Math.min(rate, 700)], [FLY, low, 54], [READ, low + 48, 60], [SPARK, low + 206, 30]] });
}
function leave() { html.classList.remove('arrived', 'opened', 'slid'); Object.assign(trip, { phase: 'out', aside: 0, clock: SHUT * (1 - trip.hole ** (1 / 1.5)), hurry: 1, swapped: false, from: { ...cam } }); }
function swap(id) { show(id); layout(); y = scrollY; }

function travel(dt) {
  const { q, phase } = trip;
  // The reader can hide the scene and show it again. While it is hidden, it is not even loaded.
  if (q && phase !== 'out' && !shut) q.loading ??= prepare(q);
  if (phase === 'open') trip.hole = q.scene && !shut ? 1 : 0;
  if (phase !== 'home' && phase !== 'out' && (trip.late || (q.failed && trip.clock > SPARK))) trip.aside = damp(trip.aside, 1, 5, dt);
  if (phase === 'home' || phase === 'open') return;
  if (phase === 'in') {
    // The title waits in its cylinder until the graphics card is ready for the scene, so that after that
    // nothing holds up the piston and the flame. The text does not wait for long.
    const wait = !q.scene && !q.failed && !shut;
    trip.pace = damp(trip.pace, wait ? lerp(1, 0.05, inv(FLY, READ - 0.4, trip.clock)) : 1, 12, dt);
    trip.clock += dt * trip.hurry * trip.pace;
    if (wait) trip.clock = Math.min(trip.clock, READ - 0.15);
    if (route.id !== q.id && trip.clock > 0.3) swap(q.id);
    if (wait && trip.clock > FLY && (performance.now() - trip.since) * trip.hurry > 2400) trip.late = true;
    // The text slides in, unless it has been there from the start.
    if ((trip.clock > SPARK + 0.5 || trip.late) && !html.classList.contains('arrived')) html.classList.add('arrived', 'slid');
    trip.hole = q.scene && !shut ? inv(SPARK + 0.12, OPEN, trip.clock) ** 1.6 : 0;
    if (trip.hole > 0.35) html.classList.add('opened');
    if (trip.clock >= OPEN) trip.phase = 'open';
  } else {
    trip.clock += dt * trip.hurry;
    trip.hole = (1 - inv(0, SHUT, trip.clock)) ** 1.5;
    if (!trip.swapped && (trip.clock > LET || !trip.hole)) { trip.swapped = true; swap(trip.next?.id ?? null); }
    if (!trip.hole && trip.next) enter(trip.next);
    else if (trip.clock >= BACK) Object.assign(trip, { phase: 'home', q: null });
  }
}

function turn(dt) {
  const { phase, clock } = trip;
  if (phase === 'open') return;
  if (phase === 'in' && clock < SPARK) {
    const i = clock < FLY ? 1 : clock < READ ? 2 : 3, [t0, a, v] = trip.turn[i - 1], [t1, b, w] = trip.turn[i], l = t1 - t0, u = (clock - t0) / l, u2 = u * u, u3 = u2 * u;
    crank = (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * v * l + (3 * u2 - 2 * u3) * b + (u3 - u2) * w * l; rate = 40;
    return;
  }
  const looking = Math.max(...stops.map((s) => s.heat));
  rate = damp(rate, phase === 'in' ? 12 : (phase === 'home' ? pace(y) : 120) * lerp(0.3, 1, smooth(0, 0.7, intro)) * (1 - 0.7 * looking) + 2600 * extras.revs, phase === 'in' ? 8 : 3, dt);
  crank += rate * dt;
}

const COOL = new THREE.Color('#e6f1ff'), WARM = new THREE.Color('#ffd9a6'), spot = new THREE.Vector3(), states = CYL.map(() => FRESH);
const onScreen = (x, y, z) => { spot.set(x, y, z).project(camera); return [(spot.x * 0.5 + 0.5) * W, (0.5 - spot.y * 0.5) * H]; };

function drawEngine(time, dt) {
  const { q, phase, clock, next, from } = trip, u = (a, b) => smooth(a, b, clock);
  const p = phase === 'home' ? homePose(y) : phase === 'out' ? (next || trip.swapped ? blend(from, next ? nearPose(next) : homePose(y), u(next ? 0 : LET, BACK)) : from) : blend(from, nearPose(q, u(SPARK, OPEN)), u(0, FLY + 0.15));
  Object.assign(cam, p);
  loose = damp(loose, phase === 'home' ? 1 - 0.8 * p.cut : 0, 3, dt);
  p.az += (mouse.x * 3 + Math.sin(time * 0.23) * 2) * loose; p.el += mouse.y * 1.6 * loose;
  const shake = extras.revs ** 2 * 0.011 * (1 - p.cut);
  p.x += Math.sin(time * 71) * shake; p.y += Math.sin(time * 83) * shake;

  // The light starts out cool and gets warmer towards the end of the page.
  const heat = phase === 'home' ? smooth(0, at.contact, y) : Math.max(0, warm);
  if (Math.abs(heat - warm) > 0.004) { warm = heat; html.style.setProperty('--warm', heat.toFixed(3)); studio.key.color.lerpColors(COOL, WARM, heat); studio.key.intensity = lerp(2.3, 2.9, heat); }
  slice.constant = lerp(4.6, 0, p.cut);
  // The opened engine lies on the floor, which goes down while the rest is put together on top of it.
  studio.floor.position.y = lerp(-1.95, -0.86, p.lift * p.lift * (3 - 2 * p.lift));

  // What each cylinder is doing. The one the visitor picks, or points at, burns.
  for (const s of stops) {
    s.heat = damp(s.heat, phase === 'home' ? s.aim : 0, 6, dt);
    let g = cycle(crank - s.c.at);
    if (s.heat > 0.01) g = mixGas(g, BURN, s.heat);
    if (phase === 'in') {
      if (s !== q) g.fade *= 1 - u(0, 0.5);
      else if (clock < SPARK) { g = mixGas(g, FRESH, u(0, 0.4)); if (clock > SPARK - 0.14) g.arc = 0.4 + 0.6 * (Math.sin(time * 90) > 0); }
      else g = { ...BURN, mist: FRESH.mist * (1 - inv(SPARK, SPARK + 0.25, clock)), grow: inv(SPARK, SPARK + 0.34, clock), arc: 1 - inv(SPARK, SPARK + 0.12, clock) };
    } else if (phase === 'out') g = s === q ? { ...SMOKE, fade: 1 - u(SHUT * 0.6, BACK) } : { ...g, fade: next ? 0 : g.fade * u(SHUT, BACK) };
    states[s.n - 1] = g;
  }
  engine.root.visible = p.cut < 0.999; section.root.visible = p.cut > 0.001;
  let warmest = null, glow = 0;
  if (engine.root.visible) {
    const own = states[3], burning = intro > 0.72 && p.cut < 0.88 && p.lift < 0.98;
    engine.assemble(intro, p.lift); engine.turn(crank, crank * 1.15, burning ? 1 : 0);
    engine.root.rotation.z = (0.0011 * Math.sin(crank * 3 * RAD) - 0.02 * extras.dip) * inv(200, 500, rate);
    engine.materials.pipe.emissiveIntensity = 0.8 * extras.revs ** 2;
    if (burning) { gas.set(own, crown(CYL[3], crank), time); glow = Math.max(heatOf(own), own.arc * 0.5); warmest = own; lamp.position.set(1.95, 0.12, CUT + 0.42); } else gas.hide();
  }
  if (section.root.visible) {
    section.turn(crank); section.burn(states, crank, time);
    if (!warmest) for (const s of stops) { const g = states[s.n - 1], h = Math.max(heatOf(g), g.arc * 0.6); if (h > glow) { glow = h; warmest = g; lamp.position.set(s.c.side * 1.8, 0.7, s.c.z); } }
  }
  lamp.intensity = glow * (5.5 + 0.35 * (Math.sin(time * 21) + Math.sin(time * 34)));
  if (glow) lamp.color.set(warmest.arc > warmest.grow ? '#9cc4ff' : '#ff5a14');
  look(camera, W, H, p);
  if (!quality.weak || tick % (quality.ratio > 0.8 ? 3 : 6) === 0 || intro < 1) renderer.shadowMap.needsUpdate = true;
  if (phase === 'in' || phase === 'open') behindBlind(() => renderer.render(home, camera)); else renderer.render(home, camera);
}

function drawScene(q, t, time, dt) {
  const { scene, camera: eye, update } = q.scene, full = trip.phase === 'open', { shot, note = '', still = '' } = update({ t, time, dt, mouse, wide: split, aspect: room.w / room.h, open: trip.hole, spin: extras.spin });
  q.note = note;
  // A picture in which nothing has changed is not drawn again, so the computer has time off while the
  // reader is at the text. A scene says `still` when nothing in it moves by itself. Where the computer
  // could not draw it at its sharpest while it moved, it is drawn once more after a moment.
  const now = full && still && !story.veil && !story.cut && blind > 0.9999 ? [q.id, still, t, extras.spin.toFixed(4), W, H, room.w, room.cut, quality.ratio].join() : '';
  resting = !!now && now === drawn; drawn = now; stood = resting && story.there ? stood + dt : 0;
  if (resting && !(stood > 0.3 && quality.blurred)) return;
  quality.still(resting);
  shoot(eye, W, H, room, shot);
  if (now || quality.ratio > 0.8 || tick % 2 === 0) renderer.shadowMap.needsUpdate = true;
  // Before a cut the picture is kept, and then fades out over the next ones.
  if (!full || story.cut) flame.take(renderer, scene, eye, W, H);
  if (full) behindBlind(() => { renderer.render(scene, eye); if (story.veil) flame.veil(renderer, smooth(0, 1, story.veil)); });
}
function drawFlame(q, time) {
  const { hole, phase, aside } = trip, [x, up] = onScreen(q.c.side * 2.15, 0, q.c.z), k = Math.min(1, hole * 1.25);
  behindBlind(() => flame.draw(renderer, { x: lerp(x, lerp(W / 2, room.x + room.w / 2, aside), k), y: lerp(up, lerp(H / 2, room.y + room.h / 2, aside), k), r: hole * way, w: W, h: H, time, smoke: phase === 'out' }));
}
// Once the text is there, only the part of the window that it leaves free is drawn. In narrow windows this
// is also what shows the text, like a blind that goes up.
function behindBlind(draw) {
  if (blind > 0.004) { const w = split ? Math.ceil(lerp(W, room.w, blind)) : W, h = Math.round(lerp(H, room.cut, blind)); renderer.setScissor(0, H - h, w, h); renderer.setScissorTest(true); }
  draw(); renderer.setScissorTest(false);
}

// ---- Everything on the page that follows the engine
function words(open) {
  const { phase, q, clock } = trip;
  // The cards are in place while the engine lies open between them.
  const hold = !at ? 0 : !wide || scrollY < at.over ? at.over - scrollY : Math.min(0, at.overEnd - scrollY);
  cards = phase === 'home' && at ? (wide ? smooth(at.over - V * 0.2, at.over - V * 0.03, y) * (1 - smooth(at.overEnd + V * 0.02, at.overEnd + V * 0.2, y)) : smooth(at.over - V * 0.6, at.over - V * 0.3, y)) : phase === 'in' ? 1 - smooth(0.05, 0.3, clock) : phase === 'out' && !trip.next ? smooth(SHUT + 0.1, BACK, clock) : 0;
  if (!route.id) {
    overview.style.setProperty('--show', cards.toFixed(2)); overview.style.setProperty('--open', (cards * smooth(0.9, 1, cam.cut)).toFixed(2));
    if (cards > 0.01) for (const s of stops) {
      const { side, z } = s.c, [x0, y0] = onScreen(side * (wide ? 0.75 : 1.9), 0, z - 0.5), [x1, y1] = onScreen(side * (wide ? 3.05 : 2.6), 0, z + 0.5), l = Math.min(x0, x1);
      s.bore.style.cssText = `width:${Math.abs(x1 - x0).toFixed(1)}px;height:${(y1 - y0).toFixed(1)}px;transform:translate(${l.toFixed(1)}px,${(y0 - hold).toFixed(1)}px)`;
      if (!wide) continue;
      const [px, py] = onScreen(side * 3.1, 0, z), [cx, cy] = s.end, bend = (px - cx) * 0.55, d = `M${cx.toFixed(1)} ${cy.toFixed(1)}C${(cx + bend).toFixed(1)} ${cy.toFixed(1)} ${(px - bend).toFixed(1)} ${(py - hold).toFixed(1)} ${px.toFixed(1)} ${(py - hold).toFixed(1)}`;
      for (const line of s.lead) line.setAttribute('d', d);
    }
  }
  // The title of the project fills the chamber and is squeezed until it burns.
  const live = phase === 'in' && clock < SPARK + 0.4;
  if (titled !== live) charge.svg.style.visibility = (titled = live) ? 'visible' : 'hidden';
  if (live) {
    const [a, b] = section.chamber(q.c, crank), [x0, y0] = onScreen(a.x, a.y, a.z), [x1, y1] = onScreen(b.x, b.y, b.z), l = Math.min(x0, x1), r = Math.max(x0, x1);
    charge.draw(l, Math.min(y0, y1), r - l, Math.abs(y1 - y0), lerp(Math.min(0.84, charge.words.length * 0.3), 0.84, inv(READ, SPARK, clock)));
    charge.burn(q.c.side < 0 ? l : r, q.c.side < 0 ? r : l, inv(SPARK, SPARK + 0.22, clock)); charge.svg.style.opacity = smooth(FLY - 0.12, FLY + 0.12, clock).toFixed(2);
  }
  for (const s of stops) {
    // Sign and cards light up in the order in which the engine fires.
    const lit = phase === 'home' ? rate > 1500 || since(crank - s.c.at) < 140 : s === q;
    if (s.lit !== lit) { s.lit = lit; s.sign.classList.toggle('on', lit); s.card.classList.toggle('firing', lit); }
  }
  // The bar is always there while an animation is; a scene without words of its own shows it alone.
  const note = open ? q.note ?? null : null;
  if (note !== noted) { if (note) caption.firstElementChild.textContent = note; caption.classList.toggle('on', note !== null); caption.classList.toggle('bare', note === ''); noted = note; }
  if (open) progress(q);
  pedal.classList.toggle('on', wide && phase === 'home' && y > at.contact - V * 0.35);
}

// The bar below the caption: how far the animation is. It has a section for the intro and one for every part of the text.
let barred = null, filled = 0, told = -1;
function progress(q) {
  if (barred !== q.steps) { barred = q.steps; filled = -1; track.firstElementChild.replaceChildren(document.createElement('b'), ...story.zones.filter((z) => z.opens && z.r0).map((z) => { const i = document.createElement('i'); i.style.left = `${(z.r0 * 100).toFixed(2)}%`; return i; })); }
  if (Math.abs(story.done - filled) > 4e-4 || (story.there && story.done !== filled)) track.style.setProperty('--at', (filled = story.done).toFixed(4));
  const now = Math.round(story.done * 100);
  if (now !== told) { told = now; track.setAttribute('aria-valuenow', now); track.setAttribute('aria-valuetext', `${now} percent${q.note ? `, ${q.note}` : ''}`); }
}

// ---- Loading. A scene is built when its project is picked or pointed at, and on computers also
// while the page stands still, one after the other.
let fetched = false;
function ahead(now) {
  if (trip.phase !== 'home' || intro < 1 || shut) return;
  if (!fetched && y > at.over - V * 1.5) { fetched = true; for (const s of stops) SCENES[s.id]().catch(() => {}); }
  if (coarse.matches || y < V * 0.5 || now - calm < 700 || quality.busy) return;
  const s = stops.find((s) => !s.loading);
  if (s) { calm = now; s.loading = prepare(s); }
}
async function prepare(q) {
  try {
    const { default: build, steps, intro } = await SCENES[q.id]();
    Object.assign(q, { steps, intro });
    if (route.id === q.id) layout();
    const made = await build({ renderer }), { scene, camera: eye } = made;
    shoot(eye, W, H, { x: 0, y: 0, w: W, h: H }, made.update({ t: 0, time: 0, dt: 0.016, mouse, wide: split, open: 0, spin: 0 }).shot);
    await compiled(scene, eye);
    await new Promise((done) => rehearsals.push({ q, parts: kinds(scene, eye), done }));
    q.scene = made;
  } catch (e) { q.failed = true; console.error(q.id, e); }
}
const pause = (ms = 0) => new Promise((go) => setTimeout(go, ms));
// Lets the graphics card prepare the materials of a scene in the background.
const compiled = (scene, eye) => Promise.race([renderer.compileAsync(scene, eye), pause(8000)]);

// Drawing a kind of part for the first time still takes the graphics card up to a tenth of a second.
// So a scene is rehearsed before it is shown: one kind per frame, as a speck that the engine covers.
// This returns a function for each kind.
function kinds(scene, eye) {
  const list = new Map(), hidden = [];
  scene.traverse((o) => {
    if (o.isLight) return o.layers.enable(1);
    if (!o.visible) hidden.push(o);
    if (!o.material) return;
    const m = o.material, kind = [renderer.properties.get(m).currentProgram?.id, m.transparent, m.blending, o.type, !!o.isInstancedMesh, o.castShadow, ...Object.keys(o.geometry.attributes)].join();
    if (list.has(kind)) list.get(kind).push(o); else list.set(kind, [o]);
  });
  return [...list.values()].map((parts) => () => {
    const culled = parts.filter((o) => o.frustumCulled);
    for (const o of hidden) o.visible = true;
    for (const o of parts) { o.layers.enable(1); o.frustumCulled = false; }
    eye.layers.set(1); renderer.setViewport(0, 0, 8, 8); renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, eye);
    eye.layers.set(0); renderer.setViewport(0, 0, W, H);
    for (const o of parts) o.layers.disable(1);
    for (const o of culled) o.frustumCulled = true;
    for (const o of hidden) o.visible = false;
  });
}
// The same at one go, for the start, when nothing moves yet.
async function ready(scene, eye) {
  await compiled(scene, eye);
  for (const show of kinds(scene, eye)) { if (over) return; show(); renderer.clear(); await pause(); }
  const gl = renderer.getContext(), mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  while (gl.clientWaitSync(mark, 0, 0) === gl.TIMEOUT_EXPIRED) await pause(8);
}
const rehearsals = [];
function rehearse(now) {
  const { phase, q, clock, late, aside } = trip, job = phase === 'in' || phase === 'open' ? rehearsals.find((r) => r.q === q) : phase === 'home' && now - calm > 250 && now > rested && rehearsals[0];
  // Nothing may hold up the way into the cylinder, the text when it comes, or the title while it is squeezed.
  if (!job || (phase === 'in' && (clock < FLY || (late && aside < 0.97) || (clock > READ - 0.1 && clock < SPARK)))) return;
  const from = performance.now(); job.parts.shift()?.();
  // Whatever took long is followed by a rest, so that the engine keeps moving in between.
  rested = now + 4 * (finished() - from);
  if (!job.parts.length) { rehearsals.splice(rehearsals.indexOf(job), 1); job.done(); }
}

// ---- Start. `fail` is called if the 3D has to be given up later on.
let over = false;
function play() { if (running || over) return; running = true; last = 0; drawn = ''; requestAnimationFrame(frame); }

export async function start(fail) {
  const stop = () => {
    if (over) return;
    over = true; running = false; html.classList.remove('alive', 'grabbable', 'holding');
    for (const s of stops) { s.bore.removeAttribute('style'); s.card.classList.remove('firing', 'aimed'); s.sign.classList.remove('on'); }
    fail();
  };
  renderer = new THREE.WebGLRenderer({ canvas, ...CONTEXT });
  canvas.addEventListener('webglcontextlost', stop);
  renderer.localClippingEnabled = true;
  renderer.debug.checkShaderErrors = false; // asking for errors would make the page wait for every material
  home = new THREE.Scene(); camera = new THREE.PerspectiveCamera(26, 1, 1, 120);
  studio = light(renderer, home); lamp = new THREE.PointLight('#ff5a14', 0, 3.2, 1.8); home.add(lamp);
  flame = new Flame(); extras = new Extras(() => ({ W, H, room }));
  layout();
  const size = () => { renderer.setSize(W, H, false); flame.resize(W, H, renderer.getPixelRatio()); };
  quality = new Quality((ratio) => { renderer.setPixelRatio(ratio); size(); }, stop);
  let was = `${W}x${H}`;
  const again = () => { layout(); if (was !== `${W}x${H}`) { was = `${W}x${H}`; size(); } };
  for (const type of ['resize', 'split']) addEventListener(type, again);
  new ResizeObserver(again).observe(document.body);
  // While the parts of the engine are being made, the graphics card gets ready for them. The page
  // stays as it is until the engine can run without a hitch.
  look(camera, W, H, { x: 0, y: 0, z: 0, az: 24, el: 24, frame: 8, fov: 24 });
  slice = new THREE.Plane(new THREE.Vector3(0, -1, 0), 4.6);
  const mats = materials([slice]), dots = specks(mats); new Gas(dots, new THREE.Matrix4()); home.add(dots);
  const early = [ready(home, camera), ready(flame.scene, flame.camera)];
  engine = await buildEngine(home, mats, pause);
  section = buildSection(); home.add(section.root);
  gas = new Gas(engine.root, new THREE.Matrix4().makeTranslation(0, 0, CUT + 0.003));
  await Promise.all(early); home.remove(dots);
  await ready(home, camera);
  if (over) return { go };
  layout(); y = scrollY;
  // How long the engine takes to draw says how sharp it can be from the start.
  if (!route.id) {
    const from = finished(); let took = 1e3; intro = 1;
    for (let i = 0, t = from; i < 3 && t - from < 60; i++) { drawEngine(0, 0.016); const now = finished(); took = Math.min(took, now - t); t = now; }
    quality.room(took / 1000); renderer.clear(); intro = 0;
  }
  html.classList.add('alive');
  if (route.id) { intro = 1; enter(stops.find((s) => s.id === route.id), READ - 0.4); } else if (y > V) intro = 1;
  // Pointing at a card or at its cylinder lights that cylinder.
  for (const s of stops) for (const el of [s.card, s.bore]) {
    const on = (e) => { if (e.type === 'focus' && !el.matches(':focus-visible')) return; for (const o of stops) o.aim = o === s ? 1 : 0; s.card.classList.add('aimed'); s.lead[2]?.parentNode.classList.add('aimed'); if (!shut) s.loading ??= prepare(s); };
    const off = () => { s.aim = 0; s.card.classList.remove('aimed'); s.lead[2]?.parentNode.classList.remove('aimed'); };
    el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') on(e); }); el.addEventListener('focus', on);
    el.addEventListener('pointerleave', off); el.addEventListener('blur', off); el.addEventListener('click', off);
  }
  if (!coarse.matches) addEventListener('pointermove', (e) => { mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });
  // Whoever is in a hurry gets there faster.
  for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(type, () => { if (trip.phase !== 'home' && trip.clock > 0.25) trip.hurry = 2.4; }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) running = false; else play(); });
  timeline(caption, track, story);
  play();
  return { go };
}
