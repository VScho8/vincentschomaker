import { World } from './world.js';
import { LENGTH } from './route.js';
const c = document.getElementById('scene'), t0 = Date.now();
const w = window.__w = new World(c);
w.resize(innerWidth, innerHeight, 1);
for (const j of w.jobs()) j();
console.warn('built in', Date.now() - t0);
let last = 0;
function loop(t) { const dt = Math.min(0.05, (t - last) / 1000); last = t; const p = scrollY / (document.documentElement.scrollHeight - innerHeight); w.frame(dt, { s: w.start + p * (LENGTH - 16 - w.start) }); const i = w.renderer.info.render; window.__info = i.calls + ' calls ' + i.triangles + ' tris'; requestAnimationFrame(loop); }
requestAnimationFrame(loop);
