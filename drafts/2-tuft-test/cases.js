// Opening a project is a gust: the page is swept away downwind while the case study blows
// in from the upwind side. Closing turns the wind around and brings the page back.

import { reduced, clamp, smooth } from './shared/kit.js';

const SECONDS = 1.35;
const GUST = 2300; // px/s

export class Cases {
  constructor({ cases, wind, tween, stage, still }) {
    Object.assign(this, { wind, tween, stage, still, busy: false });
    this.nav = document.querySelector('nav');
    this.controls = document.getElementById('wind');
    this.page = { id: 'page', root: document.getElementById('page') };
    this.views = new Map(cases.map(({ id, dialog }) => [id, { id, dialog, root: dialog.querySelector('.sheet') }]));
    this.at = this.page;

    document.addEventListener('click', (e) => {
      const from = e.target.closest('[data-open]');
      if (from) this.go(this.views.get(from.dataset.open));
      else if (e.target.closest('.close')) this.go(this.page);
    });
    for (const view of this.views.values()) {
      view.dialog.addEventListener('cancel', (e) => { e.preventDefault(); this.go(this.page); });
      // The browser may close a dialog by itself; the page then simply comes back.
      view.dialog.addEventListener('close', () => { if (this.at === view && !this.busy) this.settle(view, this.page); });
    }
  }

  async go(view) {
    if (this.busy || view === this.at) return;
    this.busy = true;
    const from = this.at, stage = this.stage(), side = view === this.page ? -1 : 1;
    const leaving = this.pieces(from.root);
    this.show(view, from);
    if (stage) {
      stage.turnTo(view);
      if (!reduced.matches) await this.fly(stage, from, view, leaving, side);
    }
    this.settle(from, view);
    this.busy = false;
  }

  // side 1 carries everything to the right, -1 to the left.
  async fly(stage, from, to, leaving, side) {
    const arriving = this.pieces(to.root), old = stage.sheetOf(from), now = stage.sheetOf(to);
    stage.ghost = old;
    now.blow = -side;
    this.place(arriving, -side, 1);
    await this.tween(SECONDS, (t) => {
      const out = clamp(t / .52), back = (1 - clamp((t - .2) / .8)) ** 2.3;
      this.place(leaving, side, out);
      this.place(arriving, -side, back);
      old.blow = side * out;
      now.blow = -side * back;
      this.wind.gust = side * GUST * smooth(0, .16, t) * (1 - smooth(.35, 1, t));
    });
    this.place(leaving, side, 0);
    old.blow = now.blow = this.wind.gust = 0;
    stage.ghost = null;
  }

  // Everything loose on a sheet that is on screen, with the way it will tumble.
  pieces(root) {
    return [...root.querySelectorAll('[data-solid], .photo')].flatMap((el, i) => {
      const r = el.getBoundingClientRect();
      if (!r.width || r.bottom < -40 || r.top > innerHeight + 40) return [];
      return [{ el, x: clamp((r.left + r.width * .3) / innerWidth), spin: ((i * 37) % 11) - 5, drop: ((i * 53) % 17) - 8 }];
    });
  }

  place(pieces, side, away) {
    for (const p of pieces) {
      const lead = side > 0 ? p.x : 1 - p.x, f = clamp(away * 1.5 - lead * .5), k = f * f;
      p.el.style.transform = k ? `translate3d(${side * k * 125}vw, ${k * p.drop}vh, 0) rotate(${side * k * p.spin}deg) skewX(${-side * k * 22}deg)` : '';
    }
  }

  show(view, from) {
    const { dialog } = view;
    from.dialog?.classList.add('leaving');
    (dialog ?? document.body).append(this.controls);
    this.nav.style.visibility = dialog ? 'hidden' : '';
    if (!dialog) {
      this.page.root.style.visibility = '';
      const home = document.getElementById(from.id), r = home.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) home.scrollIntoView({ behavior: 'instant', block: 'start' });
      return;
    }
    dialog.showModal();
    dialog.scrollTop = 0;
    for (const v of dialog.querySelectorAll('video')) {
      v.preload = 'metadata';
      if (reduced.matches) v.controls = true; else v.play().catch(() => { v.controls = true; });
    }
  }

  // After the change: the old view is put away and the focus goes where it belongs.
  settle(from, view) {
    this.at = view;
    if (from.dialog) {
      for (const v of from.dialog.querySelectorAll('video')) v.pause();
      from.dialog.classList.remove('leaving');
      from.dialog.close();
    } else from.root.style.visibility = 'hidden';
    if (!view.dialog) {
      view.root.style.visibility = this.nav.style.visibility = '';
      document.body.append(this.controls);
      document.getElementById(from.id).querySelector('.open').focus({ preventScroll: true });
      const stage = this.stage();
      if (stage && stage.sheet !== stage.page) stage.turnTo(view);
    }
    if (reduced.matches && this.stage()) this.still();
  }
}
