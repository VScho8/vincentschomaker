// Small helpers every draft shares: easing, scroll maths, quality scaling and the case-study text.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (a, b, x) => { const t = inv(a, b, x); return t * t * (3 - 2 * t); };
// Frame-rate independent easing towards a target.
export const damp = (now, target, speed, dt) => lerp(now, target, 1 - Math.exp(-speed * dt));

export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const coarse = matchMedia('(pointer: coarse)');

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

// How far the page has scrolled, 0 at the top and 1 at the bottom.
export const pageProgress = () => {
  const room = document.documentElement.scrollHeight - innerHeight;
  return room > 0 ? clamp(scrollY / room) : 0;
};

// How far a tall section has scrolled through the window, 0 when its top meets the
// top of the window and 1 when its bottom meets the bottom.
export const sectionProgress = (el) => {
  const r = el.getBoundingClientRect();
  const room = r.height - innerHeight;
  return room > 0 ? clamp(-r.top / room) : clamp(0.5 - r.top / innerHeight);
};

// Lowers the drawing resolution when frames run long, and raises it again when there is room.
export class Quality {
  constructor(apply, { max = Math.min(devicePixelRatio, 1.75), min = 0.6 } = {}) {
    Object.assign(this, { apply, max, min, ratio: Math.min(max, 1.25), frames: 0, time: 0 });
    apply(this.ratio);
  }
  tick(dt) {
    if (dt > 0.25) return; // the tab was in the background
    this.time += dt;
    if (++this.frames < 40) return;
    const mean = this.time / this.frames;
    this.frames = this.time = 0;
    let next = this.ratio;
    if (mean > 1 / 42) next = Math.max(this.min, this.ratio * 0.82);
    else if (mean < 1 / 57) next = Math.min(this.max, this.ratio * 1.08);
    if (Math.abs(next - this.ratio) > 0.02) this.apply((this.ratio = next));
  }
}

const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
export { make };

const MEDIA = 'media/';
export const mediaUrl = (src) => MEDIA + src;

export function picture(item, props = {}) {
  return make('img', { src: mediaUrl(item.src), width: item.w, height: item.h, alt: item.alt, decoding: 'async', ...props });
}

// One block of a case study as an element: p, h3, figure (picture, picture grid or video).
export function block(item) {
  switch (item.type) {
    case 'p': return make('p', { textContent: item.text });
    case 'draft': return make('p', { className: 'draft', textContent: item.text });
    case 'note': return make('p', { className: 'note', textContent: item.text });
    case 'h': return make('h3', { textContent: item.text });
    case 'img': return make('figure', { className: 'shot' }, picture(item));
    case 'grid': return make('figure', { className: 'shots' }, ...item.items.map((i) => picture(i)));
    case 'video': {
      const v = make('video', { muted: true, loop: true, autoplay: true, playsInline: true, preload: 'metadata', poster: mediaUrl(item.poster), width: item.w, height: item.h });
      v.setAttribute('aria-label', item.alt);
      v.append(make('source', { src: mediaUrl(item.src), type: 'video/mp4' }));
      return make('figure', { className: 'shot film' }, v);
    }
  }
}

export function caseBody(project) {
  const out = document.createDocumentFragment();
  out.append(...project.body.map(block));
  return out;
}

export function metaList(project) {
  return make('dl', { className: 'meta' }, ...Object.entries(project.meta).map(([k, v]) => make('div', {}, make('dt', { textContent: k }), make('dd', { textContent: v }))));
}
