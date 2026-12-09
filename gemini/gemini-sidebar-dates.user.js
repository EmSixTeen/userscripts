// ==UserScript==
// @name         Gemini: Show last-modified date in sidebar
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      0.1.3
// @description  Shows when each chat was last modified in the Gemini sidebar. Warns visibly if it stops working.
// @author       EmSixTeen
// @license      MIT
// @match        https://gemini.google.com/*
// @noframes
// @run-at       document-start
// @inject-into  page
// @grant        none
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gemini/gemini-sidebar-dates.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gemini/gemini-sidebar-dates.user.js
// ==/UserScript==

(() => {
  'use strict';

  const VERSION = '0.1.2';
  const FORMAT = 'relative';        // 'relative' | 'absolute'
  const LOCALE = 'en-GB';
  const ITEM = '[data-test-id="conversation"]';
  const CLS = 'gsd-date';
  const NO_DATA_MS = 10000;         // wait before "hook failed" checks
  const STABLE_MS = 4000;           // sidebar quiet time before "partial" check

  // ---- Parser (tested in gemini-sidebar-dates.test.js; keep markers) ----
  // <parser>
  function parseChats(text) {
    const out = new Map();
    for (const line of String(text).split('\n')) {
      if (!line.startsWith('[')) continue;            // skip )]}' and length lines
      let rows;
      try { rows = JSON.parse(line); } catch { continue; }
      if (!Array.isArray(rows)) continue;
      for (const r of rows) {
        if (!Array.isArray(r) || r[0] !== 'wrb.fr' || typeof r[2] !== 'string') continue;
        let data;
        try { data = JSON.parse(r[2]); } catch { continue; }   // second parse
        (function walk(n) {
          if (!Array.isArray(n)) return;
          if (typeof n[0] === 'string' && n[0].startsWith('c_')
              && Array.isArray(n[5]) && Number.isFinite(n[5][0])) {
            out.set(n[0].slice(2), { title: n[1], ts: n[5][0] });
            return;
          }
          n.forEach(walk);
        })(data);
      }
    }
    return out; // Map: id -> { title, ts (Unix seconds) }
  }
  // </parser>

  // ---- State ----
  const chats = new Map();
  let responsesSeen = 0;
  let responsesParsed = 0;
  let chipShown = false;
  let noDataTimer = 0;
  let stableTimer = 0;
  let raf = 0;

  // ---- Failure reporting ----
  function warn(reason, err) {
    // Never log titles or tokens: only fixed reason strings and the stack.
    console.error(`[gemini-sidebar-dates v${VERSION}] ${reason}`, err || '');
    if (chipShown) return;
    try { if (sessionStorage.getItem('gsd-chip-dismissed')) return; } catch {}
    chipShown = true;
    const show = () => {
      const chip = document.createElement('div');
      chip.setAttribute('role', 'alert');
      chip.style.cssText = [
        'position:fixed', 'left:16px', 'bottom:16px', 'z-index:2147483647',
        'max-width:280px', 'padding:8px 12px', 'border-radius:12px',
        'display:flex', 'gap:8px', 'align-items:flex-start',
        'font:inherit', 'font-size:12px', 'line-height:16px',
        'background:var(--gem-sys-color--error-container, #f9dedc)',
        'color:var(--gem-sys-color--on-error-container, #410e0b)',
        'box-shadow:0 1px 3px rgba(0,0,0,.3)',
      ].join(';');
      const msg = document.createElement('span');
      msg.textContent = `Date script needs an update: ${reason}`;
      const x = document.createElement('button');
      x.textContent = '×';
      x.setAttribute('aria-label', 'Dismiss');
      x.style.cssText = 'all:unset;cursor:pointer;font-size:16px;line-height:16px';
      x.onclick = () => {
        try { sessionStorage.setItem('gsd-chip-dismissed', '1'); } catch {}
        chip.remove();
      };
      chip.append(msg, x);
      document.documentElement.appendChild(chip);
    };
    if (document.body) show();
    else document.addEventListener('DOMContentLoaded', show, { once: true });
  }

  const safe = (name, fn) => (...a) => {
    try { return fn(...a); } catch (e) { warn(`error in ${name}`, e); }
  };

  // ---- Network hook (passive; never changes the page's result) ----
  const ingest = safe('ingest', (text) => {
    responsesSeen++;
    const found = parseChats(text);
    if (found.size) responsesParsed++;
    let changed = false;
    for (const [id, v] of found) {
      const old = chats.get(id);
      if (!old || old.ts !== v.ts || old.title !== v.title) { chats.set(id, v); changed = true; }
    }
    if (changed) schedule();
  });

  const isBatch = (u) => typeof u === 'string' && u.includes('batchexecute');

  try {
    const origFetch = window.fetch;
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);
      try {
        const a0 = args[0];
        const url = typeof a0 === 'string' ? a0 : (a0 && a0.url) || String(a0);
        if (isBatch(url)) {
          p.then((r) => r.clone().text()).then(ingest).catch((e) => warn('fetch hook failed', e));
        }
      } catch (e) { warn('fetch hook failed', e); }
      return p;
    };

    const xo = XMLHttpRequest.prototype.open;
    const xs = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      try { this.__gsdBatch = isBatch(String(url)); } catch {}
      return xo.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function (...args) {
      try {
        if (this.__gsdBatch) {
          this.addEventListener('loadend', () => {
            try {
              const t = typeof this.response === 'string' ? this.response
                : (this.responseType === '' || this.responseType === 'text') ? this.responseText : '';
              ingest(t);
            } catch (e) { warn('xhr hook failed', e); }
          });
        }
      } catch (e) { warn('xhr hook failed', e); }
      return xs.apply(this, args);
    };
  } catch (e) { warn('could not install network hook', e); }

  // ---- Formatting ----
  const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  function relative(ts, now = new Date()) {
    const then = new Date(ts * 1000);
    const days = Math.round((midnight(now) - midnight(then)) / 864e5);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return plural(days, 'day');
    if (days < 30) return plural(Math.floor(days / 7), 'week');
    let months = (now.getFullYear() - then.getFullYear()) * 12 + now.getMonth() - then.getMonth();
    if (now.getDate() < then.getDate()) months--;
    if (months < 12) return plural(Math.max(months, 1), 'month');
    return plural(Math.floor(months / 12), 'year');
  }

  const absolute = (ts) =>
    new Date(ts * 1000).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

  // ---- Rendering ----
  function addStyle() {
    if (document.getElementById('gsd-style')) return;
    const s = document.createElement('style');
    s.id = 'gsd-style';
    s.textContent = `
      .${CLS} { flex: none; align-self: center; margin-inline: 8px; white-space: nowrap;
        font-size: 11px; line-height: 16px;
        color: var(--gem-sys-color--on-surface-low, var(--gem-sys-color--on-surface-variant, GrayText)); }
      ${ITEM}:has(.conversation-pin-icon) .${CLS} { margin-inline-end: 28px; }
      ${ITEM}:hover .${CLS}, ${ITEM}:focus-within .${CLS} { display: none; }`;
    (document.head || document.documentElement).appendChild(s);
  }

  const idOf = (item) => {
    const a = item.querySelector('a[href]');
    const m = a && /\/app\/([\w-]+)/.exec(a.getAttribute('href'));
    return m ? m[1] : null;
  };

  const render = safe('render', () => {
    raf = 0;
    addStyle();
    const items = document.querySelectorAll(ITEM);
    let changed = false;
    let missing = 0;
    for (const item of items) {
      const id = idOf(item);
      const data = id && chats.get(id);
      let el = item.querySelector(`.${CLS}`);
      if (!data) {
        if (el) { el.remove(); changed = true; }
        missing++;
        continue;
      }
      const text = FORMAT === 'absolute' ? absolute(data.ts) : relative(data.ts);
      // Prefer Gemini's own end slot (vertically centred); fall back to the link.
      const slot = item.querySelector('.trailing-content');
      const host = slot || item.querySelector('a') || item;
      if (el && el.dataset.cid === id && el.textContent === text && el.parentElement === host) continue;
      if (!el) {
        el = document.createElement('span');
        el.className = `${CLS} gds-body-s`;
      }
      if (el.parentElement !== host) host.insertBefore(el, slot ? slot.firstChild : null);
      el.dataset.cid = id;
      el.textContent = text;
      el.title = `${data.title || ''}\n${absolute(data.ts)}`.trim();
      changed = true;
    }
    health(items.length, missing, changed);
  });

  function schedule() {
    if (raf) return;
    raf = setTimeout(render, 100);
  }

  // ---- Health checks ----
  function health(itemCount, missing, changed) {
    if (itemCount && !noDataTimer) {
      noDataTimer = setTimeout(safe('no-data check', () => {
        if (chats.size) return;
        if (responsesSeen === 0) warn('no data requests seen (hook may not be installed)');
        else if (responsesSeen >= 3) warn('layout changed (no chats found in responses)');
      }), NO_DATA_MS);
    }
    if (changed || !stableTimer) {
      clearTimeout(stableTimer);
      stableTimer = setTimeout(safe('partial check', () => {
        const n = document.querySelectorAll(ITEM).length;
        if (!chats.size || n < 5) return;
        let miss = 0;
        for (const it of document.querySelectorAll(ITEM)) if (!it.querySelector(`.${CLS}`)) miss++;
        if (miss / n > 0.5) warn('layout changed (most chats have no date)');
      }), STABLE_MS);
    }
  }

  // ---- Observe sidebar changes ----
  const hasItem = (n) => n.nodeType === 1 && (n.matches(ITEM) || n.querySelector(ITEM));
  const startObserver = safe('observer', () => {
    new MutationObserver(safe('mutation', (muts) => {
      for (const m of muts) {
        if (m.target.closest && m.target.closest(ITEM)) { if (!m.target.closest(`.${CLS}`)) { schedule(); return; } continue; }
        for (const n of m.addedNodes) if (hasItem(n)) { schedule(); return; }
        for (const n of m.removedNodes) if (hasItem(n)) { schedule(); return; }
      }
    })).observe(document.documentElement, { childList: true, subtree: true });
    schedule();
  });
  startObserver();
})();
