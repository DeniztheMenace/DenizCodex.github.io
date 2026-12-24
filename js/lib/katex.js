/**
 * Loads KaTeX the first time an entry with formulas is opened.
 */
const BASE = 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min';
let loading = null;

export const hasMath = (markdown) => /\$[^$]+\$|\\\(|\\\[/.test(markdown);

export function loadKatex() {
  if (window.katex) return Promise.resolve();
  if (!loading) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `${BASE}.css`;
    document.head.appendChild(css);

    loading = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = `${BASE}.js`;
      script.onload = resolve;
      script.onerror = () => {
        // Formulas fall back to their TeX source; allow a retry on the next entry
        loading = null;
        script.remove();
        css.remove();
        resolve();
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}
