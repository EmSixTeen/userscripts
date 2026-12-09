// ==UserScript==
// @name         GTAForums: Quick navigation sidebar
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      1.0.1
// @description  Adds a persistent sidebar map of forums and subforums.
// @author       EmSixTeen
// @license      MIT
// @match        https://gtaforums.com/*
// @run-at       document-end
// @grant        GM_setValue
// @grant        GM_getValue
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gtaforums/gtaforums-quick-nav-sidebar.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gtaforums/gtaforums-quick-nav-sidebar.user.js
// ==/UserScript==

(function() {
    'use strict';

    const ONE_DAY = 24 * 60 * 60 * 1000;

    function init() {
        // Use GM storage instead of localStorage to keep things isolated and clean
        let forumTree = GM_getValue('gtaf_sidebar_tree', null);
        let cacheTime = GM_getValue('gtaf_sidebar_time', 0);

        if (!forumTree || (Date.now() - cacheTime > ONE_DAY)) {
            fetchAndCache();
        } else {
            renderSidebar(JSON.parse(forumTree));
        }
    }

    function fetchAndCache() {
        fetch('https://gtaforums.com/')
            .then(response => response.text())
            .then(html => {
                const parser = new DOMParser();
                const doc = parser.parseFromString(html, 'text/html');
                const scrapedTree = [];
                const elements = doc.querySelectorAll('[data-categoryid], [data-forumid]');

                elements.forEach(el => {
                    const titleEl = el.querySelector('.ipsType_sectionTitle, .ipsDataItem_title a');
                    if (titleEl) {
                        scrapedTree.push({
                            id: el.dataset.categoryid || el.dataset.forumid,
                            name: titleEl.textContent.trim(),
                            url: titleEl.href || null,
                            type: el.hasAttribute('data-categoryid') ? 'category' : 'forum'
                        });
                    }
                });

                GM_setValue('gtaf_sidebar_tree', JSON.stringify(scrapedTree));
                GM_setValue('gtaf_sidebar_time', Date.now());

                renderSidebar(scrapedTree);
            })
            .catch(err => console.error("Error fetching GTAForums layout index:", err));
    }

    function renderSidebar(tree) {
        document.getElementById('gtaf-custom-sidebar')?.remove();

        const sidebar = document.createElement('div');
        sidebar.id = 'gtaf-custom-sidebar';
        sidebar.style = `
            position: fixed; top: 120px; left: 15px; width: 240px; height: 70vh;
            background: #1c1c1c; color: #eee; z-index: 99999; padding: 15px;
            overflow-y: auto; border: 1px solid #333; font-family: sans-serif;
            font-size: 13px; box-shadow: 0 4px 15px rgba(0,0,0,0.6); border-radius: 4px;
        `;

        let html = '<h3 style="margin-top:0; border-bottom:1px solid #444; padding-bottom:8px; color:#fff; font-size:14px;">Navigation</h3><ul style="list-style:none; padding:0; margin:0;">';

        tree.forEach(node => {
            const indent = node.type === 'category' ? '0px' : '12px';
            const weight = node.type === 'category' ? 'bold' : 'normal';
            const color = node.type === 'category' ? '#ff9f43' : '#b3b3b3';
            const marginTop = node.type === 'category' ? '12px' : '4px';

            html += `
                <li style="margin-top: ${marginTop}; margin-bottom: 4px; padding-left: ${indent}; font-weight: ${weight};">
                    <a href="${node.url || '#'}" style="color: ${color}; text-decoration: none;">${node.name}</a>
                </li>`;
        });

        html += '</ul>';
        sidebar.innerHTML = html;
        document.body.appendChild(sidebar);
    }

    // Run the initialization
    init();
})();