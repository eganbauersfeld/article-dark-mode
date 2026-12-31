// Two questions about a page: is it an article, and is it already dark?
(() => {
  const { parse } = globalThis.__articleDark;
  const TYPES = /"@type"\s*:\s*(?:\[[^\]]*)?"(?:\w*Article|BlogPosting|Report|Review|Recipe)"/;

  // A guess from the address alone, so the page can start dark before any of it has arrived.
  function looksLikeArticleUrl() {
    const path = location.pathname;
    return /\/(19|20)\d\d\/\d{1,2}\//.test(path) || /[a-z0-9]+(?:-[a-z0-9]+){3,}/i.test(path) || /^\/wiki\/[^:]+$/.test(path);
  }

  function isArticle() {
    if (location.pathname.length > 1) {
      if (document.querySelector('meta[property="og:type"][content="article" i], meta[property^="article:published"]')) return true;
      for (const s of document.querySelectorAll('script[type="application/ld+json"]')) if (TYPES.test(s.textContent)) return true;
    }
    // Otherwise: several real paragraphs that are mostly not links.
    let chars = 0, count = 0;
    for (const p of document.querySelectorAll('p')) {
      const len = p.textContent.length;
      if (len < 80 || p.closest('[contenteditable]:not([contenteditable="false"])')) continue;
      let linked = 0;
      for (const a of p.querySelectorAll('a')) linked += a.textContent.length;
      if (linked > len * 0.6) continue;
      chars += len;
      if (++count >= 4 && chars > 1200) return true;
    }
    return false;
  }

  function canvasIsDark() {
    const meta = document.querySelector('meta[name="color-scheme"]')?.content;
    let scheme = getComputedStyle(document.documentElement).colorScheme;
    if (!scheme || scheme === 'normal') scheme = meta || '';
    return /dark/.test(scheme) && (!/light/.test(scheme) || matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function backdropIsDark(el) {
    for (let n = el; n; n = n.parentElement ?? n.getRootNode().host) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0.5) return c.L < 0.5;
    }
    // A transparent <html> shows the canvas behind it.
    const body = document.body && parse(getComputedStyle(document.body).backgroundColor);
    return body && body.a > 0.5 ? body.L < 0.5 : canvasIsDark();
  }
  // Judged by what sits behind the main text, not by <body>, which is often wrong.
  function isDark() {
    const blocks = [...document.querySelectorAll('p, h1, h2, li')]
      .map((el) => [el, el.textContent.length]).filter(([el, n]) => n > 20 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
      .sort((a, b) => b[1] - a[1]).slice(0, 15);
    if (!blocks.length) return backdropIsDark(document.body ?? document.documentElement);
    return blocks.filter(([el]) => backdropIsDark(el)).length > blocks.length / 2;
  }

  Object.assign(globalThis.__articleDark, { looksLikeArticleUrl, isArticle, isDark });
})();
