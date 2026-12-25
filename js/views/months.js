import { cardSrc, sizeAttrs } from '../lib/media.js';

/**
 * Photo of the Month
 * A row of round thumbnails that open a full-screen viewer, like Instagram highlights.
 * Entries live in data/months.json; scripts/images.py prepares the photos.
 */

const SEEN_KEY = 'codex-months-seen';
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const photoSrc = (entry) => `assets/months/${entry.month}.webp`;
const yearOf = (entry) => entry.month.slice(0, 4);
const monthIndex = (entry) => Number(entry.month.slice(5)) - 1;
const monthName = (entry, style = 'long') =>
  new Date(2000, monthIndex(entry), 1).toLocaleString('en', { month: style });
const esc = (text = '') => String(text)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Newest first, without months whose photo has not been processed yet. */
export function prepareMonths(entries) {
  return entries
    .filter((entry) => sizeAttrs(photoSrc(entry)))
    .sort((a, b) => b.month.localeCompare(a.month));
}

function getSeen() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function markSeen(entry) {
  const seen = getSeen().add(entry.month);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
  } catch {
    // Storage can be blocked; the ring then only changes until the next visit
  }
  document.querySelectorAll(`.month-bubble[data-month="${entry.month}"]`)
    .forEach((bubble) => bubble.classList.add('seen'));
}

/** One scrollable row of bubbles. */
export function monthRow(entries, label = 'Photo of the month') {
  if (entries.length === 0) return '';
  const seen = getSeen();
  const severalYears = new Set(entries.map(yearOf)).size > 1;

  const bubbles = entries.map((entry) => `
    <li>
      <button type="button" class="month-bubble${seen.has(entry.month) ? ' seen' : ''}" data-month="${entry.month}"
        aria-label="${monthName(entry)} ${yearOf(entry)}">
        <span class="month-bubble-ring">
          <img src="${cardSrc(photoSrc(entry))}" width="72" height="72" alt="" decoding="async" />
        </span>
        <span class="month-bubble-label">${monthName(entry, 'short')}${severalYears ? ` ’${yearOf(entry).slice(2)}` : ''}</span>
      </button>
    </li>
  `).join('');

  return `<ul class="month-row" aria-label="${label}">${bubbles}</ul>`;
}

/** A row for every year, for the Snippets page. */
export function monthRowsByYear(entries) {
  const years = [...new Set(entries.map(yearOf))];
  return years.map((year) => `
    <section class="month-year">
      <h2 class="month-year-title">${year}</h2>
      ${monthRow(entries.filter((entry) => yearOf(entry) === year), `Photo of the month, ${year}`)}
    </section>
  `).join('');
}

export function bindMonthRows(container, entries) {
  container.querySelectorAll('.month-bubble').forEach((bubble) => {
    bubble.addEventListener('click', () => {
      openMonthViewer(entries, entries.findIndex((entry) => entry.month === bubble.dataset.month));
    });
  });
}

/** A native dialog keeps focus inside, closes with Esc and returns focus afterwards. */
function openMonthViewer(entries, start) {
  let index = start;

  const dialog = document.createElement('dialog');
  dialog.className = 'month-viewer';
  dialog.innerHTML = `
    <div class="month-viewer-backdrop"></div>
    <div class="month-viewer-top">
      <div class="month-viewer-bars" aria-hidden="true"></div>
      <div class="month-viewer-heading">
        <h2 class="month-viewer-title" aria-live="polite"></h2>
        <button type="button" class="month-viewer-close" aria-label="Close"><i data-lucide="x"></i></button>
      </div>
    </div>
    <figure class="month-viewer-figure">
      <img class="month-viewer-photo" />
      <figcaption class="month-viewer-caption" lang="nl"></figcaption>
    </figure>
    <button type="button" class="month-viewer-nav prev" aria-label="Newer photo"><i data-lucide="chevron-left"></i></button>
    <button type="button" class="month-viewer-nav next" aria-label="Older photo"><i data-lucide="chevron-right"></i></button>
  `;

  const $ = (selector) => dialog.querySelector(selector);
  const close = () => dialog.close();

  const show = () => {
    const entry = entries[index];
    const title = `${monthName(entry)} ${yearOf(entry)}`;
    const sameYear = entries.filter((other) => yearOf(other) === yearOf(entry));
    const position = sameYear.indexOf(entry);

    dialog.setAttribute('aria-label', title);
    $('.month-viewer-backdrop').style.backgroundImage = `url("/${cardSrc(photoSrc(entry))}")`;
    $('.month-viewer-bars').innerHTML = sameYear.map((_, i) => `<span${i <= position ? ' class="done"' : ''}></span>`).join('');
    $('.month-viewer-title').innerHTML = `<span aria-hidden="true">${NUMERALS[monthIndex(entry)]}</span> ${title}`;

    // A new element never shows the previous photo while the next one loads
    const template = document.createElement('template');
    template.innerHTML = `<img class="month-viewer-photo" src="${photoSrc(entry)}"${sizeAttrs(photoSrc(entry))} alt="${esc(entry.caption || title)}"${entry.caption ? ' lang="nl"' : ''} draggable="false" />`;
    $('.month-viewer-photo').replaceWith(template.content);

    $('.month-viewer-caption').innerHTML =
      (entry.place ? `<span class="month-viewer-place"><i data-lucide="map-pin"></i> ${esc(entry.place)}</span>` : '')
      + (entry.caption ? `<span class="month-viewer-text">${esc(entry.caption)}</span>` : '');

    $('.prev').disabled = index === 0;
    $('.next').disabled = index === entries.length - 1;
    window.lucide?.createIcons();
    markSeen(entry);

    [index + 1, index - 1].forEach((i) => {
      if (entries[i]) new Image().src = photoSrc(entries[i]);
    });
  };

  const move = (step) => {
    if (!entries[index + step]) return;
    index += step;
    show();
  };

  $('.month-viewer-close').addEventListener('click', close);
  $('.prev').addEventListener('click', () => move(-1));
  $('.next').addEventListener('click', () => move(1));
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') move(1);
    else if (e.key === 'ArrowLeft') move(-1);
  });

  // Swipe sideways to browse, down to close
  let touch = null;
  dialog.addEventListener('pointerdown', (e) => {
    touch = e.pointerType === 'touch' && e.isPrimary ? { x: e.clientX, y: e.clientY } : null;
  });
  dialog.addEventListener('pointercancel', () => { touch = null; });
  dialog.addEventListener('pointerup', (e) => {
    if (!touch) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
    else if (dy > 80) close();
  });

  window.addEventListener('popstate', close);
  dialog.addEventListener('close', () => {
    window.removeEventListener('popstate', close);
    document.body.classList.remove('lightbox-open');
    dialog.remove();
  });

  document.body.appendChild(dialog);
  document.body.classList.add('lightbox-open');
  show();
  dialog.showModal();
}
