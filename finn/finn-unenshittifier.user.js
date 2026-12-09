// ==UserScript==
// @name         Finn.no: Unenshittifier
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      1.1.1
// @description  Hides ads, business links and other clutter on Finn.no.
// @author       EmSixTeen
// @license      MIT
// @match        https://www.finn.no/*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/finn/finn-unenshittifier.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/finn/finn-unenshittifier.user.js
// ==/UserScript==

(() => {
  // Keep only these link types in the suggestions block
  const KEEP = /^https:\/\/www\.finn\.no\/(recommerce\/forsale\/item\/\d+|recommerce\/seller\/\d+|\d+)([/?#]|$)/;

  // host:        search only inside this element (light DOM + shadow root). Omit = whole page.
  // target:      CSS selector of matching elements
  // when:        optional extra test. Hide only if it returns true.
  // hideClosest: optional. Hide the nearest ancestor that matches this selector instead.
  const RULES = [
    // "For bedrifter" link in top bar
    { host: 'finn-topbar', target: 'a[data-automation-id="business-center-link"]' },

    // Advertising slot
    { target: 'div[slot="advertising"]' },

    // Suggestions: hide links that are not item/seller/short-ID links
    {
      host: 'recommerce-suggestions-podlet-isolated',
      target: 'a[href]',
      when: a => !KEEP.test(a.href),
    },

    // "Trygg handel med Fiks ferdig" box
    {
      target: 'h2',
      when: h => h.textContent.includes('Trygg handel med Fiks ferdig')
              && h.closest('section[aria-label="Kjøp varen"]'),
      hideClosest: 'div.flex',
    },

    // "Utforsk" (AI themes) block
    {
      target: 'h2',
      when: h => h.textContent.trim() === 'Utforsk',
      hideClosest: 'div.col-span-full:not(.flex)',
    },
  ];

  // All elements under root, including inside open shadow roots
  function* elements(root) {
    for (const el of root.querySelectorAll('*')) {
      yield el;
      if (el.shadowRoot) yield* elements(el.shadowRoot);
    }
  }

  const hide = el => {
    el.style.setProperty('display', 'none', 'important');
    el.dataset.tmHidden = '1';
  };

  function applyRules() {
    for (const rule of RULES) {
      const scopes = [];
      if (rule.host) {
        for (const h of elements(document)) {
          if (h.matches(rule.host)) scopes.push(h);
        }
      } else {
        scopes.push(document);
      }
      for (const scope of scopes) {
        const list = scope === document
          ? [...elements(document)]
          : [...elements(scope), ...(scope.shadowRoot ? elements(scope.shadowRoot) : [])];
        for (const el of list) {
          if (!el.matches(rule.target)) continue;
          if (rule.when && !rule.when(el)) continue;
          const node = rule.hideClosest ? el.closest(rule.hideClosest) : el;
          if (!node || node.dataset?.tmHidden) continue;
          hide(node);
        }
      }
    }
  }

  // Watch document and every shadow root for changes
  const observed = new WeakSet();
  let pending = false;

  function schedule() {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; run(); }, 100);
  }

  const observer = new MutationObserver(schedule);

  function observeAll() {
    const watch = root => {
      if (observed.has(root)) return;
      observed.add(root);
      observer.observe(root, { childList: true, subtree: true });
    };
    watch(document);
    for (const el of elements(document)) {
      if (el.shadowRoot) watch(el.shadowRoot);
    }
  }

  function run() {
    applyRules();
    observeAll();
  }

  run();
})();