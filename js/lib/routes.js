/**
 * URL helpers shared by the browser app and the static page builder.
 * Every entry and chapter has a real path, so each one can be indexed and shared.
 */
export const SITE = 'https://www.denizcodex.nl';
export const HOME_TITLE = 'Deniz Codex | Deniz Seyfeli - Personal Thinktank & Archives';

export const articleUrl = (id) => `/article/${id}/`;
export const categoryUrl = (id) => `/category/${id}/`;

/** Converts old "#/article/x?scroll=10" links to "/article/x/?scroll=10". */
export function legacyHashToPath(hash) {
  const match = hash.match(/^#\/(?:(article|category)\/([^?/]+)\/?)?(\?.*)?$/);
  if (!match) return null;
  return (match[1] ? `/${match[1]}/${match[2]}/` : '/') + (match[3] || '');
}

export function parsePath(pathname) {
  const match = pathname.match(/^\/(article|category)\/([^/]+)(?:\/(?:index\.html)?)?$/);
  if (match) return { type: match[1], id: decodeURIComponent(match[2]) };
  return { type: 'home', id: null };
}
