// ==UserScript==
// @name         GTAForums: Quick navigation sidebar
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      2.4.2
// @description  Adds a collapsible sidebar map of forums and subforums beside the page content.
// @author       EmSixTeen
// @license      MIT
// @match        https://gtaforums.com/*
// @run-at       document-end
// @grant        GM_setValue
// @grant        GM_getValue
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gtaforums/gtaforums-quick-nav-sidebar.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gtaforums/gtaforums-quick-nav-sidebar.user.js
// ==/UserScript==

(() => {
  'use strict';

  const CACHE_KEY = 'gtaf_nav_tree_v2';
  const TIME_KEY = 'gtaf_nav_time_v2';
  const COLLAPSED_KEY = 'gtaf_nav_collapsed';
  const SECTIONS_KEY = 'gtaf_nav_sections'; // { cats: {name: false}, forums: {id: true} }
  const MAX_AGE = 24 * 60 * 60 * 1000;

  // ---------------------------------------------------------------------------
  // Styling. Edit the tokens at the top; everything else uses the site's own
  // theme variables (--theme-*, --sp-*, --gtaf-*) so it follows the site theme.
  // ---------------------------------------------------------------------------
  const CSS = `
    :root {
      /* Sizes */
      --gtaf-nav-w: 15rem;
      --gtaf-nav-w-collapsed: 2.5rem;
      --gtaf-nav-gap: var(--sp-4);
      --gtaf-header-h: 0px; /* set by script: the site's fixed header height */
      --gtaf-nav-top: calc(var(--gtaf-header-h) + var(--sp-4));
      --gtaf-nav-btn: 1.375rem; /* square box shared by the toggle, caret and +/- buttons */
      --gtaf-nav-icon-sm: .75rem; /* plus / minus */
      --gtaf-nav-icon-md: 1rem; /* caret */
      --gtaf-nav-icon-lg: 1.125rem; /* collapse button */
      --gtaf-nav-br: 7px;

      /* Spacing */
      --gtaf-nav-p-x: var(--sp-3);
      --gtaf-nav-p-y: var(--sp-2);
      --gtaf-nav-link-p-y: var(--sp-1);
      --gtaf-nav-sub-indent: var(--sp-6);

      /* Colours and motion */
      --gtaf-nav-surface: var(--gtafblue-700);
      --gtaf-nav-surface-hover: var(--gtafblue-600);
      --gtaf-nav-line: var(--gtafblue-500);
      --gtaf-nav-speed: .2s;

      /* Font Awesome Free v7 icons, used as masks so they take the text colour */
      --gtaf-icon-caret: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 640'><path d='M297.4 438.6C309.9 451.1 330.2 451.1 342.7 438.6L502.7 278.6C515.2 266.1 515.2 245.8 502.7 233.3C490.2 220.8 469.9 220.8 457.4 233.3L320 370.7L182.6 233.4C170.1 220.9 149.8 220.9 137.3 233.4C124.8 245.9 124.8 266.2 137.3 278.7L297.3 438.7z'/></svg>");
      --gtaf-icon-plus: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 640'><path d='M352 128C352 110.3 337.7 96 320 96C302.3 96 288 110.3 288 128L288 288L128 288C110.3 288 96 302.3 96 320C96 337.7 110.3 352 128 352L288 352L288 512C288 529.7 302.3 544 320 544C337.7 544 352 529.7 352 512L352 352L512 352C529.7 352 544 337.7 544 320C544 302.3 529.7 288 512 288L352 288L352 128z'/></svg>");
      --gtaf-icon-minus: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 640'><path d='M96 320C96 302.3 110.3 288 128 288L512 288C529.7 288 544 302.3 544 320C544 337.7 529.7 352 512 352L128 352C110.3 352 96 337.7 96 320z'/></svg>");
      --gtaf-icon-dbl: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 640'><path d='M105.4 297.4C92.9 309.9 92.9 330.2 105.4 342.7L265.4 502.7C277.9 515.2 298.2 515.2 310.7 502.7C323.2 490.2 323.2 469.9 310.7 457.4L173.3 320L310.6 182.6C323.1 170.1 323.1 149.8 310.6 137.3C298.1 124.8 277.8 124.8 265.3 137.3L105.3 297.3zM457.4 137.4L297.4 297.4C284.9 309.9 284.9 330.2 297.4 342.7L457.4 502.7C469.9 515.2 490.2 515.2 502.7 502.7C515.2 490.2 515.2 469.9 502.7 457.4L365.3 320L502.6 182.6C515.1 170.1 515.1 149.8 502.6 137.3C490.1 124.8 469.8 124.8 457.3 137.3z'/></svg>");
    }

    /* The page body becomes a row: [sidebar][content] */
    #ipsLayout_body.gtaf-has-nav {
      --gtaf-nav-cur-w: var(--gtaf-nav-w);
      display: flex;
      align-items: flex-start;
      gap: var(--gtaf-nav-gap);
    }

    #ipsLayout_body.gtaf-has-nav.gtaf-collapsed {
      --gtaf-nav-cur-w: var(--gtaf-nav-w-collapsed);
    }

    #ipsLayout_body #ipsLayout_contentArea {
      width: 100%;
    }

    /* Force hide anything else to prevent conflicts. Removes the Christmas decoration, sorry. */
    #ipsLayout_body > :not(#gtaf-nav,#ipsLayout_contentArea) {
      display: none;
    }

    /* Widen the page by the sidebar's width instead of squeezing the content */
    .gtaf-widen {
      inline-size: 100%; /* fill the parent: do not shrink to fit the page content */
      max-inline-size: calc(var(--gtaf-orig-max) + var(--gtaf-nav-cur-w) + var(--gtaf-nav-gap)) !important;
    }

    .gtaf-nav {
      flex: none;
      box-sizing: border-box;
      inline-size: var(--gtaf-nav-cur-w);
      position: sticky;
      inset-block-start: var(--gtaf-nav-top);
      max-block-size: calc(100vh - var(--gtaf-nav-top) - var(--gtaf-nav-gap));
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background: var(--gtafblue-800, #152832);
      color: rgb(var(--theme-text_color, 210, 211, 229));
      border: var(--border-1px, 1px solid rgba(210, 211, 229, 0.15));
      border-radius: var(--gtaf-nav-br, 7px);
      box-shadow: var(--box--boxShadow, none);
      font-size: .8125rem;
      transition: inline-size var(--gtaf-nav-speed);
    }

    /* Header bar with the collapse button */
    .gtaf-nav__bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-block: var(--gtaf-nav-p-y);
      padding-inline: var(--gtaf-nav-p-x);
      background: var(--box--backgroundColor);
      color: rgb(var(--theme-section_title_font, 255, 255, 255));
      font-size: .75rem;
    }

    .gtaf-nav__title {
      letter-spacing: 0.06em;
      text-transform: uppercase;
      font-family: Oswald;
    }

    /* Art Deco font and pink glow: GTAForums VI theme only */
    html[data-gtaf-theme="12"] .gtaf-nav__title {
      /* em units: the glow scales with the font size */
      text-shadow:
        0 0 0.06em #fff,
        0 0 0.17em #fff,
        0 0 0.56em #fff,
        0 0 0.83em #f09,
        0 0 1.39em #f09,
        0 0 1.67em #f09;
      font-family: 'GTAArtDeco_Regular';
    }

    .gtaf-nav__toggle {
      all: unset;
      cursor: pointer;
      display: grid;
      place-items: center;
      inline-size: var(--gtaf-nav-btn);
      block-size: var(--gtaf-nav-btn);
      line-height: 1;
      opacity: .3;
      transition: opacity var(--gtaf-nav-speed);
    }

    .gtaf-nav__toggle::before {
      content: '';
      display: block;
      inline-size: var(--gtaf-nav-icon-lg);
      block-size: var(--gtaf-nav-icon-lg);
      background: currentColor;
      -webkit-mask: var(--gtaf-icon-dbl) center / contain no-repeat;
      mask: var(--gtaf-icon-dbl) center / contain no-repeat;
      transition: transform var(--gtaf-nav-speed);
    }

    .gtaf-nav--collapsed .gtaf-nav__toggle::before {
      transform: rotate(180deg);
    }

    .gtaf-nav__toggle:hover,
    .gtaf-nav__toggle:focus-visible {
      opacity: 1;
    }

    .gtaf-nav--collapsed .gtaf-nav__title,
    .gtaf-nav--collapsed .gtaf-nav__body {
      display: none;
    }

    .gtaf-nav--collapsed .gtaf-nav__bar {
      justify-content: center;
      padding-inline: 0;
    }

    .gtaf-nav__body {
      overflow-y: auto; /* overflow-block has too little browser support */
      border-block-start: 1px solid var(--gtaf-nav-line);
    }

    .gtaf-nav__body ul {
      list-style: none;
      margin: 0;
      padding-block: var(--gtaf-nav-p-y);
      padding-inline: 0;
    }

    .gtaf-nav__message {
      padding-block: var(--gtaf-nav-p-x);
      padding-inline: var(--gtaf-nav-p-x);
    }

    .gtaf-nav__cat:not(:first-child) {
      border-block-start: 1px solid var(--gtaf-nav-line);
    }

    /* Category label: accordion toggle (caret down = open, left = closed) */
    .gtaf-nav__label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      list-style: none;
      margin: 0;
      padding-block: var(--gtaf-nav-p-y);
      padding-inline: var(--gtaf-nav-p-x);
      background: var(--gtaf-nav-surface);
      font-size: .625rem;
      font-weight: bold;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      font-family: Oswald;
      opacity: .7;
    }

    html[data-gtaf-theme="12"] .gtaf-nav__label {
      font-family: 'GTAArtDeco_Regular';
    }

    .gtaf-nav__label:hover {
      opacity: 1;
    }

    .gtaf-nav__label::-webkit-details-marker {
      display: none;
    }

    .gtaf-nav__label::after {
      content: '';
      flex: none;
      inline-size: var(--gtaf-nav-btn);
      block-size: var(--gtaf-nav-btn);
      background: currentColor;
      -webkit-mask: var(--gtaf-icon-caret) center / var(--gtaf-nav-icon-md) no-repeat;
      mask: var(--gtaf-icon-caret) center / var(--gtaf-nav-icon-md) no-repeat;
      transition: transform var(--gtaf-nav-speed);
    }

    .gtaf-nav__cat:not([open]) > .gtaf-nav__label::after {
      transform: rotate(90deg);
    }

    .gtaf-nav__cat > ul > li:last-child > .gtaf-nav__forum > .gtaf-nav__sub,
    .gtaf-nav__cat > ul summary + ul li:last-child {
      padding-block-end: 0;
    }

    /* Links (forums and subforums) */
    .gtaf-nav a {
      display: block;
      padding-block: var(--gtaf-nav-link-p-y);
      padding-inline: var(--gtaf-nav-p-x);
      font-family: Oswald;
      letter-spacing: .0125em;
      text-shadow: 0 2px 0 black;
      color: rgb(var(--theme-link));
    }

    .gtaf-nav a:hover {
      color: rgb(var(--theme-link_hover));
    }

    .gtaf-nav a[aria-current="page"] {
      color: rgb(var(--theme-link_hover));
    }

    .gtaf-nav__sub a {
      padding-inline-start: var(--gtaf-nav-sub-indent);
      font-family: inherit; /* the page's normal font, not Oswald */
      font-size: .75rem;
      font-weight: normal;
      letter-spacing: unset;
      text-shadow: unset;
      opacity: .85;
    }

    html[data-gtaf-theme="12"] .gtaf-nav__sub a {
      font-weight: bold;
      font-family:
        "GTAArtDeco_Regular",
        "Inter",
        -apple-system,
        BlinkMacSystemFont,
        "Segoe UI",
        Roboto,
        Helvetica,
        Arial,
        sans-serif,
        "Apple Color Emoji",
        "Segoe UI Emoji",
        "Segoe UI Symbol";
    }

    /* Forums with subforums: link on the left, +/- button on the right */
    .gtaf-nav__forum > summary {
      display: flex;
      align-items: center;
      cursor: pointer;
      list-style: none;
    }

    .gtaf-nav__forum > summary::-webkit-details-marker {
      display: none;
    }

    .gtaf-nav__forum > summary a {
      flex: 1 1 auto;
      min-inline-size: 0;
    }

    /* A real element (not a pseudo-element) so it can have its own hover, separate from the link */
    .gtaf-nav__btn {
      position: relative;
      flex: none;
      box-sizing: border-box;
      inline-size: var(--gtaf-nav-btn);
      block-size: var(--gtaf-nav-btn);
      margin-inline-end: var(--gtaf-nav-p-x);
      background: var(--gtaf-nav-surface);
      border-radius: .25em;
      outline: 1px solid var(--gtaf-nav-line);
    }

    .gtaf-nav__btn::before {
      content: '';
      position: absolute;
      inset: 0;
      background: currentColor;
      -webkit-mask: var(--gtaf-icon-plus) center / var(--gtaf-nav-icon-sm) no-repeat;
      mask: var(--gtaf-icon-plus) center / var(--gtaf-nav-icon-sm) no-repeat;
    }

    .gtaf-nav__forum[open] > summary .gtaf-nav__btn::before {
      -webkit-mask-image: var(--gtaf-icon-minus);
      mask-image: var(--gtaf-icon-minus);
    }

    .gtaf-nav__btn:hover {
      background: var(--gtaf-nav-surface-hover);
    }

    .gtaf-nav__btn:hover::before {
      color: #fff;
    }

    /* The site switches to its mobile layout at this width; hide the sidebar */
    @media (max-width: 979px) {
      .gtaf-nav {
        display: none;
      }

      #ipsLayout_body.gtaf-has-nav {
        display: block;
      }
    }

    /* The sidebar replaces the container's side padding */
    body.ipsApp_front .ipsLayout_container {
      padding-inline: 0;
    }
  `;


  // Theme ID: from the footer theme menu, else from the built CSS path (css_built_<id>)
  function detectTheme() {
    const checked = document.querySelector('#elNavTheme_menu .ipsMenu_itemChecked button[name="id"]');
    if (checked && checked.value) return checked.value;
    const css = document.querySelector('link[href*="css_built_"]');
    const m = css && css.href.match(/css_built_(\d+)/);
    return m ? m[1] : null;
  }

  function addStyle() {
    const theme = detectTheme();
    if (theme) document.documentElement.dataset.gtafTheme = theme;
    if (document.getElementById('gtaf-nav-style')) return;
    const s = document.createElement('style');
    s.id = 'gtaf-nav-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------------------
  // Data: scrape the forum index into { name, url, children: [...] }
  // ---------------------------------------------------------------------------
  const clean = (s) => s.replace(/\s+/g, ' ').trim(); // \s includes &nbsp;

  function scrape(doc) {
    return [...doc.querySelectorAll('li[data-categoryid]')]
      .map((cat) => {
        const a = cat.querySelector('.cForumTitle a:not(.cForumToggle)');
        const forums = [...cat.querySelectorAll('li[data-forumid]')]
          .map((f) => {
            const fa = f.querySelector('.ipsDataItem_title a');
            return {
              name: fa ? clean(fa.textContent) : '',
              url: fa ? fa.href : null,
              children: [...f.querySelectorAll('.ipsDataItem_subList a')]
                .map((s) => ({ name: clean(s.textContent), url: s.href }))
                .filter((s) => s.name),
            };
          })
          .filter((f) => f.name);
        return { name: a ? clean(a.textContent) : '', url: a ? a.href : null, children: forums };
      })
      .filter((c) => c.name && c.children.length);
  }

  // ---------------------------------------------------------------------------
  // Page helpers
  // ---------------------------------------------------------------------------
  const forumId = (url) => ((url || '').match(/\/forum\/(\d+)/) || [])[1] || null;

  // Only link to this site (cached/scraped data is never trusted blindly)
  function safeUrl(url) {
    try {
      const u = new URL(url, location.origin);
      return u.origin === location.origin ? u.href : null;
    } catch {
      return null;
    }
  }

  // The forum you are viewing: from the URL, or the last forum link in the breadcrumbs
  function currentForumId() {
    const fromUrl = forumId(location.pathname);
    if (fromUrl) return fromUrl;
    const crumbs = document.querySelectorAll('.ipsBreadcrumb a[href*="/forum/"]');
    const last = crumbs[crumbs.length - 1];
    return last ? forumId(last.getAttribute('href')) : null;
  }

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  function link(item, currentId) {
    const a = el('a', null, item.name);
    const href = safeUrl(item.url);
    if (href) a.href = href;
    if (currentId && forumId(item.url) === currentId) a.setAttribute('aria-current', 'page');
    return a;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------
  function loadSections() {
    try {
      const v = JSON.parse(GM_getValue(SECTIONS_KEY, '{}'));
      return { cats: v.cats || {}, forums: v.forums || {} };
    } catch {
      return { cats: {}, forums: {} };
    }
  }

  function buildBody(tree, currentId) {
    const saved = loadSections();
    const remember = (group, key, open) => {
      saved[group][key] = open;
      GM_setValue(SECTIONS_KEY, JSON.stringify(saved));
    };
    const hasCurrent = (forum) => Boolean(currentId) && (forumId(forum.url) === currentId
      || forum.children.some((s) => forumId(s.url) === currentId));

    const body = el('div', 'gtaf-nav__body');
    if (!tree.length) {
      body.append(el('p', 'gtaf-nav__message',
        'Could not load the forum list. The site layout may have changed.'));
      return body;
    }
    for (const cat of tree) {
      const group = el('details', 'gtaf-nav__cat');
      // Open unless the user closed it; always open the one holding the current forum
      group.open = saved.cats[cat.name] !== false || cat.children.some(hasCurrent);
      group.dataset.was = group.open; // the initial 'toggle' event must not overwrite the saved choice
      group.addEventListener('toggle', () => {
        if (String(group.open) !== group.dataset.was) remember('cats', cat.name, group.open);
        group.dataset.was = group.open;
      });
      group.append(el('summary', 'gtaf-nav__label', cat.name));
      const list = el('ul');
      for (const forum of cat.children) {
        const li = el('li');
        if (forum.children.length) {
          const d = el('details', 'gtaf-nav__forum');
          const fid = forumId(forum.url);
          d.open = hasCurrent(forum) || (fid !== null && saved.forums[fid] === true);
          d.dataset.was = d.open;
          if (fid !== null) {
            d.addEventListener('toggle', () => {
              if (String(d.open) !== d.dataset.was) remember('forums', fid, d.open);
              d.dataset.was = d.open;
            });
          }
          const s = el('summary');
          s.append(link(forum, currentId), el('span', 'gtaf-nav__btn'));
          const sub = el('ul', 'gtaf-nav__sub');
          for (const child of forum.children) {
            const cli = el('li');
            cli.append(link(child, currentId));
            sub.append(cli);
          }
          d.append(s, sub);
          li.append(d);
        } else {
          li.append(link(forum, currentId));
        }
        list.append(li);
      }
      group.append(list);
      body.append(group);
    }
    return body;
  }

  function mount(tree) {
    document.getElementById('gtaf-nav')?.remove();
    const page = document.getElementById('ipsLayout_body');
    const content = document.getElementById('ipsLayout_contentArea');
    if (!page || !content) {
      console.error('[GTAForums nav] #ipsLayout_body / #ipsLayout_contentArea not found; the site layout may have changed.');
      return;
    }

    const nav = el('nav', 'gtaf-nav');
    nav.id = 'gtaf-nav';
    nav.setAttribute('aria-label', 'Forum navigation');

    const bar = el('div', 'gtaf-nav__bar');
    const title = el('span', 'gtaf-nav__title', 'Navigation');
    const toggle = el('button', 'gtaf-nav__toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-controls', 'gtaf-nav-body');
    bar.append(title, toggle);

    const body = buildBody(tree, currentForumId());
    body.id = 'gtaf-nav-body';
    nav.append(bar, body);

    // Widen the page by the sidebar's width: find the element (page or an
    // ancestor) that limits the width, and raise its max-width.
    if (!page.classList.contains('gtaf-has-nav')) {
      for (let n = page; n && n !== document.documentElement; n = n.parentElement) {
        const max = getComputedStyle(n).maxWidth;
        if (max && max !== 'none') {
          n.style.setProperty('--gtaf-orig-max', max);
          n.classList.add('gtaf-widen');
          break;
        }
      }
    }
    page.classList.add('gtaf-has-nav');
    page.insertBefore(nav, content);

    const setCollapsed = (collapsed) => {
      nav.classList.toggle('gtaf-nav--collapsed', collapsed);
      page.classList.toggle('gtaf-collapsed', collapsed);
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.title = collapsed ? 'Show navigation' : 'Hide navigation';
      toggle.setAttribute('aria-label', toggle.title);
    };
    setCollapsed(Boolean(GM_getValue(COLLAPSED_KEY, false)));
    toggle.addEventListener('click', () => {
      const next = !nav.classList.contains('gtaf-nav--collapsed');
      setCollapsed(next);
      GM_setValue(COLLAPSED_KEY, next);
    });
  }

  // ---------------------------------------------------------------------------
  // Start: show the cached list at once, refresh it once a day
  // ---------------------------------------------------------------------------
  function refresh(hadCache) {
    fetch('/', { credentials: 'same-origin' })
      .then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      })
      .then((html) => {
        const tree = scrape(new DOMParser().parseFromString(html, 'text/html'));
        if (!tree.length) throw new Error('no categories found');
        GM_setValue(CACHE_KEY, JSON.stringify(tree));
        GM_setValue(TIME_KEY, Date.now());
        mount(tree);
      })
      .catch((err) => {
        console.error('[GTAForums nav] could not refresh the forum list', err);
        if (!hadCache) mount([]); // show a visible notice instead of nothing
      });
  }

  // The site's header is fixed and shrinks on scroll. Keep the sticky sidebar
  // below it by publishing the header's current bottom edge as --gtaf-header-h.
  function trackHeader() {
    const root = document.documentElement;
    const nav = () => document.getElementById('gtaf-nav');
    let header = null;
    let observer = null;

    const findHeader = () => {
      for (const e of document.elementsFromPoint(window.innerWidth / 2, 1)) {
        if (nav()?.contains(e)) continue;
        for (let n = e; n && n !== document.body; n = n.parentElement) {
          const pos = getComputedStyle(n).position;
          if (pos === 'fixed' || pos === 'sticky') return n;
        }
      }
      return null;
    };

    const update = () => {
      if (!header || !header.isConnected) {
        header = findHeader();
        observer?.disconnect();
        if (header) {
          observer = new ResizeObserver(update);
          observer.observe(header);
        }
      }
      const bottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
      root.style.setProperty('--gtaf-header-h', bottom + 'px');
    };

    let queued = false;
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        update();
      });
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
  }

  function init() {
    addStyle();
    trackHeader();
    let tree = null;
    try { tree = JSON.parse(GM_getValue(CACHE_KEY, 'null')); } catch { /* ignore a bad cache */ }
    const fresh = tree && Date.now() - GM_getValue(TIME_KEY, 0) < MAX_AGE;
    if (tree && tree.length) mount(tree);
    if (!fresh) refresh(Boolean(tree && tree.length));
  }

  init();
})();
