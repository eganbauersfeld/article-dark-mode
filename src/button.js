// The round button in the bottom corner of a white page. Click: dark or back. Small x: never on this site.
(() => {
  const MOON = '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>';
  const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>';
  const CSS_TEXT = `
    :host { all: initial !important; position: fixed !important; right: 20px !important; bottom: 20px !important; z-index: 2147483647 !important; }
    button { all: unset; box-sizing: border-box; display: grid; place-items: center; cursor: pointer; border-radius: 50%; }
    svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .main { width: 40px; height: 40px; background: #26282b; color: #f7cf57; border: 1px solid #5f6368; box-shadow: 0 2px 8px rgba(0, 0, 0, .35); }
    .main svg { width: 20px; height: 20px; }
    .main:hover { background: #3a3d41; }
    .main.on { opacity: .55; }
    .main.on:hover, .main.on:focus-visible { opacity: 1; }
    .hide { position: absolute; top: -9px; right: -9px; width: 24px; height: 24px; background: #3a3d41; color: #e3e3e3; border: 1px solid #5f6368; opacity: 0; }
    .hide svg { width: 12px; height: 12px; }
    :host(:hover) .hide, .hide:focus-visible { opacity: 1; }
    .hide:hover { background: #55595e; }
    button:focus-visible { outline: 2px solid #a8c7fa; outline-offset: 2px; }
    @media print { :host { display: none !important; } }`;

  let host, main;
  function build(onToggle, onHide) {
    host = document.createElement('article-dark-button');
    const shadow = host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS_TEXT);
    shadow.adoptedStyleSheets = [sheet];
    const make = (cls, icon, act) => {
      const b = document.createElement('button');
      b.className = cls;
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
      b.addEventListener('click', (e) => { e.stopPropagation(); act(); });
      shadow.append(b);
      return b;
    };
    main = make('main', MOON, onToggle);
    const hide = make('hide', '<path d="M5 5l14 14M19 5 5 19"/>', onHide);
    hide.title = 'Never show on this site';
    hide.setAttribute('aria-label', hide.title);
  }

  // state: 'light', 'dark', or null for no button
  function showButton(state, onToggle, onHide) {
    if (!state) return host?.remove();
    if (!host) build(onToggle, onHide);
    const dark = state === 'dark';
    main.classList.toggle('on', dark);
    main.querySelector('svg').innerHTML = dark ? SUN : MOON;
    main.title = dark ? 'Back to original' : 'Make this page dark';
    main.setAttribute('aria-label', main.title);
    if (!host.isConnected) document.documentElement.append(host);
  }
  globalThis.__articleDark.showButton = showButton;
})();
