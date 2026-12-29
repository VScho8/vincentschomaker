// Small helpers: easing, repeatable random numbers, quality scaling and the text of a project.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (a, b, x) => { const t = inv(a, b, x); return t * t * (3 - 2 * t); };
// Frame-rate independent easing towards a target.
export const damp = (now, target, speed, dt) => lerp(now, target, 1 - Math.exp(-speed * dt));

export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const coarse = matchMedia('(pointer: coarse)');

// How the canvas is opened for 3D. The first call decides, so main.js and world.js ask for the same.
export const CONTEXT = { alpha: true, antialias: true, powerPreference: 'high-performance' };

// Repeatable random numbers, so a scene looks the same on every visit.
export function seeded(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Lowers the drawing resolution when the computer cannot keep up, and raises it again when there is
// room. A resolution that was too much is not tried again for a while, so the picture does not pump.
// Few frames a second alone prove nothing: browsers also draw less often to save energy, or while
// another window covers the page. So `ask` then says for how many frames the time it takes to draw
// them has to be measured and handed to `judge`. Calls `fail` when even the lowest resolution is far
// too much.
const FINE = 0.0105, SLOW = 0.013, ONCE = 0.05;           // seconds to draw a frame, and one in which nothing moves
export class Quality {
  constructor(apply, fail, { max = Math.min(devicePixelRatio, 1.75), min = 0.6 } = {}) {
    Object.assign(this, { apply, fail, max, min, ratio: Math.min(max, 1.25), cap: max, rest: 0, trust: 0, wait: 0, frames: 0, time: 0, tardy: 0, ask: 0, cost: 0, price: 0, late: false, bad: false, weak: false, busy: false, crisp: false, part: 'home', known: {} });
    apply(this.ratio);
  }
  tick(dt) {
    this.rest -= dt; this.trust -= dt; this.wait -= dt;
    if (this.ask) return;
    this.time += dt; this.frames++; if (dt > 1 / 42) this.tardy++;
    const { time, frames, tardy } = this, full = frames >= 40 || time >= 1.5, mean = time / frames;
    // One long frame says nothing, but when nearly every second one is late, half a second is enough.
    if ((time > 0.5 && tardy > frames * 0.4) || (full && mean > 1 / 42)) { this.clear(); if (this.trust < 0) this.measure(true); return; }
    if (!full) return;
    this.clear();
    if (mean > 1 / 57 || this.ratio >= this.limit - 0.02) return;
    // A computer that has always kept up may simply try. The others are measured first, now and then.
    if (!this.weak) this.raise(1.2); else if (this.wait < 0) { this.wait = 4; this.measure(false); }
  }
  clear() { this.frames = this.time = this.tardy = 0; }
  measure(late) { this.late = late; this.ask = 3; this.cost = 0; }
  judge(seconds) {
    if (!this.ask) return;
    this.cost += seconds / 3;
    if (--this.ask) return;
    this.price = this.cost / this.ratio ** 2;
    if (!this.late) return this.room(this.cost, SLOW);
    const hopeless = this.cost > 0.1;
    if (hopeless && this.ratio <= this.min) { if (this.bad) this.fail(); this.bad = true; return; }
    this.bad = false;
    // While a scene is being prepared (`busy`), that work is what makes frames late.
    if (this.cost < (this.busy ? 0.024 : SLOW)) { this.trust = 10; return this.room(this.cost); }
    this.weak = true; this.cap = this.ratio * 0.9; this.rest = 20;
    this.set(hopeless ? this.min : Math.max(this.min, this.ratio * (this.cost > 0.04 ? 0.6 : 0.82)));
  }
  get limit() { return this.rest > 0 ? this.cap : this.max; }
  // Goes to the resolution that a frame of this length leaves room for.
  room(seconds, goal = FINE) { if (seconds > 0) { this.price = seconds / this.ratio ** 2; this.raise(Math.sqrt(goal / seconds)); } }
  raise(by) { this.set(Math.max(this.ratio, Math.min(this.limit, this.ratio * by))); }
  set(ratio) { if (Math.abs(ratio - this.ratio) > 0.02) this.apply((this.ratio = ratio)); }
  // The engine, the flame over a scene and the scene itself are not the same amount of work. So each goes
  // on with the resolution that it had the last time, and starts with the engine's. The flame is the most
  // work of all, so where the engine could not be drawn at its sharpest, it starts lower.
  turn(part) {
    if (part === this.part) return;
    const { ratio, cap, rest, trust, price, max, min } = this;
    this.still(false); this.known[this.part] = { ratio, cap, rest, trust, price };
    const engine = this.known.near ?? this.known.home, first = part === 'flame' && engine.price && engine.ratio < max - 0.02 ? Math.max(min, engine.ratio * 0.65) : engine.ratio;
    const next = this.known[part] ?? { ratio: first, cap: max, rest: 0, trust: 0, price: engine.price };
    Object.assign(this, { part, cap: next.cap, rest: next.rest, trust: next.trust, price: next.price, ask: 0 }); this.clear();
    this.set(next.ratio);
  }
  // A picture in which nothing moves is drawn only once, so it may take longer and can be sharper.
  get best() { return Math.min(this.max, Math.sqrt(ONCE / this.price)); }
  get blurred() { return !this.crisp && this.ratio < this.best * 0.9; }
  still(on) { if (on ? this.blurred : this.crisp) { this.crisp = on; this.apply(on ? this.best : this.ratio); } }
}

const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
export { make };

const mediaUrl = (src) => new URL(`media/${src}`, import.meta.url).href;

// Line icons, drawn on a 20 by 20 grid in the colour of the text around them.
const ICONS = {
  down: 'M10 3.5v13M4.5 11l5.5 5.5 5.5-5.5', left: 'M16.5 10h-13M9 4.5 3.5 10 9 15.5', right: 'M3.5 10h13M11 4.5l5.5 5.5-5.5 5.5',
  out: 'M6 14 14.5 5.5M7 5.5h7.5V13', mail: 'M2.5 4.5h15v11h-15zM3 5l7 6 7-6', link: 'M4 8v8M4 4v.5M8.5 16v-4.5c0-4 7-4.5 7 0V16M8.5 8v8',
  less: 'M12.2 4.5 6.7 10l5.5 5.5', more: 'M7.8 4.5l5.5 5.5-5.5 5.5', size: 'M2.5 10h15M6 6.5 2.5 10 6 13.5M14 6.5l3.5 3.5-3.5 3.5',
  turn: 'M3 10c0-2 3.1-3.5 7-3.5s7 1.5 7 3.5-3.1 3.5-7 3.5H8M10.5 11 8 13.5l2.5 2.5',
  move: 'M10 2.5v15M2.5 10h15M7.5 5 10 2.5 12.5 5M7.5 15l2.5 2.5 2.5-2.5M5 7.5 2.5 10 5 12.5M15 7.5l2.5 2.5-2.5 2.5',
  air: 'M2.5 7.5h9.5a2.2 2.2 0 1 0-2-3.2M2.5 11h13a2.2 2.2 0 1 1-2 3.2M2.5 14.5h6', drop: 'M10 2.5c3 4 5 6.2 5 9a5 5 0 0 1-10 0c0-2.8 2-5 5-9z',
  undo: 'M7.5 4l-4 4 4 4M3.5 8h8.2a4.4 4.4 0 0 1 0 8.8H8', larger: 'M11.5 3.5h5v5M16.5 3.5l-5.5 5.5M8.5 16.5h-5v-5M3.5 16.5 9 11', cross: 'M5 5l10 10M15 5 5 15',
  loud: 'M3 7.5v5h3l4 3.5V4L6 7.5zM13 7.5c1.3 1.4 1.3 3.6 0 5M15.2 5.2c2.7 2.7 2.7 6.9 0 9.6', mute: 'M3 7.5v5h3l4 3.5V4L6 7.5zM13.2 8l4 4M17.2 8l-4 4',
};
export const icon = (name) => `<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

// A picture is only fetched when it is about to be seen, and large ones come in the size that the window needs.
export function picture({ src, w, h, alt, small }, props = {}) {
  const set = small ? { sizes: 'auto, (min-width: 900px) 60vw, 100vw', srcset: `${mediaUrl(src.replace('.webp', '-s.webp'))} ${small}w, ${mediaUrl(src)} ${w}w` } : {};
  return make('img', { loading: 'lazy', decoding: 'async', width: w, height: h, alt, ...set, src: mediaUrl(src), ...props });
}

// A picture or a film that opens in a large view when it is clicked; see large.js.
export function zoom(el, { w, h }) {
  const b = make('button', { type: 'button', className: 'zoom', title: 'Enlarge' }, el); b.setAttribute('aria-haspopup', 'dialog'); b.style.setProperty('--ratio', (w / h).toFixed(3));
  b.insertAdjacentHTML('beforeend', icon('larger'));
  return b;
}

// Films load and run only while they are on screen. Where motion is not wanted, the reader starts them.
const film = new IntersectionObserver((list) => {
  for (const { target: v, isIntersecting } of list) {
    if (isIntersecting) v.poster ||= mediaUrl(v.dataset.poster);
    if (!v.controls) { if (isIntersecting) v.play().catch(() => {}); else v.pause(); }
  }
}, { rootMargin: '200px' });

// One block of a case study as an element: p, h3, figure (picture, picture grid or video).
export function block(item) {
  switch (item.type) {
    case 'p': return make('p', { textContent: item.text });
    case 'note': return make('p', { className: 'note', textContent: item.text });
    case 'h': return make('h3', { textContent: item.text });
    case 'img': return make('figure', { className: 'shot' }, zoom(picture(item), item));
    case 'grid': return make('figure', { className: 'shots' }, ...item.items.map((i) => zoom(picture(i), i)));
    case 'video': {
      const v = make('video', { muted: true, loop: true, controls: reduced.matches, playsInline: true, preload: 'none', width: item.w, height: item.h });
      v.setAttribute('aria-label', item.alt); v.dataset.poster = item.poster;
      v.append(make('source', { src: mediaUrl(item.src), type: 'video/mp4' }));
      film.observe(v);
      return make('figure', { className: 'shot film' }, v.controls ? v : zoom(v, item));
    }
  }
}

export function metaList(project) {
  return make('dl', { className: 'meta' }, ...Object.entries(project.meta).map(([k, v]) => make('div', {}, make('dt', { textContent: k }), make('dd', { textContent: v }))));
}
