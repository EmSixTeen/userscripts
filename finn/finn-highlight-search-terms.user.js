// ==UserScript==
// @name         Finn.no: Highlight search terms on ad
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      1.0.1
// @description  Highlights your last search terms on ad pages.
// @author       EmSixTeen
// @license      MIT
// @match        https://www.finn.no/*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/finn/finn-highlight-search-terms.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/finn/finn-highlight-search-terms.user.js
// ==/UserScript==

(() => {
  const KEY = 'tm-finn-last-q';
  const MAX_AGE = 60 * 60 * 1000; // 1 h

  // 1. Save query while on a search page
  let lastHref = '';
  function saveQuery() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    if (!location.pathname.includes('/search')) return;
    const q = new URLSearchParams(location.search).get('q');
    if (q) localStorage.setItem(KEY, JSON.stringify({ q, t: Date.now() }));
  }
  saveQuery();
  setInterval(saveQuery, 500);

  // 2. Only highlight on ad pages
  if (!location.pathname.includes('/item/')) return;

  let saved;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { return; }
  if (!saved || Date.now() - saved.t > MAX_AGE) return;

  // Parse query: "phrases", words, ( ), OR, -negation (also -( ... ))
  function parseTerms(q) {
    const terms = new Set();
    const stack = []; // one negation flag per open "("
    const isNeg = () => stack.some(Boolean);
    const tokens = /(-?)\(|\)|(-?)"([^"]*)"|(-?)([^\s()"]+)/g;
    for (const m of q.matchAll(tokens)) {
      if (m[0].endsWith('(')) { stack.push(m[1] === '-'); continue; }
      if (m[0] === ')') { stack.pop(); continue; }
      const negated = m[2] === '-' || m[4] === '-' || isNeg();
      const term = (m[3] ?? m[5] ?? '').trim();
      if (negated || !term || term === 'OR' || term === 'AND') continue;
      terms.add(term);
    }
    // Longest first, so "next generation" wins over "next"
    return [...terms].sort((a, b) => b.length - a.length);
  }

  const terms = parseTerms(saved.q);
  if (!terms.length) return;

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(terms.map(esc).join('|'), 'gi');
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'MARK']);

  function highlight(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n =>
        SKIP.has(n.parentElement?.tagName) ? NodeFilter.FILTER_REJECT
        : (re.lastIndex = 0, re.test(n.nodeValue)) ? NodeFilter.FILTER_ACCEPT
        : NodeFilter.FILTER_REJECT,
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    for (const node of nodes) {
      const text = node.nodeValue;
      const frag = document.createDocumentFragment();
      let last = 0;
      re.lastIndex = 0;
      for (let m; (m = re.exec(text)); ) {
        frag.append(text.slice(last, m.index));
        const mark = document.createElement('mark');
        mark.textContent = m[0];
        mark.style.cssText = 'background:#ffd54a;color:#000;border-radius:2px;padding:0 1px';
        frag.append(mark);
        last = m.index + m[0].length;
      }
      frag.append(text.slice(last));
      node.replaceWith(frag);
    }

    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) highlight(el.shadowRoot);
    }
  }

  let runs = 0;
  const timer = setInterval(() => {
    highlight(document.body);
    if (++runs > 15) clearInterval(timer);
  }, 2000);
})();