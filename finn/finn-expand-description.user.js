// ==UserScript==
// @name         Finn.no: expand description
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      1.0.0
// @description  Automatically expands the collapsed ad description on Finn.no.
// @author       EmSixTeen
// @match        https://www.finn.no/*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/finn/finn-expand-description.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/finn/finn-expand-description.user.js
// ==/UserScript==

(() => {
  const SELECTOR = 'w-button[data-testid="toggle-description"]';

  // Search document and all open shadow roots
  function deepQuery(selector, root = document) {
    const hit = root.querySelector(selector);
    if (hit) return hit;
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) {
        const nested = deepQuery(selector, el.shadowRoot);
        if (nested) return nested;
      }
    }
    return null;
  }

  // Page renders late, so retry for 15 s
  let tries = 0;
  const timer = setInterval(() => {
    const btn = deepQuery(SELECTOR);
    if (btn) {
      clearInterval(timer);
      if (btn.getAttribute('aria-expanded') === 'false') btn.click();
    } else if (++tries > 60) {
      clearInterval(timer);
    }
  }, 250);
})();