// ==UserScript==
// @name         Scrimba: Course organizer
// @namespace    Violentmonkey Scripts
// @version      1.4.0
// @description  Color-codes courses: lime for enrolled, red for unenrolled Pro, blue for unenrolled free.
// @author       EmSixTeen
// @license      MIT
// @match        https://scrimba.com/*
// @grant        GM_addStyle
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/scrimba/scrimba-course-organiser.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/scrimba/scrimba-course-organiser.user.js
// ==/UserScript==

(function() {
    'use strict';

    GM_addStyle(`
        /* Enrolled */
        .is-enrolled {
            outline: 5px solid lime !important;
            outline-offset: -2.5px !important;
        }
        /* Unenrolled Pro */
        .is-pro-unrolled {
            outline: 5px solid #ff4444 !important;
            outline-offset: -2.5px !important;
        }
        /* Unenrolled Free */
        .is-free-unrolled {
            outline: 5px solid #4444ff !important;
            outline-offset: -2.5px !important;
        }

        #scrimba-tools {
            margin-left: 10px;
            display: inline-flex;
            gap: 10px;
            align-items: center;
        }
        #scrimba-tools button {
            height: 32px;
            padding: 0 14px;
            background: #2b2a33;
            color: #b5b5c0;
            border: 0;
            cursor: pointer;
            font: inherit;
            font-size: 12px;
            white-space: nowrap;
            transition: background 0.2s, color 0.2s;
        }
        #scrimba-tools button:hover { background: #3d3d4d; color: white; }
        #scrimba-tools button:disabled { cursor: default; opacity: 0.6; }
        /* Segmented sort control */
        #scrimba-sort {
            display: inline-flex;
            border: 1px solid #4a4a4a;
            border-radius: 4px;
            overflow: hidden;
        }
        #scrimba-sort button + button { border-left: 1px solid #4a4a4a; }
        #scrimba-sort button[aria-pressed="true"] { background: #4a4a5c; color: white; }
        /* Load all */
        #scrimba-load { border: 1px solid #4a4a4a !important; border-radius: 4px; }
    `);

    let sortMode = 'none';
    let sortTimer = null;

    // Helper functions to identify course status
    const checkStatus = (tile) => {
        // Enrolled tiles show a progress line ("28% completed"); others do not.
        const enrolled = tile.querySelector('.tile-progress') !== null;
        const isPro = tile.querySelector('op-tag[data-id="c/tier/paid"]') !== null;
        return { enrolled, isPro };
    };

    function applyOutlines() {
        const tiles = document.querySelectorAll('app-tile');
        tiles.forEach(tile => {
            const { enrolled, isPro } = checkStatus(tile);

            // Remove all custom classes first
            tile.classList.remove('is-enrolled', 'is-pro-unrolled', 'is-free-unrolled');

            if (enrolled) {
                tile.classList.add('is-enrolled');
            } else if (isPro) {
                tile.classList.add('is-pro-unrolled');
            } else {
                tile.classList.add('is-free-unrolled');
            }
        });
    }

    // Remember each tile's natural position so Default can restore it without a reload.
    // While not sorting, positions follow the page (including Scrimba's own sort menu).
    function stampOrder() {
        const tiles = document.querySelectorAll('app-tile');
        if (sortMode === 'none') {
            tiles.forEach((t, i) => { t.dataset.origIdx = String(i); });
            return;
        }
        let max = -1;
        tiles.forEach(t => { if (t.dataset.origIdx !== undefined) max = Math.max(max, Number(t.dataset.origIdx)); });
        tiles.forEach(t => { if (t.dataset.origIdx === undefined) t.dataset.origIdx = String(++max); });
    }

    function reorder(compare) {
        // Tiles are siblings: use their parent instead of a (hashed) class name.
        const first = document.querySelector('app-tile');
        const container = first && first.parentElement;
        if (!container) return;

        const tiles = Array.from(container.children).filter(el => el.tagName === 'APP-TILE');
        if (tiles.length === 0) return;

        const before = tiles.slice();
        tiles.sort(compare);
        // Already in order: do nothing (moving nodes would retrigger the observer).
        if (tiles.every((t, i) => t === before[i])) return;
        const fragment = document.createDocumentFragment();
        tiles.forEach(tile => fragment.appendChild(tile));
        container.appendChild(fragment);
    }

    const origIdx = (t) => Number(t.dataset.origIdx ?? Infinity);

    function performSort() {
        if (sortMode === 'none') return;
        reorder((a, b) => {
            const aStat = checkStatus(a).enrolled;
            const bStat = checkStatus(b).enrolled;
            const diff = sortMode === 'enrolled' ? (bStat - aStat) : (aStat - bStat);
            return diff || origIdx(a) - origIdx(b);
        });
    }

    function restoreOrder() {
        reorder((a, b) => origIdx(a) - origIdx(b));
    }

    function triggerUpdate() {
        stampOrder();
        applyOutlines();
        if (sortMode !== 'none') {
            clearTimeout(sortTimer);
            sortTimer = setTimeout(performSort, 300);
        }
    }

    const MODES = [
        ['none', 'Default'],
        ['enrolled', 'Enrolled first'],
        ['unenrolled', 'Unenrolled first'],
    ];

    function setMode(mode, group) {
        if (mode === sortMode) return;
        stampOrder(); // capture the current natural order before changing mode
        sortMode = mode;
        group.querySelectorAll('button').forEach(b =>
            b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
        if (mode === 'none') restoreOrder();
        triggerUpdate();
    }

    // Tiles load as you scroll. Scroll to the end until the count stops growing.
    let loading = false;
    async function loadAll(btn) {
        if (loading) return;
        loading = true;
        btn.disabled = true;
        const sleep = (ms) => new Promise(r => setTimeout(r, ms));
        let last = -1, same = 0;
        for (let i = 0; i < 40 && same < 3; i++) {
            const tiles = document.querySelectorAll('app-tile');
            btn.textContent = `Loading… ${tiles.length}`;
            if (tiles.length) tiles[tiles.length - 1].scrollIntoView({ block: 'end' });
            await sleep(400);
            const n = document.querySelectorAll('app-tile').length;
            same = n === last ? same + 1 : 0;
            last = n;
        }
        btn.scrollIntoView({ block: 'center' });
        btn.textContent = `Loaded ${last}`;
        btn.disabled = false;
        loading = false;
        triggerUpdate();
    }

    function injectButton() {
        if (document.getElementById('scrimba-tools')) return;
        // Hashed class prefixes change; the plain "filters" class has stayed.
        const filterBar = document.querySelector('.filters');
        if (!filterBar) return;

        const tools = document.createElement('div');
        tools.id = 'scrimba-tools';

        const group = document.createElement('div');
        group.id = 'scrimba-sort';
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', 'Sort courses');
        for (const [mode, label] of MODES) {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.mode = mode;
            b.textContent = label;
            b.setAttribute('aria-pressed', String(mode === sortMode));
            b.onclick = (e) => { e.preventDefault(); setMode(mode, group); };
            group.appendChild(b);
        }

        const load = document.createElement('button');
        load.id = 'scrimba-load';
        load.type = 'button';
        load.textContent = 'Load all';
        load.title = 'Scroll to the end so every course is loaded before sorting';
        load.onclick = (e) => { e.preventDefault(); loadAll(load); };

        tools.append(group, load);
        filterBar.appendChild(tools);
    }

    const observer = new MutationObserver((mutations) => {
        let shouldUpdate = false;
        for (const m of mutations) {
            if (m.addedNodes.length > 0) {
                shouldUpdate = true;
                break;
            }
        }
        if (shouldUpdate) triggerUpdate();
        injectButton();
    });

    observer.observe(document.body, { childList: true, subtree: true });

    // Initial run
    setTimeout(triggerUpdate, 1500);

    // Do not fail silently: warn if the page has course tiles but no filter bar.
    setTimeout(() => {
        if (document.querySelector('app-tile') && !document.getElementById('scrimba-tools')) {
            console.warn('[Scrimba course organizer] Could not add the sort button: filter bar not found. The page layout may have changed.');
        }
    }, 10000);
})();