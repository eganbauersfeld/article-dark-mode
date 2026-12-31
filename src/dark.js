// Darkens the page. Reads the colours each element ends up with, remaps them, and writes the
// result to a stylesheet of its own. Nothing on the page is edited except a data-adm marker.
(() => {
  if (!(document.documentElement instanceof HTMLHtmlElement)) return; // raw XML, SVG files
  const { parse, map, mapAll, looksLikeArticleUrl, isArticle, isDark, showButton } = globalThis.__articleDark;
  const DEFAULTS = { auto: 'ask', shade: 'charcoal', dimImages: false, sites: {} };
  const host = location.hostname.replace(/^www\./, '') || 'local files';
  const root = document.documentElement;
  const ATTR = 'data-adm', INK = 'data-adm-ink';

  let settings = DEFAULTS;
  let active = false;
  let choice = null; // what was picked with the button, for this page only
  let bg = 'bg';

  // --- our stylesheets ---------------------------------------------------
  const main = new CSSStyleSheet({ media: 'screen' });  // the finished colours
  const veil = new CSSStyleSheet({ media: 'screen' });  // rough dark while the page is still arriving
  const quiet = new CSSStyleSheet();                    // no transitions while we read and write
  quiet.replaceSync('*, *::before, *::after { transition: none !important; }');
  main.disabled = veil.disabled = quiet.disabled = true;
  const adopt = (scope) => {
    const missing = [main, veil, quiet].filter((s) => !scope.adoptedStyleSheets.includes(s));
    if (missing.length) scope.adoptedStyleSheets = [...scope.adoptedStyleSheets, ...missing];
  };

  let ids = new Map(); // declarations -> marker number
  function resetSheets() {
    bg = settings.shade === 'black' ? 'bgBlack' : 'bg';
    const base = map('rgb(255, 255, 255)', bg);
    ids = new Map();
    main.replaceSync(`
      html { background-color: ${base} !important; color-scheme: dark !important; }
      [${INK}]:not(#_#_) { filter: invert(1) hue-rotate(180deg) !important; }
      ${settings.dimImages ? `img:not([${INK}]), video { filter: brightness(.85); }` : ''}`);
    veil.replaceSync(`
      html, body { background: ${base} !important; color-scheme: dark; }
      body, body *, body *::before, body *::after {
        background-color: transparent !important; color: #d6d6d6 !important; border-color: #444 !important;
      }`);
  }
  function idFor(own, before, after) {
    const key = `${own}|${before}|${after}`;
    let id = ids.get(key);
    if (id === undefined) {
      id = ids.size;
      ids.set(key, id);
      const sel = `[${ATTR}="${id}"]:not(#_#_)`;
      const put = (s, d) => d && main.insertRule(`${s}{${d}}`, main.cssRules.length);
      put(sel, own); put(`${sel}::before`, before); put(`${sel}::after`, after);
    }
    return String(id);
  }

  // Runs fn with the page showing its original colours, all before the next paint.
  function withOriginal(fn) {
    const was = [main.disabled, veil.disabled];
    quiet.disabled = false;
    main.disabled = veil.disabled = true;
    try { return fn(); } finally {
      [main.disabled, veil.disabled] = active ? [false, true] : was;
      void root.offsetHeight; // settle the colours before transitions come back
      quiet.disabled = true;
    }
  }

  // --- one element -------------------------------------------------------
  const SIDES = ['top', 'right', 'bottom', 'left'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'TITLE', 'NOSCRIPT', 'TEMPLATE', 'BR', 'IFRAME', 'VIDEO', 'CANVAS', 'OBJECT', 'EMBED', 'ARTICLE-DARK-BUTTON']);
  const px = (v) => parseFloat(v) || 0;
  const upTo = (v, max) => v.endsWith('px') && px(v) <= max; // inline elements report 'auto'
  const set = (p, v) => `${p}:${v}!important;`;

  // keep = this sits on something dark or strongly coloured, so its original colours still work.
  function colours(cs, keep, pseudo, svg) {
    let out = '';
    const back = cs.backgroundColor, c = parse(back);
    const image = cs.backgroundImage;
    const solid = c && c.a > 0.5;
    const masked = (cs.maskImage || 'none') !== 'none';

    if (c && c.a > 0) {
      if (!keep && c.L < 0.6 && (masked || (solid && (upTo(cs.height, 4) || upTo(cs.width, 4))))) {
        out += set('background-color', map(back, masked ? 'text' : 'line')); // an icon or a rule, not a surface
      } else if (!keep && !solid && c.L < 0.5) {
        out += set('background-color', `rgba(255, 255, 255, ${+c.a.toFixed(3)})`); // tint over a light surface
      } else if (solid && c.L >= 0.6 && c.chroma > 0.12 && upTo(cs.height, 80) && upTo(cs.width, 300)) {
        keep = true; // a bright button or badge is meant to stand out
      } else if (solid ? c.L >= 0.6 : !keep) {
        out += set('background-color', map(back, bg));
        if (solid) keep = false;
      } else if (solid) keep = true;
    }
    if (image !== 'none') {
      if (image.includes('gradient') && !keep) {
        const size = cs.backgroundSize.split(' ');
        const ink = cs.backgroundClip === 'text' || (size[1]?.endsWith('px') && px(size[1]) <= 4);
        out += set('background-image', mapAll(image, (t) => map(t, ink ? 'text' : bg)));
      } else if (image.includes('url(') && /cover|100%/.test(cs.backgroundSize) && !solid) {
        keep = true; // text over a photo was already chosen to suit it
      }
    }

    // Always written, even unchanged: otherwise it would inherit a colour we changed further up.
    const color = keep ? cs.color : map(cs.color, 'text');
    out += set('color', color);
    const fillText = cs.webkitTextFillColor;
    if (fillText !== cs.color) out += set('-webkit-text-fill-color', keep ? fillText : map(fillText, 'text'));
    if (!keep) {
      if (cs.textDecorationLine !== 'none' && cs.textDecorationColor !== cs.color) out += set('text-decoration-color', map(cs.textDecorationColor, 'line'));
      for (const s of SIDES) {
        if (px(cs[`border-${s}-width`])) out += set(`border-${s}-color`, map(cs[`border-${s}-color`], 'line'));
      }
      const shadow = cs.boxShadow;
      if (shadow !== 'none') {
        const next = mapAll(shadow, (t) => (parse(t)?.L > 0.6 ? map(t, 'line') : t));
        if (next !== shadow) out += set('box-shadow', next);
      }
      if (/multiply|darken|color-burn/.test(cs.mixBlendMode)) out += set('mix-blend-mode', 'normal');
    }
    if (svg && !pseudo) {
      for (const p of ['fill', 'stroke', 'stop-color']) {
        const v = cs.getPropertyValue(p);
        if (v && v !== 'none' && !v.startsWith('url')) out += set(p, keep ? v : map(v, 'flip'));
      }
    }
    return { out, keep };
  }

  // A white icon with nothing dark in it must already sit on something dark, such as a photo.
  function isWhiteDrawing(svg) {
    let white = false;
    for (const el of svg.querySelectorAll('path, circle, ellipse, rect, polygon, polyline, line, text, use')) {
      const cs = getComputedStyle(el);
      for (const v of [cs.fill, cs.stroke]) {
        const c = v === 'none' || v.startsWith('url') ? null : parse(v);
        if (!c || c.a < 0.1) continue;
        if (c.L < 0.6) return false;
        if (c.L > 0.93) white = true;
      }
    }
    return white;
  }

  const kept = new WeakMap(); // element -> keep, for elements added inside it later
  function style(el, parentKeep) {
    const cs = getComputedStyle(el);
    const svg = el instanceof SVGElement;
    if (!parentKeep && el.nodeName === 'svg') parentKeep = isWhiteDrawing(el);
    let { out, keep } = colours(cs, parentKeep, false, svg);
    if (el === document.body && !keep) {
      if (cs.backgroundImage.includes('url(')) out += set('background-image', 'none'); // light page textures
      // <body>'s background also fills the window, so <html> has to match it.
      const c = parse(cs.backgroundColor);
      if (c?.a > 0.5 && !(parse(getComputedStyle(root).backgroundColor)?.a > 0)) main.insertRule(`html:not(#_){background-color:${map(cs.backgroundColor, bg)}!important}`, main.cssRules.length);
    }
    const extra = ['', ''];
    if (!svg) {
      ['::before', '::after'].forEach((p, i) => {
        const ps = getComputedStyle(el, p);
        if (ps.content !== 'none' && ps.content !== 'normal') extra[i] = colours(ps, keep, true, false).out;
      });
    }
    kept.set(el, keep);
    if (!keep) queueInk(el, cs);
    return [keep, idFor(out, extra[0], extra[1])];
  }

  // --- dark drawings saved as images (equations, logos, diagrams) ----------
  const asked = new WeakSet();
  let inkBudget = 60, ink = [];
  function queueInk(el, cs) {
    let url;
    if (el.nodeName === 'IMG') url = el.currentSrc || el.src;
    else if (cs.backgroundImage.startsWith('url(') && !el.textContent.trim() && px(cs.width) <= 80) url = /^url\("(.*?)"\)/.exec(cs.backgroundImage)?.[1];
    if (!url || asked.has(el) || !/^data:image\/(svg|png|gif)|^https?:.*(svg|\.png|\.gif)/i.test(url)) return;
    asked.add(el);
    if (inkBudget-- > 0) ink.push([el, url]);
  }
  // Mostly see-through, mostly dark, nothing near white.
  async function isDarkInk(dataUrl) {
    if (!dataUrl) return false;
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const n = 64, ctx = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, n, n);
    const { data } = ctx.getImageData(0, 0, n, n);
    let clear = 0, dark = 0, light = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 60) clear++;
      else if (Math.max(data[i], data[i + 1], data[i + 2]) < 110) dark++;
      else if (Math.min(data[i], data[i + 1], data[i + 2]) > 200) light++;
    }
    const solid = n * n - clear;
    return clear > n * n * 0.25 && dark > solid * 0.5 && light < solid * 0.05;
  }
  // One at a time, in idle moments, so checking images never holds up the page.
  let asking = false;
  async function askInk() {
    if (asking) return;
    asking = true;
    while (ink.length) {
      const [el, url] = ink.shift();
      try {
        const data = await chrome.runtime.sendMessage({ type: 'image', url });
        await new Promise((r) => requestIdleCallback(r, { timeout: 300 }));
        if (await isDarkInk(data)) el.setAttribute(INK, '');
      } catch {} // unreadable image: leave it as it is
    }
    asking = false;
  }

  // --- walking the page ----------------------------------------------------
  const shadowOf = (el) => (el.nodeName.includes('-') || el.shadowRoot ? chrome.dom?.openOrClosedShadowRoot(el) ?? el.shadowRoot : null);
  // Chrome paints a light frame white inside a dark page. Good for an embedded chart, bad for
  // a see-through overlay (consent dialogs, banners), so those are told the page is light.
  function inOverlay(el) {
    for (let n = el; n; n = n.parentElement) if (/fixed|sticky/.test(getComputedStyle(n).position)) return true;
    return false;
  }
  const watched = new WeakSet();
  function walk(start, keep, writes) {
    const stack = [[start, keep]];
    while (stack.length) {
      const [el, k] = stack.pop();
      if (el.nodeName === 'IFRAME' && inOverlay(el)) writes.push([el, idFor('color-scheme:light!important;', '', '')]);
      if (SKIP.has(el.nodeName.toUpperCase())) continue;
      const [next, id] = style(el, k);
      writes.push([el, id]);
      if (el.nodeName === 'math') continue; // equations have thousands of parts, all inheriting one colour
      const shadow = shadowOf(el);
      if (shadow) { adopt(shadow); watch(shadow); for (const c of shadow.children) stack.push([c, next]); }
      for (const c of el.children) stack.push([c, next]);
    }
  }
  let cost = 0;
  function scan(starts) {
    const t = performance.now();
    adopt(document);
    withOriginal(() => {
      const writes = [];
      for (const el of starts) {
        if (!el.isConnected) continue;
        const parent = el.parentElement ?? el.getRootNode().host;
        walk(el, kept.get(parent) ?? false, writes);
      }
      for (const [el, id] of writes) if (el.getAttribute(ATTR) !== id) el.setAttribute(ATTR, id);
    });
    askInk();
    cost = performance.now() - t;
  }

  // --- keeping up with changes ----------------------------------------------
  let pending = new Set(), timer = 0, due = 0;
  function queue(el, delay) {
    pending.add(el);
    const at = performance.now() + Math.max(delay, cost * 5); // heavy pages are rescanned less often
    if (timer && due <= at) return;
    clearTimeout(timer);
    due = at;
    timer = setTimeout(flush, at - performance.now());
  }
  function flush() {
    timer = 0;
    const list = pending;
    pending = new Set();
    if (!active) return;
    if (list.has(root)) return evaluate();
    // Skip anything already covered by an ancestor in the same batch.
    scan([...list].filter((el) => {
      for (let p = el.parentElement; p; p = p.parentElement) if (list.has(p)) return false;
      return true;
    }));
  }
  const COLOURED = /color|background|border|fill|stroke|shadow/;
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      const el = r.target;
      if (r.type === 'attributes') {
        // Scroll effects rewrite style constantly; only colours matter here.
        if (r.attributeName === 'style' && !COLOURED.test(el.getAttribute('style') + r.oldValue)) continue;
        if (r.attributeName === 'class' && r.oldValue === el.getAttribute('class')) continue;
        queue(el === document.body ? root : el, 150);
      } else {
        for (const n of r.addedNodes) {
          if (n.nodeName === 'STYLE') queue(root, 200);
          else if (n.nodeType === 1 && (n.nodeName === 'IFRAME' || !SKIP.has(n.nodeName))) queue(n, 0);
        }
      }
    }
  });
  function watch(scope) {
    if (watched.has(scope)) return;
    watched.add(scope);
    observer.observe(scope, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'style', 'data-theme'] });
  }
  document.addEventListener('load', (e) => { if (active && e.target.nodeName === 'LINK') queue(root, 0); }, true);

  // --- deciding ------------------------------------------------------------
  function wanted() {
    const rule = choice ?? settings.sites[host];
    if (rule) return rule === 'on';
    if (settings.auto === 'ask') return false;
    // Once on, stay on while moving around a site without reloads.
    return (active || isArticle()) && !isDark();
  }
  function evaluate() {
    if (!document.body) return;
    const [yes, offer] = withOriginal(() => {
      const w = wanted();
      return [w, settings.sites[host] !== 'off' && (w || !isDark())];
    });
    if (yes) {
      active = true;
      watch(document);
      scan([root]);
    } else {
      active = false;
      main.disabled = veil.disabled = true;
    }
    showButton(offer || active ? (active ? 'dark' : 'light') : null, toggle, () => setSite('off'));
  }
  function toggle() {
    choice = active ? 'off' : 'on';
    evaluate();
  }
  async function setSite(rule) {
    const { sites } = await chrome.storage.sync.get(DEFAULTS);
    chrome.storage.sync.set({ sites: { ...sites, [host]: rule } });
  }
  const mightWant = () => {
    const rule = settings.sites[host];
    return rule ? rule === 'on' : settings.auto === 'articles' && looksLikeArticleUrl();
  };

  async function load() {
    settings = await chrome.storage.sync.get(DEFAULTS);
    resetSheets();
  }
  async function start() {
    await load();
    adopt(document);
    if (document.readyState === 'loading') {
      if (mightWant()) veil.disabled = false;
      await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
    }
    evaluate();
    if (document.readyState !== 'complete') addEventListener('load', evaluate, { once: true });
    // Pages built by script fill in late, and may navigate without loading a new page.
    const later = () => { for (const ms of [1500, 4000]) setTimeout(() => { if (!active) evaluate(); }, ms); };
    later();
    globalThis.navigation?.addEventListener('navigatesuccess', later);
  }
  start();

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'sync') return;
    const before = settings.sites[host];
    await load();
    if (changes.auto || before !== settings.sites[host]) { choice = null; active = false; } // judge the page afresh
    evaluate();
  });
  chrome.runtime.onMessage.addListener((msg, _, reply) => {
    if (msg.type === 'status') reply({ host, active });
    if (msg.type === 'toggle') toggle();
  });
})();
