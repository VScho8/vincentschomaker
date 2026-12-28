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
const FINE = 0.0105, SLOW = 0.013;                        // seconds to draw a frame
export class Quality {
  constructor(apply, fail, { max = Math.min(devicePixelRatio, 1.75), min = 0.6 } = {}) {
    Object.assign(this, { apply, fail, max, min, ratio: Math.min(max, 1.25), cap: max, rest: 0, trust: 0, frames: 0, time: 0, ask: 0, cost: 0, bad: false });
    apply(this.ratio);
  }
  tick(dt) {
    this.rest -= dt; this.trust -= dt;
    if (this.ask) return;
    this.time += dt;
    if (++this.frames < 40 && this.time < 1.5) return;
    const mean = this.time / this.frames;
    this.frames = this.time = 0;
    if (mean < 1 / 57) this.raise(1.2); else if (mean > 1 / 42 && this.trust < 0) { this.ask = 3; this.cost = 0; }
  }
  judge(seconds) {
    this.cost += seconds / 3;
    if (--this.ask) return;
    const hopeless = this.cost > 0.1;
    if (hopeless && this.ratio <= this.min) { if (this.bad) this.fail(); this.bad = true; return; }
    this.bad = false;
    if (this.cost < SLOW) { this.trust = 10; return this.room(this.cost); }
    this.cap = this.ratio * 0.9; this.rest = 20;
    this.set(hopeless ? this.min : Math.max(this.min, this.ratio * (this.cost > 0.04 ? 0.6 : 0.82)));
  }
  // Goes to the resolution that a frame of this length leaves room for.
  room(seconds) { if (seconds > 0) this.raise(Math.sqrt(FINE / seconds)); }
  raise(by) { this.set(Math.max(this.ratio, Math.min(this.rest > 0 ? this.cap : this.max, this.ratio * by))); }
  set(ratio) { if (Math.abs(ratio - this.ratio) > 0.02) this.apply((this.ratio = ratio)); }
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
  less: 'M12.2 4.5 6.7 10l5.5 5.5', more: 'M7.8 4.5l5.5 5.5-5.5 5.5',
  turn: 'M3 10c0-2 3.1-3.5 7-3.5s7 1.5 7 3.5-3.1 3.5-7 3.5H8M10.5 11 8 13.5l2.5 2.5',
  move: 'M10 2.5v15M2.5 10h15M7.5 5 10 2.5 12.5 5M7.5 15l2.5 2.5 2.5-2.5M5 7.5 2.5 10 5 12.5M15 7.5l2.5 2.5-2.5 2.5',
  air: 'M2.5 7.5h9.5a2.2 2.2 0 1 0-2-3.2M2.5 11h13a2.2 2.2 0 1 1-2 3.2M2.5 14.5h6', drop: 'M10 2.5c3 4 5 6.2 5 9a5 5 0 0 1-10 0c0-2.8 2-5 5-9z',
  loud: 'M3 7.5v5h3l4 3.5V4L6 7.5zM13 7.5c1.3 1.4 1.3 3.6 0 5M15.2 5.2c2.7 2.7 2.7 6.9 0 9.6', mute: 'M3 7.5v5h3l4 3.5V4L6 7.5zM13.2 8l4 4M17.2 8l-4 4',
};
export const icon = (name) => `<svg class="icon" viewBox="0 0 20 20" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

// A picture is only fetched when it is about to be seen, and large ones come in the size that the window needs.
export function picture({ src, w, h, alt, small }, props = {}) {
  const set = small ? { sizes: 'auto, (min-width: 900px) 53vw, 100vw', srcset: `${mediaUrl(src.replace('.webp', '-s.webp'))} ${small}w, ${mediaUrl(src)} ${w}w` } : {};
  return make('img', { loading: 'lazy', decoding: 'async', width: w, height: h, alt, ...set, src: mediaUrl(src), ...props });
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
    case 'img': return make('figure', { className: 'shot' }, picture(item));
    case 'grid': return make('figure', { className: 'shots' }, ...item.items.map((i) => picture(i)));
    case 'video': {
      const v = make('video', { muted: true, loop: true, controls: reduced.matches, playsInline: true, preload: 'none', width: item.w, height: item.h });
      v.setAttribute('aria-label', item.alt); v.dataset.poster = item.poster;
      v.append(make('source', { src: mediaUrl(item.src), type: 'video/mp4' }));
      film.observe(v);
      return make('figure', { className: 'shot film' }, v);
    }
  }
}

export function metaList(project) {
  return make('dl', { className: 'meta' }, ...Object.entries(project.meta).map(([k, v]) => make('div', {}, make('dt', { textContent: k }), make('dd', { textContent: v }))));
}
