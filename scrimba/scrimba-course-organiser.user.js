// ==UserScript==
// @name         Scrimba: Course organizer
// @namespace    Violentmonkey Scripts
// @version      1.3.1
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

        #enrolled-sort-btn {
            margin-left: 10px;
            padding: 0 15px;
            background: #2b2a33;
            color: white;
            border: 1px solid #4a4a4a;
            border-radius: 4px;
            cursor: pointer;
            font-size: 12px;
            height: 32px;
            transition: all 0.2s;
            display: inline-flex;
            align-items: center;
        }
        #enrolled-sort-btn:hover { background: #3d3d4d; }
        #enrolled-sort-btn.active { border-color: lime; color: lime; }
    `);

    let sortMode = 'none';
    let sortTimer = null;

    // Helper functions to identify course status
    const checkStatus = (tile) => {
        const enrolled = tile.querySelector('.lm-cc') !== null;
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

    function performSort() {
        const container = document.querySelector('.obody.nx_ag');
        if (!container || sortMode === 'none') return;

        const tiles = Array.from(container.querySelectorAll('app-tile'));
        if (tiles.length === 0) return;

        tiles.sort((a, b) => {
            const aStat = checkStatus(a).enrolled;
            const bStat = checkStatus(b).enrolled;
            return sortMode === 'enrolled' ? (bStat - aStat) : (aStat - bStat);
        });

        const fragment = document.createDocumentFragment();
        tiles.forEach(tile => fragment.appendChild(tile));
        container.appendChild(fragment);
    }

    function triggerUpdate() {
        applyOutlines();
        if (sortMode !== 'none') {
            clearTimeout(sortTimer);
            sortTimer = setTimeout(performSort, 300);
        }
    }

    function injectButton() {
        if (document.getElementById('enrolled-sort-btn')) return;
        const filterBar = document.querySelector('.lh-ao.filters');
        if (!filterBar) return;

        const btn = document.createElement('button');
        btn.id = 'enrolled-sort-btn';
        btn.innerText = 'Sort: Default';
        btn.onclick = (e) => {
            e.preventDefault();
            if (sortMode === 'none') {
                sortMode = 'enrolled';
                btn.innerText = 'Sort: Enrolled First';
                btn.classList.add('active');
            } else if (sortMode === 'enrolled') {
                sortMode = 'unenrolled';
                btn.innerText = 'Sort: Unenrolled First';
            } else {
                sortMode = 'none';
                btn.innerText = 'Sort: Default';
                btn.classList.remove('active');
                location.reload();
            }
            triggerUpdate();
        };
        filterBar.appendChild(btn);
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
})();