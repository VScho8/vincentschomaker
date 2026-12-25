// Builds the page from the shared content. Every text stands on a road sign; signs.js puts the signs into the landscape.
import { site, about, contact, projectsTitle, projects } from './shared/content.js';
import { make, picture, caseBody, metaList } from './shared/kit.js';

const text = (className, textContent, tag = 'p') => make(tag, { className, textContent });
const arrow = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 33 29 11M12 10h18v18" fill="none" stroke="currentColor" stroke-width="6.4"/></svg>';

function takeExit(project) {
  const b = make('button', { type: 'button', className: 'only' }, make('span', { textContent: 'Take the exit' }));
  b.setAttribute('aria-label', `Take the exit: ${project.title}`);
  b.insertAdjacentHTML('beforeend', arrow);
  b.dataset.open = project.id;
  return b;
}

function exit(project) {
  const guide = make('div', { className: 'sign guide' }, text('tag', project.tag), make('div', { className: 'face' }, text('', project.title, 'h3'), text('line', project.line)), takeExit(project));
  const board = make('button', { type: 'button', className: 'sign board', tabIndex: -1 }, picture(project.cover));
  board.setAttribute('aria-label', `Take the exit: ${project.title}`);
  board.dataset.open = project.id;
  return make('article', { className: 'exit', id: project.id }, guide, board);
}

function reach() {
  const link = (label, a) => make('div', {}, make('dt', { textContent: label }), make('dd', {}, a));
  return make('div', { className: 'sign blue' },
    picture(contact.photo, { className: 'portrait' }),
    make('div', { className: 'hello' }, text('tag', contact.label), text('', contact.title, 'h2'), text('role', contact.role)),
    text('intro', contact.intro),
    make('dl', { className: 'links' },
      link(contact.emailLabel, make('a', { href: `mailto:${contact.email}`, textContent: contact.email })),
      link(contact.linkedinLabel, make('a', { href: contact.linkedin.href, target: '_blank', rel: 'noopener', textContent: contact.linkedin.label }))));
}

function caseStudy(project, i) {
  const next = projects[(i + 1) % projects.length], title = make('h2', { id: `title-${project.id}`, textContent: project.title });
  const onward = make('button', { type: 'button', className: 'onward' }, make('span', { textContent: 'Next project' }), ' ', make('b', { textContent: next.title }));
  onward.dataset.next = next.id;
  const el = make('dialog', { className: 'case', id: `case-${project.id}` },
    make('header', {}, make('div', { className: 'rim' }, text('tag', project.tag), title, text('line', project.line))),
    make('div', { className: 'paper' },
      metaList(project),
      make('figure', { className: 'cover' }, picture(project.cover, { loading: 'lazy' })),
      make('div', { className: 'body' }, caseBody(project)),
      onward),
    make('button', { type: 'button', className: 'plate back', textContent: 'Back to the road' }));
  el.setAttribute('aria-labelledby', title.id);
  for (const img of el.querySelectorAll('.body img')) img.loading = 'lazy';
  for (const v of el.querySelectorAll('video')) v.autoplay = false; // started when the page opens
  return el;
}

export function buildPage() {
  const ids = ['about', 'projects', 'contact'];
  document.getElementById('nav').append(...site.nav.map((t, i) => make('a', { href: `#${ids[i]}`, textContent: t })));
  const name = make('h1', {}, make('span', { textContent: site.first }), ' ', make('span', { textContent: site.last }));
  document.getElementById('page').append(
    make('header', { className: 'hero', id: 'top' }, name, text('tagline', site.tagline)),
    make('section', { id: 'about' }, make('div', { className: 'sign brown' }, text('', about.title, 'h2'), ...about.paragraphs.map((t) => text('', t)))),
    make('section', { id: 'projects' }, make('div', { className: 'sign guide lead' }, text('', projectsTitle, 'h2')), ...projects.map(exit)),
    make('section', { id: 'contact' }, reach()),
    make('footer', {}, text('plate', site.footer)));
  document.body.append(...projects.map(caseStudy));
  return projects;
}
