// Keeps a project's animation in step with its text. The animation of a scene is a list of chapters, one
// for each part of the text, and a chapter is a list of steps: [where the step ends on the timeline of
// the scene, how many seconds it takes at its own pace]. Scrolling through a part of the text runs its
// steps one after the other, and behind every step there is a stretch in which nothing moves, so that
// it can be looked at and read about.
import { clamp, lerp, inv, damp } from './kit.js';

const SECOND = 76, SHORT = 120, LONG = 270, REST = 130;   // pixels of scrolling: for a second of a step, for a step at least and at most, for a rest at least
const LEAD = 30;                                          // before the first step begins
const PAUSE = 1.2;                                        // seconds of rest behind a step, also for those who scroll fast
const FAST = 2.1, FREE = 1.1;                             // how much faster than its own pace a step may follow the scrolling, and its pace once that stops
const way = (seconds) => clamp(seconds * SECOND, SHORT, LONG), need = (steps) => steps.reduce((sum, [, s]) => sum + way(s) + REST, 0);

// If the text has more or fewer parts than the animation has chapters, the steps are dealt out evenly.
function deal(chapters, heights) {
  if (chapters.length === heights.length) return chapters;
  const steps = chapters.flat(), all = heights.reduce((a, b) => a + b, 0), out = heights.map(() => []);
  let i = 0, end = heights[0];
  steps.forEach((step, k) => { while (i < heights.length - 1 && ((k + 0.5) / steps.length) * all > end) end += heights[++i]; out[i].push(step); });
  return out;
}

// Runs a change that gives the text other measures, and puts the line that is being read back in its
// place: a little below the top of the text, which on narrow windows is the lower edge of the animation.
export function keep(article, split, change) {
  const reading = () => (split ? innerHeight * 0.3 : parseFloat(getComputedStyle(article).paddingTop) + 60), top = (el) => el.getBoundingClientRect().top, by = (y) => scrollBy({ top: y, behavior: 'instant' }), line = reading();
  const parts = [...article.querySelectorAll('.part')], part = parts.findLast((p) => top(p) <= line) ?? parts[0], hold = part.firstElementChild, slack = () => part.offsetHeight - hold.offsetHeight;
  // Text that stands still while the animation runs keeps its place in that stretch.
  const shift = top(hold) - top(part);
  if (shift > 1) { const done = shift / slack(); change(); return by(top(part) + done * slack() - (parseFloat(hold.style.top) || reading() - 60)); }
  const el = [...hold.children].findLast((e) => top(e) <= line) ?? hold.firstElementChild, done = Math.min(1, (line - top(el)) / el.offsetHeight);
  change(); by(top(el) + done * el.offsetHeight - reading());
}

export class Story {
  constructor() { this.zones = []; this.reset(); }
  // Back to the first moment of the animation. `there` says whether it has arrived where the text is.
  reset() { Object.assign(this, { now: 0, speed: 0, seen: 0, down: true, back: 0, quiet: 9, t: 0, part: 1, there: true }); }

  // Works out which scroll position belongs to which step. A part whose text is too short for its steps
  // becomes longer, and the text stands still in the middle while they run. `view` is the height of the
  // window, `top` where the text begins to be in view, and `line` where a heading counts as read. Without
  // chapters the text is left as it is.
  lay(article, chapters, { view, top, line }) {
    const parts = [...article.querySelectorAll('.part')], holds = parts.map((p) => p.firstElementChild), tall = holds.map((h) => h.offsetHeight), foot = article.lastElementChild.offsetHeight, last = parts.length - 1;
    const plan = chapters && deal(chapters, tall);
    parts.forEach((p, i) => {
      const least = plan ? need(plan[i]) + (i ? 0 : line + LEAD - article.offsetTop - p.offsetTop) + (i === last ? view - line - foot * 0.5 : 0) : 0, more = least > tall[i] + 1;
      p.style.minHeight = more ? `${Math.ceil(least)}px` : '';
      holds[i].style.top = more ? `${Math.round(tall[i] > view - top - 24 ? view - tall[i] - 24 : lerp(top, view - tall[i], 0.4))}px` : '';
    });
    if (!plan) { this.zones = []; return; }
    const from = parts.map((p, i) => (i ? article.offsetTop + p.offsetTop - line : LEAD)), end = article.offsetTop + article.offsetHeight - view - foot * 0.5;
    let t = 0, c = 0;
    this.zones = plan.flatMap((steps, i) => {
      const room = Math.max(1, (i < last ? from[i + 1] : end) - from[i]), run = steps.reduce((sum, [, s]) => sum + way(s), 0), rest = Math.max(0, room - run) / Math.max(1, steps.length), tight = Math.min(1, room / run);
      let y = from[i];
      return steps.map(([to, s]) => { const zone = { y0: y, y1: y + way(s) * tight, t0: t, t1: to, c0: c, c1: c + s }; y = zone.y1 + rest; t = to; c += s + PAUSE; return zone; });
    });
  }
  // The step that belongs to a scroll position, by its number.
  at(y) { const z = this.zones; let i = z.length - 1; while (i > 0 && z[i].y0 > y) i--; return i; }
  // Goes to where the animation should be at this scroll position, at once.
  jump(y) { this.seen = y; this.speed = 0; if (this.zones.length) { const z = this.zones[this.at(y)]; this.now = y < z.y0 ? z.c0 : z.c1; this.tell(); } }

  // The animation runs after the scroll position, but never so fast that a step cannot be followed, unless
  // it is several steps behind. A step that has begun does not stop half way: when the scrolling
  // stops, it runs on to its end. Returns the place on the timeline of the scene.
  follow(dt, y) {
    if (!this.zones.length) return this.t;
    const moved = y - this.seen; this.seen = y;
    if (Math.abs(moved) > 0.3) { this.quiet = 0; if (moved > 0 === this.down) this.back = 0; else if ((this.back += Math.abs(moved)) > 24) { this.down = !this.down; this.back = 0; } } else this.quiet += dt;
    const i = this.at(y), z = this.zones[i], next = this.zones[i + 1], u = inv(z.y0, z.y1, y);
    let goal = lerp(z.c0, z.c1, u);
    if (u === 1 && next) goal = lerp(z.c1, next.c0, inv(z.y1, next.y0, y));
    if (u > 0 && u < 1) {
      const on = u < 0.1 ? z.c0 : u > 0.9 || this.down ? z.c1 : z.c0;
      // What has already run on by itself is not taken back by scrolling on.
      if (this.quiet > 0.18) goal = on; else if (this.down ? this.now > goal && this.now <= z.c1 : this.now < goal && this.now >= z.c0) goal = this.now;
    }
    const lag = goal - this.now, far = Math.abs(lag), top = this.quiet > 0.18 && far < z.c1 - z.c0 + 0.01 ? Math.max(FREE, Math.abs(this.speed) * 0.96) : FAST + 1.4 * Math.max(0, far - 3);
    this.speed = damp(this.speed, clamp(lag * 6, -top, top), 9, dt);
    const then = this.now + this.speed * dt;
    this.now = (goal - then) * lag < 0 || far < 0.002 ? goal : then; this.there = this.now === goal;
    this.tell();
    return this.t;
  }
  // Place on the timeline, and how much of the current step is done.
  tell() {
    const z = this.zones, c = this.now; let i = z.length - 1; while (i > 0 && z[i].c0 >= c - 1e-6) i--;
    this.part = inv(z[i].c0, z[i].c1, c); this.t = lerp(z[i].t0, z[i].t1, this.part);
  }
}
