/**
 * Image helpers. data/media.json holds the size of every asset (written by
 * scripts/images.py), which lets the browser reserve space before an image loads.
 */
let media = {};

export function setMedia(data) {
  media = data || {};
}

/** Returns ' width="…" height="…"', or '' for an asset with unknown size. */
export function sizeAttrs(src) {
  const entry = media[src];
  return entry ? ` width="${entry.w}" height="${entry.h}"` : '';
}

/** Returns the small card version of a cover when there is one. */
export function cardSrc(src) {
  return (media[src] && media[src].card) || src;
}

/** Scroll behaviour that respects the visitor's reduced motion setting. */
export function scrollBehavior() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
