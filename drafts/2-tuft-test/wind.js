// Everything that moves the air: the slider, the pointer, a press, the scroll and gusts.
// The result is one plain object that the flow solver reads each frame.

import { clamp, damp, lerp } from './shared/kit.js';

const FORCE = ['Calm', 'Light breeze', 'Steady wind', 'Strong wind', 'Gale'];

export class Wind {
  constructor(slider) {
    this.slider = slider;
    this.level = slider.value / 100;
    this.gust = 0; // extra wind from an opening, a closing or the intro, in px/s
    this.scroll = 0; // smoothed scroll speed, px/s
    this.drift = 0;
    this.seen = null; // where the pointer was last seen
    this.hand = { x0: 0, y0: 0, x: -999, y: -999, vx: 0, vy: 0, reach: 104, grip: 0, stir: 0 };
    this.ring = { x: 0, y: 0, r: 0, k: 0, age: 9 };
    this.whirl = { x: 0, y: 0, r: 260, k: 0, on: false };
    this.air = { shift: 0, drift: 0, gusty: 0, windX: 0, windY: 0, hand: this.hand, ring: this.ring, whirl: this.whirl, letters: null, lettersAt: { x: 0, y: 0, w: 0, h: 0 } };
    this.say();
    slider.addEventListener('input', () => { this.level = slider.value / 100; this.say(); });
    this.listen();
  }

  say() { this.slider.setAttribute('aria-valuetext', FORCE[Math.min(4, Math.floor(this.level * 5))]); }

  get steady() { return 10 + 860 * this.level ** 1.65; }
  // Wind along the page plus the scroll, as one speed. Headlines lean by this.
  get speed() { return Math.abs(this.air.windX) + Math.abs(this.scroll) * .3; }

  listen() {
    const at = (x, y, jump) => {
      if (!this.seen || jump) Object.assign(this.hand, { x, y, x0: x, y0: y, vx: 0, vy: 0 });
      this.seen = { x, y };
    };
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') at(e.clientX, e.clientY); }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { this.seen = null; });
    addEventListener('touchstart', (e) => at(e.touches[0].clientX, e.touches[0].clientY, true), { passive: true });
    addEventListener('touchmove', (e) => at(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    addEventListener('touchend', () => { this.seen = null; }, { passive: true });
    addEventListener('pointerdown', (e) => {
      if (!e.target.closest?.('button, a, input, form')) this.puff(e.clientX, e.clientY);
    }, { passive: true });
  }

  puff(x, y) { Object.assign(this.ring, { x, y, r: 0, k: 1, age: 0 }); }

  whirlAt(rect) {
    this.whirl.on = !!rect;
    if (rect) Object.assign(this.whirl, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, r: Math.max(150, rect.width * .42) });
  }

  update(dt, shift) {
    const { hand, ring, whirl, air } = this;
    this.scroll = damp(this.scroll, clamp(shift / dt, -4000, 4000), 9, dt);

    hand.x0 = hand.x; hand.y0 = hand.y;
    const to = this.seen;
    let vx = 0, vy = 0;
    if (to) {
      vx = (to.x - hand.x) / dt; vy = (to.y - hand.y) / dt;
      const v = Math.hypot(vx, vy), most = Math.min(1, 2300 / Math.max(v, 1));
      vx *= most; vy *= most;
      hand.x = to.x; hand.y = to.y;
    }
    const mix = 1 - Math.exp(-26 * dt);
    hand.vx = lerp(hand.vx, vx, mix); hand.vy = lerp(hand.vy, vy, mix);
    const v = Math.hypot(hand.vx, hand.vy);
    hand.stir = clamp(v / 700);
    hand.grip = to ? (1 - Math.exp(-14 * dt)) * clamp(v / 120) * 2 : 0;
    hand.grip = Math.min(hand.grip, .85);

    ring.age += dt;
    ring.r = 430 * (1 - Math.exp(-3.1 * ring.age));
    ring.k = ring.age < .85 ? (1 - ring.age / .85) ** 1.2 : 0;

    whirl.k = damp(whirl.k, whirl.on ? 5200 : 0, 4, dt);

    const steady = this.steady;
    this.drift += (steady * .75 + this.gust * .8 + 26) * dt;
    Object.assign(air, {
      shift, drift: this.drift, gusty: lerp(.95, .5, this.level),
      windX: steady + this.gust, windY: clamp(-this.scroll * .32, -760, 760),
    });
    return air;
  }
}
