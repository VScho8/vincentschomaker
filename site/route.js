// Which page is open: the home page or one project. The address says so (#injection-moulding), so
// links, the back button and bookmarks work, whether or not the 3D engine runs.
import { site, byId } from './content.js';

const html = document.documentElement, home = document.querySelector('.home');
export const named = () => { const id = decodeURIComponent(location.hash.slice(1)); return Object.hasOwn(byId, id) ? id : null; };
export const route = { id: null, y: 0 };

// Swaps the text on the page. Coming home, it goes to the place the address names, or back to
// where the visitor was.
export function show(id) {
  if (!route.id && !home.hidden) route.y = scrollY;
  const from = route.id;
  route.id = id;
  history.scrollRestoration = id ? 'manual' : 'auto';
  html.dataset.page = id ? 'project' : 'home';
  home.hidden = !!id;
  for (const a of document.querySelectorAll('.project')) a.hidden = a.id !== id;
  document.title = id ? `${byId[id].title} · ${site.name}` : site.title;
  if (id) {
    scrollTo({ top: 0, behavior: 'instant' });
    document.querySelector(`[id="${id}"] h2`).focus({ preventScroll: true });
    return;
  }
  const place = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (place) place.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: route.y, behavior: 'instant' });
  if (from) document.querySelector(`.card[href="#${from}"]`).focus({ preventScroll: true });
}

// `change(id)` decides when the swap happens. Without the engine that is at once.
export function follow(change) {
  addEventListener('hashchange', () => { if (named() !== route.id) change(named()); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && route.id && !document.querySelector('dialog[open]')) location.hash = 'projects'; });
  return named();
}
