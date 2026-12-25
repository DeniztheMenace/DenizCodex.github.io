import './lib/icons.js';
import { articleUrl, categoryUrl, legacyHashToPath, parsePath, HOME_TITLE, SITE } from './lib/routes.js';
import { setMedia, sizeAttrs, cardSrc, scrollBehavior } from './lib/media.js';
import { Header } from './components/header.js';
import { Reader } from './components/reader.js';
import { renderThinkTank } from './views/thinktank.js';
import { renderHistoricSplice } from './views/historicSplice.js';
import { renderSnippetsCategory, renderSnippet, openSnippetLightbox } from './views/snippets.js';
import { prepareMonths, monthRow, bindMonthRows } from './views/months.js';

/**
 * Helper to render an article card consistently across landing, category, and search views
 */
function renderArticleCard(art, categories, index = 99) {
  const category = categories.find(c => c.id === art.category);
  const catName = category ? category.name : 'Entry';
  const catIcon = category ? (category.icon || 'book-open') : 'feather';
  const coverImage = art.image || 'assets/parchment-texture.webp';

  let readTimeBadge = '';
  if (art.category === 'snippets') {
    const isVid = art.mediaType === 'video';
    readTimeBadge = `<span class="card-read-time card-snippet-badge">
      <i data-lucide="${isVid ? 'play' : 'camera'}" class="read-time-icon"></i>
      ${isVid ? (art.readTime || 'Video') : 'Photo'}
    </span>`;
  } else if (art.category !== 'historic-splice' && art.readTime) {
    readTimeBadge = `<span class="card-read-time">
      <i data-lucide="clock" class="read-time-icon"></i>
      ${art.readTime}
    </span>`;
  }

  let actionLabel = 'Read Entry';
  if (art.category === 'snippets') {
    actionLabel = (art.mediaType === 'video') ? 'Watch' : 'View';
  } else if (art.category === 'historic-splice') {
    actionLabel = 'Explore';
  }

  return `
    <a class="activity-card" href="${articleUrl(art.id)}">
      <div class="activity-card-media">
        <img src="${cardSrc(coverImage)}"${sizeAttrs(coverImage)} alt="" class="activity-card-thumb" loading="${index < 3 ? 'eager' : 'lazy'}" decoding="async" />
        ${readTimeBadge}
      </div>
      <div class="activity-card-content">
        <div class="activity-card-header">
          <span class="card-category-tag">
            <i data-lucide="${catIcon}" class="card-cat-icon"></i>
            ${catName}
          </span>
          <span class="card-date">${art.date}</span>
        </div>
        <div class="activity-card-body">
          <h3>${art.title}</h3>
          <p>${art.summary}</p>
        </div>
        <div class="activity-card-footer">
          <span class="card-author">By ${art.author}</span>
          <span class="card-footer-link">${actionLabel} <i data-lucide="arrow-right" class="card-arrow-icon"></i></span>
        </div>
      </div>
    </a>
  `;
}

class CodexApp {
  constructor() {
    this.categories = [];
    this.articles = [];
    this.months = [];
    this.contentCache = new Map();

    // Core Layout Components
    this.header = new Header(this);
    this.reader = new Reader(this);

    this.searchQuery = '';
    this.currentPath = null;
    this.init();
  }

  async init() {
    try {
      const [categoriesRes, articlesRes, mediaRes, monthsRes] = await Promise.all([
        fetch('data/categories.json'),
        fetch('data/articles.json'),
        fetch('data/media.json').catch(() => null),
        fetch('data/months.json').catch(() => null)
      ]);

      if (!categoriesRes.ok || !articlesRes.ok) {
        throw new Error('Failed to load codex metadata');
      }

      this.categories = await categoriesRes.json();
      this.articles = await articlesRes.json();
      // Sizes only prevent layout shifts, so the site still works without them
      if (mediaRes && mediaRes.ok) setMedia(await mediaRes.json());
      if (monthsRes && monthsRes.ok) this.months = prepareMonths(await monthsRes.json());

      window.addEventListener('popstate', () => this.handleRoute());
      document.addEventListener('click', (e) => this.handleLinkClick(e));
      this.handleRoute();
      if (window.lucide) {
        window.lucide.createIcons();
      }
    } catch (err) {
      console.error('Initialization error:', err);
      document.getElementById('page-content').innerHTML = `
        <div class="error-state">
          <h2 style="font-family: var(--font-title); color: var(--color-accent);">Codex Damaged</h2>
          <p style="color: var(--color-text-muted); margin-top: 10px;">The archives could not be loaded: ${err.message}</p>
        </div>
      `;
    }
  }

  /** Opens links to entries and chapters without a full page load. */
  handleLinkClick(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download') || link.origin !== window.location.origin) return;
    if (link.pathname !== '/' && parsePath(link.pathname).type === 'home') return;

    e.preventDefault();
    this.navigate(link.pathname + link.search);
  }

  navigate(path) {
    if (path !== window.location.pathname + window.location.search) {
      history.pushState(null, '', path);
    }
    this.handleRoute();
  }

  /** Keeps language and canonical link in step with the visible page. */
  setPageInfo(title, path, lang = 'en') {
    document.title = title;
    document.documentElement.lang = lang;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = SITE + path;
  }

  handleRoute() {
    // Links from before the site had real paths (#/article/...) keep working
    const legacyPath = legacyHashToPath(window.location.hash);
    if (legacyPath) history.replaceState(null, '', legacyPath);

    const { pathname, hash } = window.location;

    // In-page footnote/anchor on the entry that is already open: scroll, do NOT render again
    if (hash.length > 1 && pathname === this.currentPath) {
      const targetId = hash.substring(1);
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
        targetEl.classList.add('footnote-target-highlight');
        setTimeout(() => targetEl.classList.remove('footnote-target-highlight'), 2000);
      }
      return;
    }

    // The first render replaces identical prebuilt content, so it should not fade in
    this.reader.pageContentEl.classList.toggle('prebuilt', this.currentPath === null && this.isPrebuilt());
    this.currentPath = pathname;

    document.getElementById('search-input').value = '';
    document.getElementById('mobile-search-input').value = '';
    this.searchQuery = '';

    const { type, id } = parsePath(pathname);

    if (type === 'category') {
      this.showCategory(id);
      this.header.renderCategories(this.categories, id);
    } else if (type === 'article') {
      this.showArticle(id, new URLSearchParams(window.location.search).get('scroll'));

      const article = this.articles.find(a => a.id === id);
      this.header.renderCategories(this.categories, article ? article.category : null);
    } else {
      this.showLanding();
      this.header.renderCategories(this.categories, null);
    }
  }

  /** True while the content written by scripts/build.mjs is still on screen. */
  isPrebuilt() {
    return Boolean(this.reader.pageContentEl.querySelector('[data-prebuilt]'));
  }

  showLanding() {
    this.setPageInfo(HOME_TITLE, '/');
    this.reader.clearReaderState();
    const container = this.reader.pageContentEl;

    // 1. Compile Latest Activity cards (top 6 sorted chronologically)
    const recentArticles = [...this.articles]
      .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
      .slice(0, 6);

    const activityHtml = recentArticles.map((art, i) => renderArticleCard(art, this.categories, i)).join('');

    // 2. Compile Moments & Snippets Stream
    const snippetArticles = this.articles.filter(a => a.category === 'snippets');
    let snippetsStreamHtml = '';
    if (snippetArticles.length > 0) {
      const streamCards = snippetArticles.map((snip, idx) => {
        const isVid = snip.mediaType === 'video';
        const cover = snip.image || 'assets/parchment-texture.webp';
        return `
          <a class="snippet-stream-card" href="${articleUrl(snip.id)}" data-snippet-id="${snip.id}" data-index="${idx}">
            <div class="snippet-stream-media">
              <img src="${cardSrc(cover)}"${sizeAttrs(cover)} alt="" class="snippet-stream-thumb" loading="lazy" decoding="async" />
              <div class="snippet-stream-badge ${isVid ? 'video' : 'photo'}">
                <i data-lucide="${isVid ? 'play' : 'camera'}"></i>
                <span>${isVid ? (snip.readTime || 'Video') : 'Photo'}</span>
              </div>
              ${isVid ? '<div class="snippet-stream-play-icon"><i data-lucide="play"></i></div>' : ''}
              <div class="snippet-stream-meta-overlay">
                <span class="snippet-stream-date">${snip.date}</span>
                ${snip.location ? `<span class="snippet-stream-loc"><i data-lucide="map-pin"></i> ${snip.location}</span>` : ''}
              </div>
            </div>
            <div class="snippet-stream-info">
              <h4 class="snippet-stream-title">${snip.title}</h4>
              <p class="snippet-stream-desc">${snip.summary}</p>
            </div>
          </a>
        `;
      }).join('');

      snippetsStreamHtml = `
        <section class="landing-section fade-in" style="margin-top: 3.5rem;">
          <div class="section-header-flex">
            <h2 class="section-title"><i data-lucide="film"></i> Moments & Snippets</h2>
            <a href="${categoryUrl('snippets')}" class="section-header-link">
              <span>View All Moments</span>
              <i data-lucide="arrow-right"></i>
            </a>
          </div>
          <div class="snippets-stream-wrapper">
            <div class="snippets-stream-track">
              ${streamCards}
            </div>
          </div>
        </section>
      `;
    }

    // 3. Compile Explore Chapters (Streamlined Compact Codex Volumes)
    const romanNumerals = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    let chaptersHtml = '';
    this.categories.forEach((cat, idx) => {
      const catArticles = this.articles.filter(a => a.category === cat.id);
      const catArticleCount = catArticles.length;
      const vol = romanNumerals[idx] || (idx + 1);

      chaptersHtml += `
        <a class="chapter-card-compact" href="${categoryUrl(cat.id)}">
          <div class="chapter-compact-icon">
            <i data-lucide="${cat.icon || 'book-open'}"></i>
          </div>
          <div class="chapter-compact-content">
            <div class="chapter-compact-meta">
              <span class="chapter-volume-tag">Vol. ${vol}</span>
              <span class="chapter-compact-count">${catArticleCount} ${catArticleCount === 1 ? 'entry' : 'entries'}</span>
            </div>
            <h3 class="chapter-compact-title">${cat.name}</h3>
            <p class="chapter-compact-desc">${cat.description}</p>
          </div>
          <div class="chapter-compact-arrow">
            <i data-lucide="arrow-right"></i>
          </div>
        </a>
      `;
    });

    // 4. Photo of the month: the latest 12, older years are on the Snippets page
    const monthsHtml = this.months.length === 0 ? '' : `
      <section class="landing-section months-section fade-in">
        <div class="section-header-flex">
          <h2 class="section-title"><i data-lucide="camera"></i> Month by Photo</h2>
          ${this.months.length > 12 ? `
            <a href="${categoryUrl('snippets')}" class="section-header-link">
              <span>All Years</span>
              <i data-lucide="arrow-right"></i>
            </a>
          ` : ''}
        </div>
        ${monthRow(this.months.slice(0, 12))}
      </section>
    `;

    // 5. Inject homepage DOM
    container.innerHTML = `
      ${monthsHtml}

      <section class="landing-section fade-in">
        <div class="section-header-flex">
          <h2 class="section-title"><i data-lucide="clock"></i> Latest Activity</h2>
        </div>
        <div class="activity-grid">
          ${activityHtml}
        </div>
      </section>

      ${snippetsStreamHtml}

      <section class="landing-section fade-in" style="margin-top: 3.5rem;">
        <div class="section-header-flex">
          <h2 class="section-title"><i data-lucide="library"></i> Explore Chapters</h2>
        </div>
        <div class="chapters-grid">
          ${chaptersHtml}
        </div>
      </section>
    `;

    bindMonthRows(container, this.months);

    // Attach click listeners to snippets stream cards to open Lightbox
    container.querySelectorAll('.snippet-stream-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return; // Open the entry in a new tab
        e.preventDefault();
        const id = card.getAttribute('data-snippet-id');
        const targetIndex = snippetArticles.findIndex(a => a.id === id);
        if (targetIndex !== -1) {
          openSnippetLightbox(this, snippetArticles, targetIndex);
        }
      });
    });

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  showCategory(categoryId) {
    this.reader.clearReaderState();

    const category = this.categories.find(c => c.id === categoryId);
    if (!category) {
      this.showLanding();
      return;
    }

    this.setPageInfo(`${category.name} | Deniz Codex - Deniz Seyfeli`, categoryUrl(category.id));

    const container = this.reader.pageContentEl;
    const catArticles = this.articles
      .filter(a => a.category === categoryId)
      .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));

    // ── Snippets: interactive moments gallery ────────────────────────
    if (categoryId === 'snippets') {
      renderSnippetsCategory(this, category, catArticles);
      return;
    }

    // ── Historic Splice: horizontal chronological timeline ──────────────────────────
    if (categoryId === 'historic-splice') {
      const yearMap = new Map();
      catArticles.forEach(art => {
        const y = art.year || 0;
        if (!yearMap.has(y)) yearMap.set(y, []);
        yearMap.get(y).push(art);
      });

      const sortedYears = [...yearMap.keys()].sort((a, b) => a - b);

      let pointsHtml = '';
      sortedYears.forEach(year => {
        const arts = yearMap.get(year);
        const yearLabel = year < 0 ? `${Math.abs(year)} BC` : `${year} AD`;
        const countBadge = arts.length > 1
          ? `<span class="tl-count">${arts.length}</span>`
          : '';

        const rowsHtml = arts.map(art => `
          <a href="${articleUrl(art.id)}" class="tl-preview-row">
            <span class="tl-preview-row-title">${art.title}</span>
            <span class="tl-preview-row-meta">${art.date}</span>
          </a>
        `).join('');

        pointsHtml += `
          <div class="tl-point">
            <div class="tl-preview-card">
              <div class="tl-preview-card-header">${yearLabel} - ${arts.length} ${arts.length === 1 ? 'entry' : 'entries'}</div>
              <div class="tl-preview-rows">
                ${rowsHtml}
              </div>
            </div>
            <div class="tl-dot">
              ${countBadge}
            </div>
            <span class="tl-year">${yearLabel}</span>
          </div>
        `;
      });

      if (catArticles.length === 0) {
        pointsHtml = `<div class="empty-chapter-state">
          <i data-lucide="scroll" style="width:40px;height:40px;color:var(--color-gold);margin-bottom:12px;"></i>
          <p>Nothing here yet - entries will appear as they are written.</p>
        </div>`;
      }

      container.innerHTML = `
        <div class="fade-in" style="padding-bottom: 2rem;">
          <header class="article-header" style="margin-bottom: 2rem;">
            <div style="color: var(--color-gold); font-size: 2.5rem; margin-bottom: 15px; text-align: center;">
              <i data-lucide="${category.icon}" style="width: 48px; height: 48px;"></i>
            </div>
            <h1>${category.name}</h1>
            <p class="no-indent" style="text-align: center; font-style: italic; color: var(--color-text-muted); margin-top: 5px;">${category.description}</p>
          </header>

          <div class="timeline-scroll-wrapper">
            <div class="timeline-track">
              <div class="tl-line"></div>
              ${pointsHtml}
            </div>
          </div>
        </div>
      `;

      container.querySelectorAll('.tl-point').forEach(el => {
        const links = el.querySelectorAll('.tl-preview-row');
        if (links.length === 1) {
          el.addEventListener('click', (e) => {
            if (!e.target.closest('.tl-preview-row')) {
              this.navigate(links[0].getAttribute('href'));
            }
          });
        } else if (links.length > 1) {
          el.addEventListener('click', (e) => {
            if (!e.target.closest('.tl-preview-row')) {
              const wasActive = el.classList.contains('active');
              container.querySelectorAll('.tl-point.active').forEach(p => p.classList.remove('active'));
              if (!wasActive) el.classList.add('active');
            }
          });
        }
      });

      if (window.lucide) window.lucide.createIcons();
      return;
    }

    // ── Default category listing ─────────────────────────────────────
    let listHtml = '';
    if (catArticles.length === 0) {
      listHtml = `<div class="empty-chapter-state">
          <i data-lucide="scroll" style="width:40px;height:40px;color:var(--color-gold);margin-bottom:12px;"></i>
          <p>Nothing here yet - entries will appear as they are written.</p>
        </div>`;
    } else {
      listHtml = catArticles.map((art, i) => renderArticleCard(art, this.categories, i)).join('');
    }

    container.innerHTML = `
      <div class="fade-in">
        <header class="article-header" style="margin-bottom: 2.5rem;">
          <div style="color: var(--color-gold); font-size: 2.5rem; margin-bottom: 15px; text-align: center;">
            <i data-lucide="${category.icon}" style="width: 48px; height: 48px;"></i>
          </div>
          <h1>${category.name}</h1>
          <p class="no-indent" style="text-align: center; font-style: italic; color: var(--color-text-muted); margin-top: 5px;">${category.description}</p>
        </header>

        <section class="activity-grid" style="margin-top: 2rem;">
          ${listHtml}
        </section>
      </div>
    `;

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  showArticle(articleId, scrollPercent = null) {
    const article = this.articles.find(a => a.id === articleId);
    if (!article) {
      this.showLanding();
      return;
    }

    this.setPageInfo(`${article.title} | Deniz Codex - Deniz Seyfeli`, articleUrl(article.id), article.lang);

    if (article.category === 'historic-splice') {
      renderHistoricSplice(this, article, scrollPercent);
    } else if (article.category === 'snippets') {
      renderSnippet(this, article, scrollPercent);
    } else {
      renderThinkTank(this, article, scrollPercent);
    }
  }

  triggerSearch(query) {
    this.searchQuery = query;
    if (query === '') {
      this.handleRoute();
      return;
    }

    // Clears the footnote shortcut, so leaving search renders the page again
    this.currentPath = '';
    this.reader.pageContentEl.classList.remove('prebuilt');
    document.title = `Search: "${query}" | Deniz Codex - Deniz Seyfeli`;

    const matches = this.articles.filter(a =>
      a.title.toLowerCase().includes(query) ||
      a.summary.toLowerCase().includes(query)
    );

    const container = this.reader.pageContentEl;
    this.reader.clearReaderState();

    let resultsHtml = '';
    if (matches.length === 0) {
      resultsHtml = '<p style="text-align: center; font-style: italic; color: var(--color-text-muted); margin-top: 2rem;">No entries matched your search parameters.</p>';
    } else {
      resultsHtml = matches.map(art => renderArticleCard(art, this.categories)).join('');
    }

    container.innerHTML = `
      <div class="fade-in">
        <header class="article-header" style="margin-bottom: 2.5rem;">
          <h1>Search the Archives</h1>
          <p class="no-indent" style="text-align: center; font-style: italic; color: var(--color-text-muted); margin-top: 5px;">
            Search Query: "${query}" • Found ${matches.length} ${matches.length === 1 ? 'match' : 'matches'}.
          </p>
        </header>

        <section class="activity-grid" style="margin-top: 2rem;">
          ${resultsHtml}
        </section>
      </div>
    `;

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }
}

window.app = new CodexApp();
export default window.app;
