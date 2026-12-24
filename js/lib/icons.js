import { ICONS } from './icons-data.js';

/**
 * Replaces <i data-lucide="name"> placeholders with inline SVG icons.
 * Only the icons this site uses are included; scripts/build.mjs keeps icons-data.js complete.
 */
function createIcons() {
  document.querySelectorAll('i[data-lucide]').forEach((el) => {
    const name = el.getAttribute('data-lucide');
    if (!ICONS[name]) {
      console.warn(`Icon "${name}" is missing. Run: node scripts/build.mjs`);
      return;
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const attrs = {
      width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
      'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'
    };
    Object.entries(attrs).forEach(([key, value]) => svg.setAttribute(key, value));
    [...el.attributes].forEach((attr) => svg.setAttribute(attr.name, attr.value));
    svg.setAttribute('class', `lucide lucide-${name} ${el.getAttribute('class') || ''}`.trim());
    svg.innerHTML = ICONS[name];
    el.replaceWith(svg);
  });
}

window.lucide = { createIcons };
