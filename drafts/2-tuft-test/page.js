// Builds the page and its case studies from the shared content. Elements marked with
// data-solid are bodies in the airflow: the yarn leaves them room and the air parts there.

import { site, about, contact, projectsTitle, projects } from './shared/content.js';
import { make, picture, caseBody, metaList } from './shared/kit.js';

const $ = (s) => document.querySelector(s);
const solid = (el) => { el.dataset.solid = ''; return el; };
const text = (className, textContent, tag = 'p') => make(tag, { className, textContent });

// A headline split into lines, words and letters, so that each letter can lean in the wind.
// `counts` says how many words go on each line.
function headline(el, title, counts) {
  const words = title.split(' ');
  el.setAttribute('aria-label', title);
  el.replaceChildren();
  for (const n of counts) {
    const line = solid(make('span', { className: 'ln' }));
    line.setAttribute('aria-hidden', 'true');
    words.splice(0, n).forEach((word, i) => {
      if (i) line.append(' ');
      line.append(make('span', { className: 'w' }, ...[...word].map((c) => make('i', { textContent: c }))));
    });
    el.append(line, ' ');
  }
  return el;
}

const lineCounts = { 'scrubbing-tool': [1, 1, 2], 'formula-sae': [2], ingenics: [1, 1], 'injection-moulding': [1, 1] };

// Drawings and charts stay flat pictures; photographs are made of yarn.
const drawings = new Set(['mould-profile.webp', 'mould-chart.jpg', 'fsae-cfd.jpg']);

// A photograph that the surface can turn into yarn. The scan of the race car has a dark
// line around it, which is trimmed off.
const trims = { 'fsae-tufts.jpg': .013 };
function yarnPhoto(figure, item) {
  const trim = trims[item.src];
  if (trim) { figure.dataset.trim = trim; figure.style.setProperty('--trim', 1 / (1 - 2 * trim)); }
  figure.classList.add('photo');
  return figure;
}

function openButton(project) {
  const button = make('button', { className: 'open', type: 'button', textContent: 'Open case study' });
  button.setAttribute('aria-label', `Open case study: ${project.title}`);
  button.dataset.open = project.id;
  return button;
}

function job(project) {
  const title = headline(make('h3'), project.title, lineCounts[project.id]);
  const photo = yarnPhoto(make('figure', {}, picture(project.cover)), project.cover);
  photo.dataset.open = project.id;
  const info = solid(make('div', { className: 'info' }, text('tag', project.tag), text('line', project.line), openButton(project)));
  return make('article', { className: 'job', id: project.id }, title, photo, info);
}

function caseStudy(project, i) {
  const next = projects[(i + 1) % projects.length];
  const title = headline(make('h2', { id: `${project.id}-title` }), project.title, lineCounts[project.id]);
  const sheet = make('article', { className: 'sheet' },
    solid(text('tag', project.tag)), title, solid(text('line', project.line)), solid(metaList(project)),
    yarnPhoto(make('figure', { className: 'cover' }, picture(project.cover)), project.cover));

  // Text runs down one column with its headings beside it; pictures break out of it.
  let part = null;
  for (const el of [...caseBody(project).children]) {
    if (el.matches('figure')) {
      const img = el.querySelector('img'), one = el.matches('.shot') && img;
      if (one) {
        const flat = drawings.has(img.src.split('/').pop());
        el.classList.add(flat ? 'plain' : 'photo');
        el.style.setProperty('--wide', `${Math.min(1240, Math.round(img.width * 1.25))}px`);
        el.style.setProperty('--ratio', img.width / img.height);
        if (flat) solid(el);
      } else solid(el);
      sheet.append(el);
      part = null;
    } else {
      if (!part || el.matches('h3')) {
        part = make('section', { className: 'part' });
        sheet.append(part);
      }
      part.append(solid(el));
    }
  }

  const onward = solid(make('button', { className: 'next', type: 'button' }, make('span', { textContent: 'Next project' }), ' ', make('b', { textContent: next.title })));
  onward.dataset.open = next.id;
  sheet.append(onward);

  const dialog = make('dialog', { className: 'case' }, make('button', { className: 'close', type: 'button', textContent: 'Close' }), sheet);
  dialog.setAttribute('aria-labelledby', title.id);
  for (const img of dialog.querySelectorAll('img')) img.loading = 'lazy';
  for (const v of dialog.querySelectorAll('video')) { v.autoplay = false; v.preload = 'none'; }
  return { id: project.id, dialog };
}

export function buildPage() {
  solid($('.tagline')).textContent = site.tagline;
  $('.tagline').dataset.solid = 'soft'; // air may pass, so the yarn of the name beside it keeps blowing

  headline($('.about h2'), about.title, [2, 2, 1]);
  $('.copy').append(...about.paragraphs.map((p) => solid(text('', p))));

  headline($('.projects > h2'), projectsTitle, [1, 1]);
  $('.run').append(...projects.map(job));

  $('.portrait').append(picture(contact.photo));
  solid($('.label')).textContent = contact.label;
  headline($('.contact h2'), contact.title, [1, 1]);
  $('.who').append(solid(text('role', contact.role)), solid(text('intro', contact.intro)));
  const mail = make('a', { href: `mailto:${contact.email}`, textContent: contact.email });
  const linkedin = make('a', { href: contact.linkedin.href, target: '_blank', rel: 'noopener', textContent: contact.linkedin.label });
  $('.links').append(...[[contact.emailLabel, mail], [contact.linkedinLabel, linkedin]].map(([label, a]) =>
    solid(make('div', {}, make('dt', { textContent: label }), make('dd', {}, a)))));
  solid($('footer p')).textContent = site.footer;

  const cases = projects.map(caseStudy);
  document.body.append(...cases.map((c) => c.dialog));
  return { cases, mail };
}
