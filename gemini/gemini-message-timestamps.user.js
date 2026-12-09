// ==UserScript==
// @name         Gemini: Show message timestamps
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      0.1.10
// @description  Shows the time of each message exchange in a Gemini chat. Warns visibly if it stops working.
// @author       EmSixTeen
// @license      MIT
// @match        https://gemini.google.com/*
// @noframes
// @run-at       document-start
// @inject-into  page
// @grant        none
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gemini/gemini-message-timestamps.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gemini/gemini-message-timestamps.user.js
// ==/UserScript==

(() => {
  'use strict';

  const VERSION = '0.1.9';
  const TURN = '.conversation-container[id]';
  const CLS = 'gmt-time';
  const NO_DATA_MS = 10000;
  const STABLE_MS = 4000;

  // ---- Parser (tested in gemini-message-timestamps.test.js; keep markers) ----
  // Turn = [[c_<chat>, r_<turn>], null, [prompt..], [responses..], [seconds, nanos], ..]
  // <parser>
  function parseTurns(text) {
    const out = new Map();
    for (const line of String(text).split('\n')) {
      if (!line.startsWith('[')) continue;
      let rows;
      try { rows = JSON.parse(line); } catch { continue; }
      if (!Array.isArray(rows)) continue;
      for (const r of rows) {
        if (!Array.isArray(r) || r[0] !== 'wrb.fr' || typeof r[2] !== 'string') continue;
        let data;
        try { data = JSON.parse(r[2]); } catch { continue; }
        (function walk(n) {
          if (!Array.isArray(n)) return;
          const ids = n[0];
          if (Array.isArray(ids) && typeof ids[0] === 'string' && ids[0].startsWith('c_')
              && typeof ids[1] === 'string' && ids[1].startsWith('r_')
              && Array.isArray(n[4]) && Number.isFinite(n[4][0])) {
            out.set(ids[1].slice(2), n[4][0]);
            return;
          }
          n.forEach(walk);
        })(data);
      }
    }
    return out; // Map: turn id (without "r_") -> Unix seconds
  }
  // </parser>

  // Debug: in the console run  localStorage.gmtDebug = '1'  and reload.
  // Then open a chat and run  copy(__gmtShapes.join('\n'))
  // Records the STRUCTURE of responses with message IDs. Redacted: strings
  // become "s<length>", IDs keep only a prefix, numbers become "n" unless
  // they look like Unix seconds ("TS:<value>").
  let DEBUG = false;
  try { DEBUG = localStorage.getItem('gmtDebug') === '1'; } catch {}
  const shapes = (window.__gmtShapes = []);
  if (DEBUG) console.log(`[gemini-message-timestamps v${VERSION}] debug on`);

  // <shape>
  function shape(n, depth = 0) {
    if (n === null || typeof n === 'boolean') return n;
    if (typeof n === 'number') return Number.isInteger(n) && n > 1.4e9 && n < 2.1e9 ? `TS:${n}` : 'n';
    if (typeof n === 'string') {
      const m = /^(r?c_|r_)[0-9a-f]{8,}$/.exec(n);
      return m ? `id:${m[1]}` : `s${n.length}`;
    }
    if (Array.isArray(n)) {
      if (depth >= 20) return `[\u2026${n.length}]`;
      const out = n.slice(0, 60).map((x) => shape(x, depth + 1));
      if (n.length > 60) out.push(`+${n.length - 60} more`);
      return out;
    }
    return typeof n;
  }
  function debugShapes(text, path) {
    if (!/batchexecute/.test(path)) {
      // Outline only: letters -> "a", digit runs -> "0". No real text survives.
      const o = String(text).slice(0, 400).replace(/[A-Za-z]+/g, 'a').replace(/\d+/g, '0');
      shapes.push(`OUTLINE ${path} ${o}`);
    }
    for (const line of String(text).split('\n')) {
      if (!line.startsWith('[')) continue;
      let rows;
      try { rows = JSON.parse(line); } catch { continue; }
      if (!Array.isArray(rows)) continue;
      for (const r of rows) {
        if (!Array.isArray(r) || r[0] !== 'wrb.fr' || typeof r[2] !== 'string') continue;
        let data;
        try { data = JSON.parse(r[2]); } catch { continue; }
        let out = `${String(r[1]).slice(0, 12)} ${JSON.stringify(shape(data))}`;
        // batchexecute carries many unrelated calls: keep only message ones.
        if (/batchexecute/.test(path) && !/id:r_/.test(out)) continue;
        out = `${path.split('/').pop()} ${out}`;
        shapes.push(out);
        console.log(`[gemini-message-timestamps v${VERSION}] debug: captured ${shapes.length}`);
      }
    }
  }
  // </shape>

  const times = new Map();
  let responsesSeen = 0;
  let chipShown = false;
  let noDataTimer = 0;
  let stableTimer = 0;
  let pending = 0;

  // ---- Failure reporting (no titles, text or tokens in logs) ----
  function warn(reason, err) {
    console.error(`[gemini-message-timestamps v${VERSION}] ${reason}`, err || '');
    if (chipShown) return;
    try { if (sessionStorage.getItem('gmt-chip-dismissed')) return; } catch {}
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
      msg.textContent = `Timestamp script needs an update: ${reason}`;
      const x = document.createElement('button');
      x.textContent = '×';
      x.setAttribute('aria-label', 'Dismiss');
      x.style.cssText = 'all:unset;cursor:pointer;font-size:16px;line-height:16px';
      x.onclick = () => {
        try { sessionStorage.setItem('gmt-chip-dismissed', '1'); } catch {}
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

  // ---- Network hook (passive) ----
  const pathOf = (u) => {
    try { const x = new URL(u, location.href); return DEBUG ? x.host + x.pathname : x.pathname; }
    catch { return '?'; }
  };
  const ingest = safe('ingest', (text, path = '?') => {
    responsesSeen++;
    if (DEBUG) {
      // Path only (no query string, which holds tokens); sizes, never content.
      console.log(`[gemini-message-timestamps v${VERSION}] debug: seen ${path} (${String(text).length} chars)`);
      debugShapes(text, path);
    }
    let changed = false;
    for (const [id, ts] of parseTurns(text)) {
      if (times.get(id) !== ts) { times.set(id, ts); changed = true; }
    }
    if (changed) schedule();
  });

  // New messages arrive through the streaming endpoint (not batchexecute),
  // so hook every Gemini data call; the parser ignores anything else.
  // In debug mode, watch every call except static files and blocked logging.
  const isBatch = (u) => typeof u === 'string'
    && (u.includes('batchexecute') || u.includes('/_/BardChatUi/data/')
      || (DEBUG && !/\.(js|css|png|jpe?g|gif|svg|webp|woff2?|ico|mp4|json)(\?|$)/.test(u)
          && !u.includes('play.google.com/log')));
  try {
    const of = window.fetch;
    window.fetch = function (...a) {
      const p = of.apply(this, a);
      try {
        const u = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || String(a[0]);
        if (isBatch(u)) {
          const path = pathOf(u);
          p.then((r) => r.clone().text()).then((t) => ingest(t, path)).catch((e) => warn('fetch hook failed', e));
        }
      } catch (e) { warn('fetch hook failed', e); }
      return p;
    };
    const xo = XMLHttpRequest.prototype.open;
    const xs = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (m, u, ...r) {
      try { this.__gmtBatch = isBatch(String(u)); this.__gmtPath = pathOf(String(u)); } catch {}
      return xo.call(this, m, u, ...r);
    };
    XMLHttpRequest.prototype.send = function (...a) {
      try {
        if (this.__gmtBatch) this.addEventListener('loadend', () => {
          try {
            ingest(typeof this.response === 'string' ? this.response
              : (this.responseType === '' || this.responseType === 'text') ? this.responseText : '', this.__gmtPath);
          } catch (e) { warn('xhr hook failed', e); }
        });
      } catch (e) { warn('xhr hook failed', e); }
      return xs.apply(this, a);
    };
  } catch (e) { warn('could not install network hook', e); }

  // ---- Rendering ----
  // e.g. "Dec 9 \u2022 09:44" (adds the year for other years)
  const fmt = (ts) => {
    const d = new Date(ts * 1000);
    const month = d.toLocaleString('en-US', { month: 'short' });
    const year = d.getFullYear() === new Date().getFullYear() ? '' : `, ${d.getFullYear()}`;
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `${month} ${d.getDate()}${year} \u2022 ${time}`;
  };
  // e.g. "2026-12-09 \u2022 09:44" (local time)
  const full = (ts) => {
    const d = new Date(ts * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} \u2022 ${p(d.getHours())}:${p(d.getMinutes())}`;
  };

  function addStyle() {
    if (document.getElementById('gmt-style')) return;
    const s = document.createElement('style');
    s.id = 'gmt-style';
    s.textContent = `.${CLS} { align-self: center; margin-inline-start: 8px; white-space: nowrap;
      font-size: 12px; line-height: 16px;
      color: var(--gem-sys-color--on-surface-low, var(--gem-sys-color--on-surface-variant, GrayText)); }`;
    (document.head || document.documentElement).appendChild(s);
  }

  // New messages arrive through a call the page hooks cannot see, so the
  // server time is unknown until reload. Fallback: the newest turn, seen while
  // its reply is still streaming, gets the local clock when the reply completes.
  function localTime(t, isLast) {
    const footer = t.querySelector('.response-footer');
    const done = !!footer && footer.classList.contains('complete');
    if (t.dataset.gmtSeen === undefined) {
      t.dataset.gmtSeen = '1';
      if (!done && isLast) t.dataset.gmtLive = '1';
    }
    if (t.dataset.gmtLive && done && !t.dataset.gmtLocal) {
      t.dataset.gmtLocal = String(Math.floor(Date.now() / 1000));
    }
    return t.dataset.gmtLocal ? Number(t.dataset.gmtLocal) : undefined;
  }

  // Show or update the time label in a turn. Returns true if changed.
  function put(t, host, ts, approx) {
    let el = t.querySelector(`.${CLS}`);
    if (ts === undefined) { if (el) { el.remove(); return true; } return false; }
    const text = fmt(ts);
    const tip = approx ? `${full(ts)} (local clock)` : full(ts);
    if (el && el.dataset.tid === t.id && el.textContent === text && el.title === tip
        && el.parentElement === host) return false;
    if (!el) {
      el = document.createElement('span');
      el.className = `${CLS} gds-body-s`;
    }
    if (el.parentElement !== host) host.appendChild(el);
    el.dataset.tid = t.id;
    el.textContent = text;
    el.title = tip;
    return true;
  }

  const render = safe('render', () => {
    pending = 0;
    addStyle();
    const turns = document.querySelectorAll(TURN);
    const last = turns[turns.length - 1];
    let changed = false;
    for (const t of turns) {
      const server = times.get(t.id);
      const local = server === undefined ? localTime(t, t === last) : undefined;
      // Host: the action row under the response; fall back to the turn itself.
      const host = t.querySelector('.buttons-container-v2') || t;
      changed = put(t, host, server ?? local, server === undefined) || changed;
    }
    health(turns.length, changed);
  });

  function schedule() {
    if (pending) return;
    pending = setTimeout(render, 100);
  }

  // ---- Health checks ----
  function health(turnCount, changed) {
    if (turnCount && !noDataTimer) {
      noDataTimer = setTimeout(safe('no-data check', () => {
        if (times.size) return;
        if (responsesSeen === 0) warn('no data requests seen (hook may not be installed)');
        else if (responsesSeen >= 3) warn('layout changed (no message times found in responses)');
      }), NO_DATA_MS);
    }
    if (changed || !stableTimer) {
      clearTimeout(stableTimer);
      stableTimer = setTimeout(safe('partial check', () => {
        const turns = document.querySelectorAll(TURN);
        if (!times.size || turns.length < 2) return;
        let miss = 0;
        for (const t of turns) if (!t.querySelector(`.${CLS}`)) miss++;
        if (miss / turns.length > 0.5) warn('layout changed (most messages have no time)');
      }), STABLE_MS);
    }
  }

  // ---- Observe the chat ----
  const hasTurn = (n) => n.nodeType === 1 && (n.matches(TURN) || n.querySelector(TURN));
  safe('observer', () => {
    new MutationObserver(safe('mutation', (muts) => {
      for (const m of muts) {
        // Reply finished streaming: its footer gains the "complete" class
        if (m.type === 'attributes') {
          if (m.target.matches && m.target.matches('.response-footer')) { schedule(); return; }
          continue;
        }
        for (const n of m.addedNodes) if (hasTurn(n)) { schedule(); return; }
        for (const n of m.removedNodes) if (hasTurn(n)) { schedule(); return; }
      }
    })).observe(document.documentElement, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class'],
    });
    schedule();
  })();
})();
