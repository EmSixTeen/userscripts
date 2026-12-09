// ==UserScript==
// @name         BBC Sport: Local time and countdown for fixtures
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      3.0.1
// @description  Converts UK kick-off times to local time, shows a country indicator (e.g. Norwegian time) and adds a live countdown.
// @author       EmSixTeen
// @license      MIT
// @match        https://www.bbc.com/sport/football/scores-fixtures*
// @match        https://www.bbc.co.uk/sport/football/scores-fixtures*
// @grant        GM_addStyle
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/bbc/bbc-fixtures.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/bbc/bbc-fixtures.user.js
// ==/UserScript==

(function () {
    'use strict';

    // ==========================================
    // 1. CONSTANTS & CONFIGURATION
    // ==========================================

    // How long to wait after a DOM mutation before processing (debounce)
    const DEBOUNCE_MS = 150;

    // How long to wait for geolocation before giving up
    const GEO_TIMEOUT_MS = 5000;

    // Country code → demonym adjective (e.g. "NO" → "Norwegian")
    const DEMONYMS = {
        "AF": "Afghan", "AL": "Albanian", "DZ": "Algerian", "AD": "Andorran", "AO": "Angolan",
        "AG": "Antiguan", "AR": "Argentine", "AM": "Armenian", "AU": "Australian", "AT": "Austrian",
        "AZ": "Azerbaijani", "BS": "Bahamian", "BH": "Bahraini", "BD": "Bangladeshi", "BB": "Barbadian",
        "BY": "Belarusian", "BE": "Belgian", "BZ": "Belizean", "BJ": "Beninese", "BT": "Bhutanese",
        "BO": "Bolivian", "BA": "Bosnian", "BW": "Botswanan", "BR": "Brazilian", "BN": "Bruneian",
        "BG": "Bulgarian", "BF": "Burkinabé", "BI": "Burundian", "CV": "Cabo Verdean", "KH": "Cambodian",
        "CM": "Cameroonian", "CA": "Canadian", "CF": "Central African", "TD": "Chadian", "CL": "Chilean",
        "CN": "Chinese", "CO": "Colombian", "KM": "Comoran", "CG": "Congolese", "CD": "Congolese",
        "CR": "Costa Rican", "HR": "Croatian", "CU": "Cuban", "CY": "Cypriot", "CZ": "Czech",
        "DK": "Danish", "DJ": "Djiboutian", "DM": "Dominican", "DO": "Dominican", "EC": "Ecuadorian",
        "EG": "Egyptian", "SV": "Salvadoran", "GQ": "Equatorial Guinean", "ER": "Eritrean", "EE": "Estonian",
        "SZ": "Swazi", "ET": "Ethiopian", "FJ": "Fijian", "FI": "Finnish", "FR": "French",
        "GA": "Gabonese", "GM": "Gambian", "GE": "Georgian", "DE": "German", "GH": "Ghanaian",
        "GR": "Greek", "GD": "Grenadian", "GT": "Guatemalan", "GN": "Guinean", "GW": "Bissau-Guinean",
        "GY": "Guyanese", "HT": "Haitian", "HN": "Honduran", "HU": "Hungarian", "IS": "Icelandic",
        "IN": "Indian", "ID": "Indonesian", "IR": "Iranian", "IQ": "Iraqi", "IE": "Irish",
        "IL": "Israeli", "IT": "Italian", "JM": "Jamaican", "JP": "Japanese", "JO": "Jordanian",
        "KZ": "Kazakh", "KE": "Kenyan", "KI": "I-Kiribati", "KP": "North Korean", "KR": "South Korean",
        "KW": "Kuwaiti", "KG": "Kyrgyz", "LA": "Lao", "LV": "Latvian", "LB": "Lebanese",
        "LS": "Basotho", "LR": "Liberian", "LY": "Libyan", "LI": "Liechtenstein", "LT": "Lithuanian",
        "LU": "Luxembourgish", "MG": "Malagasy", "MW": "Malawian", "MY": "Malaysian", "MV": "Maldivian",
        "ML": "Malian", "MT": "Maltese", "MH": "Marshallese", "MR": "Mauritanian", "MU": "Mauritian",
        "MX": "Mexican", "FM": "Micronesian", "MD": "Moldovan", "MC": "Monégasque", "MN": "Mongolian",
        "ME": "Montenegrin", "MA": "Moroccan", "MZ": "Mozambican", "MM": "Burmese", "NA": "Namibian",
        "NR": "Nauruan", "NP": "Nepali", "NL": "Dutch", "NZ": "New Zealand", "NI": "Nicaraguan",
        "NE": "Nigerien", "NG": "Nigerian", "MK": "Macedonian", "NO": "Norwegian", "OM": "Omani",
        "PK": "Pakistani", "PW": "Palauan", "PA": "Panamanian", "PG": "Papua New Guinean", "PY": "Paraguayan",
        "PE": "Peruvian", "PH": "Filipino", "PL": "Polish", "PT": "Portuguese", "QA": "Qatari",
        "RO": "Romanian", "RU": "Russian", "RW": "Rwandan", "KN": "Kittitian", "LC": "Saint Lucian",
        "VC": "Vincentian", "WS": "Samoan", "SM": "Sammarinese", "ST": "São Toméan", "SA": "Saudi",
        "SN": "Senegalese", "RS": "Serbian", "SC": "Seychellois", "SL": "Sierra Leonean", "SG": "Singaporean",
        "SK": "Slovak", "SI": "Slovenian", "SB": "Solomon Island", "SO": "Somali", "ZA": "South African",
        "SS": "South Sudanese", "ES": "Spanish", "LK": "Sri Lankan", "SD": "Sudanese", "SR": "Surinamese",
        "SE": "Swedish", "CH": "Swiss", "SY": "Syrian", "TW": "Taiwanese", "TJ": "Tajik",
        "TZ": "Tanzanian", "TH": "Thai", "TL": "Timorese", "TG": "Togolese", "TO": "Tongan",
        "TT": "Trinidadian", "TN": "Tunisian", "TR": "Turkish", "TM": "Turkmen", "TV": "Tuvaluan",
        "UG": "Ugandan", "UA": "Ukrainian", "AE": "Emirati", "GB": "British", "US": "American",
        "UY": "Uruguayan", "UZ": "Uzbek", "VU": "Ni-Vanuatu", "VA": "Vatican", "VE": "Venezuelan",
        "VN": "Vietnamese", "YE": "Yemeni", "ZM": "Zambian", "ZW": "Zimbabwean"
    };

    // ==========================================
    // 2. STATE
    // ==========================================

    // Set once when geolocation resolves; read by processTimes() and updateCountdowns()
    let localTimeIndicator = "";

    // Cached from the URL; only changes on navigation (BBC SPA), so re-read in processTimes()
    let cachedMatchDate = null;

    // ==========================================
    // 3. STYLES
    // ==========================================

    GM_addStyle(`
        .ssrcss-1xvly21-Wrap > div > :not(:first-child) .ssrcss-m22vfq-GroupHeader.ejnn8gi5 {
            padding-block-start: 2.5em;
            margin-block-start: 2em;
            border-block-start: 2px solid #dadada;
            width: 100%;
            display: block;
        }

        .ssrcss-1cr8hr-Stack.e1y4nx260 {
            width: 100%;
        }

        time[data-local-time]::after {
            content: ' ' attr(data-indicator);
            font-size: 0.5em;
            font-weight: 400;
            opacity: 0.5;
            margin-left: 6px;
            color: #555;
        }

        time[data-local-time] {
            cursor: help;
            display: flex;
            flex-direction: column-reverse;
        }

        .kickoff-countdown {
            display: block;
            font-size: 0.75rem;
            text-align: center;
            opacity: 0.75;
        }
    `);

    // ==========================================
    // 4. GEOLOCATION
    // ==========================================

    async function fetchCountryIndicator() {
        const timeout = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Geo timeout')), GEO_TIMEOUT_MS)
        );

        try {
            const res = await Promise.race([
                fetch('https://get.geojs.io/v1/ip/country.json'),
                timeout,
            ]);
            const data = await res.json();

            if (data?.country) {
                const adjective = DEMONYMS[data.country] ?? data.name;
                localTimeIndicator = `${adjective} time`;

                // Backfill indicator onto any times already rendered
                document.querySelectorAll('time[data-local-time]').forEach(el => {
                    el.setAttribute('data-indicator', localTimeIndicator);
                });
            }
        } catch {
            // Geo failed or timed out — silently degrade, times still convert correctly
        }
    }

    // ==========================================
    // 5. TIME UTILITIES
    // ==========================================

    /**
     * Returns the date string from the URL, e.g. "2025-08-14".
     * Falls back to today's date when viewing /scores-fixtures without a suffix
     * (the BBC's default "today" view).
     */
    function getMatchDateFromURL() {
        const match = window.location.pathname.match(/\/scores-fixtures\/(\d{4}-\d{2}-\d{2})/);
        return match ? match[1] : new Date().toISOString().split('T')[0];
    }

    /**
     * Returns the UTC offset in hours for the Europe/London timezone on a given date,
     * correctly handling the BST/GMT switch (+1 in summer, 0 in winter).
     */
    function getUKUTCOffset(dateStr) {
        const d = new Date(`${dateStr}T12:00:00Z`);
        const londonHour = parseInt(
            new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Europe/London',
                hour: 'numeric',
                hourCycle: 'h23',
            }).format(d),
            10
        );
        return londonHour - 12; // 0 (GMT) or 1 (BST)
    }

    /**
     * Converts a BBC UK kickoff time string ("HH:MM") and match date ("YYYY-MM-DD")
     * into a UTC Date object.
     */
    function kickoffToUTC(ukTimeStr, dateStr) {
        const [hours, minutes] = ukTimeStr.split(':').map(Number);
        const ukOffset = getUKUTCOffset(dateStr);
        const utc = new Date(`${dateStr}T00:00:00Z`);
        utc.setUTCHours(hours - ukOffset, minutes, 0, 0);
        return utc;
    }

    /**
     * Returns a short human-readable countdown string, or "" when the match
     * is well past its start time (probably finished).
     */
    function formatCountdown(kickoffDate) {
        const diffMins = Math.floor((kickoffDate - Date.now()) / 60_000);

        if (diffMins < -120) return "";
        if (diffMins <= 0)   return diffMins === 0 ? "Starting now" : "Started";
        if (diffMins < 60)   return `${diffMins} min${diffMins !== 1 ? 's' : ''}`;

        const hrs  = Math.floor(diffMins / 60);
        const mins = diffMins % 60;

        if (hrs < 24) {
            return mins === 0
                ? `${hrs} hr${hrs !== 1 ? 's' : ''}`
                : `${hrs} hr ${mins} min`;
        }

        const days = Math.floor(hrs / 24);
        return `in ${days} day${days !== 1 ? 's' : ''}`;
    }

    // ==========================================
    // 6. DOM MANIPULATION
    // ==========================================

    function processTimes() {
        // Re-read the date on every pass so SPA navigation is handled correctly
        cachedMatchDate = getMatchDateFromURL();

        document.querySelectorAll('time[aria-hidden="true"]:not([data-local-time])').forEach(timeEl => {
            const ukTimeStr = timeEl.textContent.trim();
            if (!/^\d{2}:\d{2}$/.test(ukTimeStr)) return;

            const kickoffDate = kickoffToUTC(ukTimeStr, cachedMatchDate);

            const localTime = new Intl.DateTimeFormat(navigator.language, {
                hour: '2-digit',
                minute: '2-digit',
                hourCycle: 'h23',
            }).format(kickoffDate);

            // Stamp the element so we can update countdowns later and skip re-processing
            timeEl.setAttribute('data-local-time', 'true');
            timeEl.setAttribute('data-uk-time', ukTimeStr);
            timeEl.setAttribute('data-match-date', cachedMatchDate);
            if (localTimeIndicator) timeEl.setAttribute('data-indicator', localTimeIndicator);

            timeEl.textContent = localTime;
            timeEl.title = 'Converted from UK time to your local time';

            // Keep the visually-hidden sibling span in sync (screen readers)
            const sibling = timeEl.nextElementSibling;
            if (sibling?.textContent.trim() === ukTimeStr) {
                sibling.textContent = localTimeIndicator
                    ? `${localTime} ${localTimeIndicator}`
                    : localTime;
            }

            // Attach a dedicated countdown element to this specific time element,
            // not to its parent, so multiple kick-offs with a shared parent stay isolated
            let countdown = timeEl._countdownEl;
            if (!countdown) {
                countdown = document.createElement('span');
                countdown.className = 'kickoff-countdown';
                timeEl.insertAdjacentElement('afterend', countdown);
                timeEl._countdownEl = countdown;
            }
            countdown.textContent = formatCountdown(kickoffDate);
        });
    }

    function updateCountdowns() {
        document.querySelectorAll('time[data-local-time]').forEach(timeEl => {
            const ukTime  = timeEl.getAttribute('data-uk-time');
            const dateStr = timeEl.getAttribute('data-match-date');
            const countdown = timeEl._countdownEl;
            if (ukTime && dateStr && countdown) {
                countdown.textContent = formatCountdown(kickoffToUTC(ukTime, dateStr));
            }
        });
    }

    // ==========================================
    // 7. INITIALISATION
    // ==========================================

    fetchCountryIndicator();

    // Debounce the observer so bursts of DOM mutations (BBC's React renders)
    // only trigger a single processTimes() call
    let debounceTimer = null;
    const observer = new MutationObserver(() => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(processTimes, DEBOUNCE_MS);
    });

    observer.observe(document.body, { childList: true, subtree: true });

    processTimes();
    setInterval(updateCountdowns, 60_000);

})();