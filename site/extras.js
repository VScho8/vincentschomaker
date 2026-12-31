// Things a visitor can do but never has to: turn a part, move a machine, dye the plastic, rev the
// engine, hear it. Nothing on the page waits for any of them.
import * as THREE from 'three';
import { clamp, damp, coarse, icon, make } from './kit.js';
import { EngineSound } from './sound.js';

const html = document.documentElement, $ = (s) => document.querySelector(s), OWN = 'a, button, video, dialog, .bar, .grip, .caption';

export class Extras {
  // `space` tells the size of the window and the part of it that a scene has for itself.
  constructor(space) {
    Object.assign(this, { space, live: null, mode: '', spin: 0, speed: 0, revs: 0, dip: 0, cut: 0, held: false, loud: false, keys: 0, tick: 0, over: false });
    this.at = new THREE.Vector2(); this.caster = new THREE.Raycaster();
    this.hint = $('.hint'); this.act = $('.act'); this.needles = document.querySelectorAll('.needle');
    addEventListener('pointerdown', (e) => this.down(e));
    addEventListener('pointermove', (e) => this.move(e), { passive: true });
    for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => this.release());
    addEventListener('keydown', (e) => { if (e.altKey || e.ctrlKey || e.metaKey) return; const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (way && this.turnable) { this.keys = way; this.used(); } });
    addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) this.keys = 0; });
    this.act.addEventListener('click', () => this.live?.made.action?.run());

    const hold = (on) => (e) => { if (e.key && (e.repeat || (e.key !== ' ' && e.key !== 'Enter'))) return; this.held = on; };
    for (const rev of document.querySelectorAll('.rev')) {
      for (const type of ['pointerdown', 'keydown']) rev.addEventListener(type, hold(true));
      for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) rev.addEventListener(type, hold(false));
      rev.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    const sound = $('.sound');
    sound.addEventListener('click', () => {
      this.loud = !this.loud; sound.setAttribute('aria-pressed', this.loud);
      if (this.loud) (this.noise ??= new EngineSound()).start().catch(() => { this.loud = false; sound.remove(); }); else this.noise.stop();
    });
  }

  // May the part on show be turned at this point of its animation?
  get turnable() { const l = this.live; return !!l?.made.turns && l.t >= l.made.turns[0] && l.t <= l.made.turns[1]; }
  used() { if (this.live) this.live.made.tried = true; }
  ray(e) { const { W, H } = this.space(); this.caster.setFromCamera(this.at.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2), this.live.made.camera); return this.caster.ray; }
  // Is the pointer on the scene, and not on the text or a button?
  inside(e) { const { room } = this.space(); return e.clientX < room.x + room.w && e.clientY < room.cut && !e.target.closest?.(OWN); }

  down(e) {
    if (!this.live || e.button || !this.inside(e)) return;
    const { made } = this.live;
    if (made.grab && e.pointerType !== 'touch' && made.grab(this.ray(e))) this.mode = 'move';
    else if (this.turnable) this.mode = 'turn';
    else return;
    this.x = e.clientX; this.speed = 0; html.classList.add('holding');
  }
  move(e) {
    if (!this.live) return;
    const { made } = this.live, dx = e.clientX - (this.x ?? e.clientX); this.x = e.clientX;
    if (this.mode === 'turn') { const by = (dx / Math.min(900, this.space().W)) * 5; this.spin += by; this.speed = this.speed * 0.6 + by * 24; this.used(); }
    else if (this.mode === 'move') { made.drag(this.ray(e)); this.used(); }
    else if (e.pointerType !== 'touch' && this.inside(e)) {
      if (made.over && ++this.tick % 4 === 0) this.over = made.over(this.ray(e)) >= 0;
      if (made.stir) { made.stirred = (made.stirred ?? 0) + Math.abs(dx); if (made.stirred > this.space().W * 1.5) this.used(); }
    } else this.over = false;
  }
  release() { if (!this.mode) return; if (this.mode === 'move') this.live?.made.drop(); this.mode = ''; html.classList.remove('holding'); }

  // `live` is the scene that fills its room, if there is one; `stage` says how far the running
  // engine is in front, `level` how loud it is.
  update(dt, live, stage, level) {
    if (live?.made !== this.live?.made) { this.release(); this.spin = this.speed = 0; this.over = false; }
    this.live = live;
    const can = this.turnable, made = live?.made;
    if (this.mode === 'turn' && !can) this.release();
    if (this.keys && can) this.speed = damp(this.speed, this.keys * 2.2, 6, dt);
    if (this.mode !== 'turn') { this.spin += this.speed * dt; this.speed = damp(this.speed, 0, this.keys ? 0 : 2.2, dt); }
    // Scrolling on brings back the view that belongs there.
    const moved = Math.abs((live?.t ?? 0) - (this.t ?? 0)) > 1e-5; this.t = live?.t;
    if (this.mode !== 'turn' && !this.keys && (!can || moved)) this.spin = damp(this.spin, Math.PI * 2 * Math.round(this.spin / (Math.PI * 2)), can ? 2.5 : 6, dt);
    html.classList.toggle('grabbable', can || this.over);

    const text = made?.hint && !made.tried && (can || !made.turns) && !(coarse.matches && (made.stir || made.grab)) ? made.hint : '';
    if (text && this.told !== text) { this.told = text; this.hint.innerHTML = icon(made.stir ? 'air' : made.grab ? 'move' : 'turn'); this.hint.append(text); }
    this.hint.classList.toggle('on', !!text);
    const label = made?.action && live.t >= (made.action.from ?? 0) ? made.action.label : '';
    if (label && this.does !== label) { this.does = label; this.act.innerHTML = icon(made.action.icon ?? 'drop'); this.act.append(make('span', { textContent: label })); }
    this.act.classList.toggle('on', !!label);

    this.held &&= stage > 0.5;
    this.dip = damp(this.dip, this.held ? 1 : 0, 7, dt);
    // With the throttle open the engine runs up to its limiter, which takes the spark away for a moment.
    this.cut -= dt; const pull = this.held && this.cut <= 0, rpm = 900 + 6400 * (this.revs = clamp(this.revs + (pull ? 1.55 * (1.35 - this.revs) : -0.75 * (0.28 + this.revs)) * dt));
    if (this.revs > 0.985) this.cut = 0.045;
    if (stage > 0.2 && ++this.beat % 2) for (const n of this.needles) n.style.transform = `rotate(${(-120 + 0.03 * (rpm + 30 * Math.sin(this.beat * 0.7))).toFixed(1)}deg)`;
    if (this.loud) this.noise.update(rpm, this.held ? 1 : this.revs > 0.03 ? 0 : 0.13, this.cut > 0 ? 0 : 1, level);
  }
  beat = 0;
}
