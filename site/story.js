// Keeps a project's animation in step with its text. The animation of a scene is a list of chapters, one
// for each part of the text, and a chapter is a list of steps: [where the step ends on the timeline of
// the scene, how many seconds it takes at its own pace, the words of the text that it shows]. Those words
// are marked in the text for as long as the step is on. Scrolling through a part of the text runs its
// steps one after the other, and behind every step there is a stretch in which nothing moves, so that
// it can be looked at and read about. A scene can have an intro as well: it plays by itself when the
// project is opened, and is the time from -1 to 0 on the timeline.
import { clamp, lerp, inv, damp } from './kit.js';

const SECOND = 122, SHORT = 190, LONG = 720, REST = 170;  // pixels of scrolling: for a second of a step, for a step at least and at most, for a rest at least
const LEAD = 30;                                          // before the first step begins
const PAUSE = 1.2;                                        // seconds of rest behind a step, also for those who scroll fast
const FAST = 1.45, FREE = 1;                              // how much faster than its own pace a step may follow the scrolling, and its pace once that stops
const LATE = 4.5, HURRY = 500, VEIL = 0.55;               // seconds that it may fall behind, the speed in pixels a second that counts as scrolling on, and how long a cut takes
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

// The words of a step, as an element of the text that can be marked.
function find(part, words) {
  const had = [...part.querySelectorAll('.said')].find((s) => s.textContent === words); if (had) return had;
  for (let n, walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT); (n = walk.nextNode()); ) {
    const i = n.data.indexOf(words); if (i < 0) continue;
    const at = n.splitText(i), s = document.createElement('span'); at.splitText(words.length); s.className = 'said'; at.replaceWith(s); s.append(at); return s;
  }
  return null;
}

export class Story {
  constructor() { this.zones = []; this.reset(); }
  // Back to the first moment of the animation. `there` says whether it has arrived where the text is, and
  // `veil` how much of the picture from before a cut is still to be seen.
  reset() { Object.assign(this, { now: 0, speed: 0, seen: 0, down: true, back: 0, quiet: 9, pace: 0, t: -1, part: 0, there: true, fresh: true, cut: false, veil: 0 }); this.mark(null); }
  mark(words) { if (words === this.said) return; this.said?.classList.remove('on'); words?.classList.add('on'); this.said = words; }

  // Works out which scroll position belongs to which step. A part whose text is too short for its steps
  // becomes longer, and the text stands still in the middle while they run. `view` is the height of the
  // window, `top` where the text begins to be in view, and `line` where a heading counts as read. `intro`
  // is how many seconds the intro takes. Without chapters the text is left as it is.
  lay(article, chapters, { view, top, line, intro = 0 }) {
    const parts = [...article.querySelectorAll('.part')], holds = parts.map((p) => p.firstElementChild), tall = holds.map((h) => h.offsetHeight), foot = article.lastElementChild.offsetHeight, last = parts.length - 1;
    const plan = chapters && deal(chapters, tall);
    parts.forEach((p, i) => {
      const least = plan ? need(plan[i]) + (i ? 0 : line + LEAD - article.offsetTop - p.offsetTop) + (i === last ? view - line - foot * 0.5 : 0) : 0, more = least > tall[i] + 1;
      p.style.minHeight = more ? `${Math.ceil(least)}px` : '';
      holds[i].style.top = more ? `${Math.round(tall[i] > view - top - 24 ? view - tall[i] - 24 : lerp(top, view - tall[i], 0.4))}px` : '';
    });
    if (!plan) { this.zones = []; this.mark(null); return; }
    const from = parts.map((p, i) => (i ? article.offsetTop + p.offsetTop - line : LEAD)), end = article.offsetTop + article.offsetHeight - view - foot * 0.5;
    let t = 0, c = 0;
    this.zones = plan.flatMap((steps, i) => {
      const room = Math.max(1, (i < last ? from[i + 1] : end) - from[i]), run = steps.reduce((sum, [, s]) => sum + way(s), 0), rest = Math.max(0, room - run) / Math.max(1, steps.length), tight = Math.min(1, room / run);
      let y = from[i];
      return steps.map(([to, s, words]) => { const zone = { y0: y, y1: y + way(s) * tight, t0: t, t1: to, c0: c, c1: c + s, said: words ? find(parts[i], words) ?? find(article, words) : null }; y = zone.y1 + rest; t = to; c += s + PAUSE; return zone; });
    });
    this.zones.unshift({ y0: -2, y1: -1, t0: -1, t1: 0, c0: -Math.max(0.02, intro) - 0.01, c1: -0.01 });
  }
  // The step that belongs to a scroll position, by its number. The intro is number 0.
  at(y) { const z = this.zones; let i = z.length - 1; while (i > 0 && z[i].y0 > y) i--; return i; }

  // The animation runs after the scroll position, but never so fast that a step cannot be followed. Once it
  // is several steps behind, it is cut to the step that the reader has come to, and shows that one from its
  // beginning: `cut` announces this one picture ahead. A step that has begun does not stop half way: when
  // the scrolling stops, it runs on to its end. Returns the place on the timeline of the scene.
  follow(dt, y) {
    const zones = this.zones; if (!zones.length) return this.t;
    if (this.fresh) { this.fresh = false; this.now = zones[0].c0; this.seen = y; }
    const moved = y - this.seen; this.seen = y; this.pace = damp(this.pace, Math.abs(moved) / dt, 9, dt); this.veil = Math.max(0, this.veil - dt / VEIL);
    if (Math.abs(moved) > 0.3) { this.quiet = 0; if (moved > 0 === this.down) this.back = 0; else if ((this.back += Math.abs(moved)) > 24) { this.down = !this.down; this.back = 0; } } else this.quiet += dt;
    const i = this.at(y), z = zones[i], next = zones[i + 1], u = inv(z.y0, z.y1, y);
    let goal = lerp(z.c0, z.c1, u);
    if (u === 1 && next) goal = i ? lerp(z.c1, next.c0, inv(z.y1, next.y0, y)) : z.c1;
    if (u > 0 && u < 1) {
      const on = u < 0.1 ? z.c0 : u > 0.9 || this.down ? z.c1 : z.c0;
      // What has already run on by itself is not taken back by scrolling on.
      if (this.quiet > 0.18) goal = on; else if (this.down ? this.now > goal && this.now <= z.c1 : this.now < goal && this.now >= z.c0) goal = this.now;
    }
    const lag = goal - this.now, far = Math.abs(lag), late = far > LATE * (this.pace < HURRY ? 1 : 3) && (lag < 0 || z.c0 > this.now + 1);
    if (this.cut) { this.cut = false; if (late) Object.assign(this, { now: lag > 0 ? z.c0 : goal, speed: 0, veil: 1, there: false }); this.tell(); return this.t; }
    if (late && !this.veil) this.cut = true;
    // Between two steps nothing moves, so nobody who scrolls on has to wait for that to be over.
    const resting = zones.some((a, k) => this.now >= a.c1 && this.now < (zones[k + 1]?.c0 ?? 0)), top = this.quiet > 0.18 && far < z.c1 - z.c0 + 0.01 ? Math.max(FREE, Math.abs(this.speed) * 0.96) : resting ? 4 : FAST + 0.15 * Math.min(4, Math.max(0, far - 2));
    // What is made up in a rest does not carry over into the step behind it.
    this.speed = clamp(damp(this.speed, clamp(lag * 6, -top, top), 9, dt), -top, top);
    const then = this.now + this.speed * dt;
    this.now = (goal - then) * lag < 0 || far < 0.002 ? goal : then; this.there = this.now === goal;
    this.tell();
    return this.t;
  }
  // Place on the timeline, and how much of the current step is done.
  tell() {
    const z = this.zones, c = this.now; let i = z.length - 1; while (i > 0 && z[i].c0 >= c - 1e-6) i--;
    this.part = inv(z[i].c0, z[i].c1, c); this.t = lerp(z[i].t0, z[i].t1, this.part); this.mark(z[i].said ?? null);
  }
}
