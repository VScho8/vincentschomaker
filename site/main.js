// Puts the page together. All text and links work on their own; the engine joins in once it has
// loaded, and stays away where motion is not wanted or 3D is not available.
import { buildPage } from './page.js';
import { buildSplit } from './split.js';
import { buildLarge } from './large.js';
import { follow, named, route, show } from './route.js';
import { CONTEXT, reduced } from './kit.js';

const html = document.documentElement;
let world = null;

buildPage();
buildSplit();
buildLarge();
const settle = (id) => { show(id); html.classList.toggle('arrived', !!id); };
const first = follow((id) => (world ? world.go(id) : settle(id)));
if (first) settle(first); else if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });

// The menu marks the screen that is on show, and the bar carries the name once the title is gone.
const menu = Object.fromEntries([...document.querySelectorAll('.menu a')].map((a) => [a.hash.slice(1), a]));
const mark = (id) => { for (const k in menu) if (k === id) menu[k].setAttribute('aria-current', 'true'); else menu[k].removeAttribute('aria-current'); };
let near = '';
const seen = new IntersectionObserver((list) => {
  for (const e of list) if (e.isIntersecting) near = e.target.className; else if (near === e.target.className) near = '';
  html.classList.toggle('titled', !route.id && near === 'hero');
  mark(route.id ? 'projects' : { about: 'about', overview: 'projects', contact: 'contact' }[near]);
}, { rootMargin: '-45% 0px -54% 0px' });
for (const el of document.querySelectorAll('.home > section, .project')) seen.observe(el);

reduced.addEventListener('change', () => location.reload());
// The plain version: still pictures in place of the engine and the scenes.
const plain = () => { world = null; html.classList.add('flat'); dispatchEvent(new Event('resize')); if (named() !== route.id) settle(named()); else html.classList.toggle('arrived', !!route.id); };
if (reduced.matches) plain();
else {
  // The title comes first, so everything for the 3D part is only asked for once the typefaces are
  // there; but then all at once, instead of one file after the other as they name each other.
  const parts = ['vendor/three/three.core', 'vendor/three/three.module', 'vendor/three/addons/utils/BufferGeometryUtils', 'world', 'engine', 'geometry', 'section', 'flame', 'gas', 'studio', 'view', 'type', 'letters', 'extras', 'sound', 'timeline'];
  const typefaces = Promise.race([document.fonts.load('800 100px Anybody', 'VINCENT').catch(() => {}), new Promise((go) => setTimeout(go, 3000))]);
  typefaces.then(() => {
    for (const part of parts) document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href: new URL(`${part}.js`, import.meta.url) }));
    // Getting hold of the graphics card can take half a second. So this is done while the engine is
    // on its way, as soon as the page has been painted.
    requestAnimationFrame(() => setTimeout(() => document.querySelector('#view').getContext('webgl2', CONTEXT)));
    return import('./world.js');
  }).then((w) => w.start(plain)).then((w) => { if (!html.classList.contains('flat')) world = w; }).catch((e) => { console.warn('No 3D here, so the page shows its plain version.', e); plain(); });
}
