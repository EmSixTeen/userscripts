// ==UserScript==
// @name         Helsenorge: Bulk download documents
// @namespace    https://github.com/EmSixTeen/userscripts
// @version      1.7.1
// @description  Opens each document panel, grabs the download link and saves the file, one after another.
// @author       EmSixTeen
// @license      MIT
// @match        https://tjenester.helsenorge.no/dokumenter*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @updateURL    https://raw.githubusercontent.com/EmSixTeen/userscripts/main/helsenorge/helsenorge-bulk-download-documents.user.js
// @downloadURL  https://raw.githubusercontent.com/EmSixTeen/userscripts/main/helsenorge/helsenorge-bulk-download-documents.user.js
// ==/UserScript==

(function () {
  'use strict';

  /* ---------- Make closed shadow roots readable ----------
     <hn-webcomp-dokumentliste> is a web component. If it uses a *closed* shadow root, scripts can't see
     inside it. This runs at document-start (before the component attaches its root) and forces
     such roots to be open. If it fails, the script still works for components that are already open. */
  try {
    const proto = unsafeWindow.Element.prototype;
    const origAttachShadow = proto.attachShadow;
    proto.attachShadow = function (init) {
      if (init && init.mode === 'closed') init = Object.assign({}, init, { mode: 'open' });
      return origAttachShadow.call(this, init);
    };
  } catch (e) {
    console.warn('[HN] Could not patch attachShadow:', e);
  }

  function main() {

    /* ---------- Settings ---------- */
    const STEP_DELAY_MS = 600;        // small pause between UI actions
    const BETWEEN_DOCS_MS = 1000;     // pause between documents
    const WAIT_TIMEOUT_MS = 15000;    // max wait for a modal/link to appear
    const STORE_KEY = 'hn_downloaded_guids';   // legacy (GUID list)
    const HISTORY_KEY = 'hn_history';
    const MAX_STEM_LENGTH = 150;      // keeps full paths well inside Windows limits

    /* ---------- Translations (follow <html lang="…">) ---------- */
    const STRINGS = {
      en: {
        title: 'Bulk download',
        ready: 'Ready.',
        start: 'Start',
        retry: 'Retry failed',
        stop: 'Stop',
        reset: 'Reset history',
        resetTip: 'Forget which documents were already downloaded',
        helpTip: 'Show / hide help',
        help: {
          copy: 'Copy',
          copied: 'Copied!',
          howTitle: 'Basic use',
          howSteps: [
            'Wait until the document list has fully loaded.',
            'Press Start. Each document is opened, downloaded and closed in turn.',
            'Watch the badge on each document: ✓ downloaded, ⏭ already downloaded, ✗ failed.',
            'Use Stop to pause after the current document, and Retry failed to run the failed ones again.',
          ],
          skipTitle: 'Skip files you already have',
          skipSteps: [
            'Open a terminal in the folder that holds your existing downloads and run the command for your system:',
            'Click Import … and choose the hashes.txt file it created.',
            'Press Start. Files identical to one you already have are not saved again.',
          ],
          cmdMac: 'macOS / Linux (Terminal)',
          cmdWin: 'Windows (PowerShell)',
          historyTitle: 'Backup and moving',
          historyText: 'Export history saves a JSON file with everything the script knows about. Import … accepts that file again (or a list of hashes) and merges it with what is already stored. Reset history clears everything.',
          notesTitle: 'Good to know',
          notes: [
            'Files are named YYYY-MM-DD HHMM - Content type - Title.ext (no time if the document has none).',
            'Matching is by file content, so renamed copies are recognised, but edited or converted files are not.',
            'If something fails, open the browser console (F12) and look for lines starting with [HN].',
          ],
        },
        exportBtn: 'Export history',
        exportTip: 'Save the download history (and file hashes) as a JSON file',
        importBtn: 'Import …',
        importTip: 'Import a history file (.json) or a text file with SHA-256 hashes of files you already have',
        exported: 'History exported.',
        importDone: (entries, hashes) => `Imported ${entries} history entries and ${hashes} file hashes.`,
        importFailed: 'Could not read that file.',
        note_matched: 'identical to a file you already have',
        counters: (ok, skipped, failed, total) => `✓ ${ok}   ⏭ ${skipped}   ✗ ${failed}   (of ${total})`,
        badge_working: '⏳ Working …',
        badge_ok: '✓ Downloaded',
        badge_skipped: '⏭ Already downloaded',
        badge_failed: '✗ Failed',
        lookingPanels: 'Looking for document panels …',
        processing: (k, n, i) => `Processing ${k} / ${n} (document #${i}) …`,
        stopping: 'Stopping after current document …',
        stopped: 'Stopped.',
        finished: 'Finished.',
        historyCleared: 'Download history cleared.',
        noPanels: (iframes, shadow) =>
          `No document panels found. (iframes on page: ${iframes}, shadow roots: ${shadow}). ` +
          'If the list is visible, it may live inside an iframe – see the console.',
        err_panelNotFound: 'panel not found',
        err_noExpander: 'no expand button',
        err_noOpenButton: 'no open-document button',
        err_noLink: (ft) => `no download link (${ft})`,
        err_http: (code) => `HTTP ${code}`,
      },
      nb: {
        title: 'Massenedlasting',
        ready: 'Klar.',
        start: 'Start',
        retry: 'Prøv feilede på nytt',
        stop: 'Stopp',
        reset: 'Nullstill historikk',
        resetTip: 'Glem hvilke dokumenter som allerede er lastet ned',
        helpTip: 'Vis / skjul hjelp',
        help: {
          copy: 'Kopier',
          copied: 'Kopiert!',
          howTitle: 'Grunnleggende bruk',
          howSteps: [
            'Vent til dokumentlisten er helt ferdig lastet.',
            'Trykk Start. Hvert dokument åpnes, lastes ned og lukkes etter tur.',
            'Følg med på merket på hvert dokument: ✓ lastet ned, ⏭ allerede lastet ned, ✗ feilet.',
            'Bruk Stopp for å pause etter det gjeldende dokumentet, og Prøv feilede på nytt for å kjøre de feilede om igjen.',
          ],
          skipTitle: 'Hopp over filer du allerede har',
          skipSteps: [
            'Åpne et terminalvindu i mappen med de eksisterende nedlastingene dine og kjør kommandoen for systemet ditt:',
            'Klikk Importer … og velg filen hashes.txt som ble opprettet.',
            'Trykk Start. Filer som er identiske med en du allerede har, lagres ikke på nytt.',
          ],
          cmdMac: 'macOS / Linux (Terminal)',
          cmdWin: 'Windows (PowerShell)',
          historyTitle: 'Sikkerhetskopi og flytting',
          historyText: 'Eksporter historikk lagrer en JSON-fil med alt skriptet vet om. Importer … tar imot den filen igjen (eller en liste med sjekksummer) og slår den sammen med det som allerede er lagret. Nullstill historikk sletter alt.',
          notesTitle: 'Greit å vite',
          notes: [
            'Filene får navnet ÅÅÅÅ-MM-DD TTMM - Innholdstype - Tittel.ext (uten klokkeslett hvis dokumentet ikke har noe).',
            'Sammenligningen skjer på filinnhold, så omdøpte kopier gjenkjennes, men redigerte eller konverterte filer gjør det ikke.',
            'Hvis noe feiler, åpne nettleserkonsollen (F12) og se etter linjer som starter med [HN].',
          ],
        },
        exportBtn: 'Eksporter historikk',
        exportTip: 'Lagre nedlastingshistorikken (og filsjekksummer) som JSON-fil',
        importBtn: 'Importer …',
        importTip: 'Importer en historikkfil (.json) eller en tekstfil med SHA-256-sjekksummer for filer du allerede har',
        exported: 'Historikken er eksportert.',
        importDone: (entries, hashes) => `Importerte ${entries} historikkoppføringer og ${hashes} filsjekksummer.`,
        importFailed: 'Kunne ikke lese den filen.',
        note_matched: 'identisk med en fil du allerede har',
        counters: (ok, skipped, failed, total) => `✓ ${ok}   ⏭ ${skipped}   ✗ ${failed}   (av ${total})`,
        badge_working: '⏳ Jobber …',
        badge_ok: '✓ Lastet ned',
        badge_skipped: '⏭ Allerede lastet ned',
        badge_failed: '✗ Feilet',
        lookingPanels: 'Leter etter dokumentpaneler …',
        processing: (k, n, i) => `Behandler ${k} / ${n} (dokument nr. ${i}) …`,
        stopping: 'Stopper etter dette dokumentet …',
        stopped: 'Stoppet.',
        finished: 'Ferdig.',
        historyCleared: 'Nedlastingshistorikken er slettet.',
        noPanels: (iframes, shadow) =>
          `Fant ingen dokumentpaneler. (iframes på siden: ${iframes}, shadow roots: ${shadow}). ` +
          'Hvis listen er synlig, kan den ligge i en iframe – se konsollen.',
        err_panelNotFound: 'fant ikke panelet',
        err_noExpander: 'ingen utvid-knapp',
        err_noOpenButton: 'ingen åpne-dokument-knapp',
        err_noLink: (ft) => `ingen nedlastingslenke (${ft})`,
        err_http: (code) => `HTTP ${code}`,
      },
      nn: {
        title: 'Massenedlasting',
        ready: 'Klar.',
        start: 'Start',
        retry: 'Prøv feila på nytt',
        stop: 'Stopp',
        reset: 'Nullstill historikk',
        resetTip: 'Gløym kva dokument som alt er lasta ned',
        helpTip: 'Vis / skjul hjelp',
        help: {
          copy: 'Kopier',
          copied: 'Kopiert!',
          howTitle: 'Grunnleggjande bruk',
          howSteps: [
            'Vent til dokumentlista er heilt ferdig lasta.',
            'Trykk Start. Kvart dokument blir opna, lasta ned og lukka etter tur.',
            'Følg med på merket på kvart dokument: ✓ lasta ned, ⏭ alt lasta ned, ✗ feila.',
            'Bruk Stopp for å pause etter det noverande dokumentet, og Prøv feila på nytt for å køyre dei feila om igjen.',
          ],
          skipTitle: 'Hopp over filer du alt har',
          skipSteps: [
            'Opne eit terminalvindauge i mappa med dei eksisterande nedlastingane dine og køyr kommandoen for systemet ditt:',
            'Klikk Importer … og vel fila hashes.txt som vart oppretta.',
            'Trykk Start. Filer som er identiske med ei du alt har, blir ikkje lagra på nytt.',
          ],
          cmdMac: 'macOS / Linux (Terminal)',
          cmdWin: 'Windows (PowerShell)',
          historyTitle: 'Tryggingskopi og flytting',
          historyText: 'Eksporter historikk lagrar ei JSON-fil med alt skriptet veit om. Importer … tek imot fila igjen (eller ei liste med sjekksummar) og slår henne saman med det som alt er lagra. Nullstill historikk slettar alt.',
          notesTitle: 'Greitt å vite',
          notes: [
            'Filene får namnet ÅÅÅÅ-MM-DD TTMM - Innhaldstype - Tittel.ext (utan klokkeslett viss dokumentet ikkje har noko).',
            'Samanlikninga skjer på filinnhald, så omdøypte kopiar blir kjende att, men redigerte eller konverterte filer blir det ikkje.',
            'Viss noko feilar, opne nettlesarkonsollen (F12) og sjå etter linjer som startar med [HN].',
          ],
        },
        exportBtn: 'Eksporter historikk',
        exportTip: 'Lagre nedlastingshistorikken (og filsjekksummar) som JSON-fil',
        importBtn: 'Importer …',
        importTip: 'Importer ei historikkfil (.json) eller ei tekstfil med SHA-256-sjekksummar for filer du alt har',
        exported: 'Historikken er eksportert.',
        importDone: (entries, hashes) => `Importerte ${entries} historikkoppføringar og ${hashes} filsjekksummar.`,
        importFailed: 'Kunne ikkje lese den fila.',
        note_matched: 'identisk med ei fil du alt har',
        counters: (ok, skipped, failed, total) => `✓ ${ok}   ⏭ ${skipped}   ✗ ${failed}   (av ${total})`,
        badge_working: '⏳ Jobbar …',
        badge_ok: '✓ Lasta ned',
        badge_skipped: '⏭ Alt lasta ned',
        badge_failed: '✗ Feila',
        lookingPanels: 'Leitar etter dokumentpanel …',
        processing: (k, n, i) => `Behandlar ${k} / ${n} (dokument nr. ${i}) …`,
        stopping: 'Stoppar etter dette dokumentet …',
        stopped: 'Stoppa.',
        finished: 'Ferdig.',
        historyCleared: 'Nedlastingshistorikken er sletta.',
        noPanels: (iframes, shadow) =>
          `Fann ingen dokumentpanel. (iframes på sida: ${iframes}, shadow roots: ${shadow}). ` +
          'Viss lista er synleg, kan ho liggje i ein iframe – sjå konsollen.',
        err_panelNotFound: 'fann ikkje panelet',
        err_noExpander: 'ingen utvid-knapp',
        err_noOpenButton: 'ingen opne-dokument-knapp',
        err_noLink: (ft) => `ingen nedlastingslenke (${ft})`,
        err_http: (code) => `HTTP ${code}`,
      },
    };

    function currentLang() {
      const l = (document.documentElement.lang || '').toLowerCase();
      if (l.startsWith('nn')) return 'nn';
      if (l.startsWith('nb') || l === 'no' || l.startsWith('no-')) return 'nb';
      return 'en';
    }

    function t(key, ...args) {
      const table = STRINGS[currentLang()] || STRINGS.en;
      const v = table[key] !== undefined ? table[key] : STRINGS.en[key];
      return typeof v === 'function' ? v(...args) : v;
    }

    // Translatable note (re-rendered when the language changes) vs. plain string (filenames, raw errors)
    const N = (k, ...a) => ({ k, a });
    const noteText = (n) => (n && typeof n === 'object' ? t(n.k, ...n.a) : (n || ''));

    /* ---------- Page labels (as shown by the site, per language) ---------- */
    // The site translates its own labels, so match known variants. If a label isn't recognised the script
    // prints the labels it did find to the console, so the pattern can be extended.
    const LABELS = {
      name: /^(dokumentnavn|dokumentnamn|document name|document title)$/i,
      type: /^(innholdstype|innhaldstype|content type)$/i,
      filetype: /^(filtype|file type)$/i,
    };
    const warnedLabels = new Set();

    /* ---------- Helpers ---------- */
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    async function waitFor(fn, timeout = WAIT_TIMEOUT_MS, interval = 150) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const v = fn();
        if (v) return v;
        await sleep(interval);
      }
      return null;
    }

    // querySelectorAll that also looks inside (open) shadow roots, in case the page uses web components
    function deepQueryAll(selector, root = document) {
      const out = [...root.querySelectorAll(selector)];
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) out.push(...deepQueryAll(selector, el.shadowRoot));
      }
      return out;
    }
    const deepQuery = (selector) => deepQueryAll(selector)[0] || null;

    const getPanels = () => deepQueryAll('.dokument-liste--panel');
    const expanderBtn = (panel) => panel.querySelector('[data-testid="panel"] > button[aria-expanded]');

    // The first action button ("Åpne dokumentet" in nb) – found by position, not by its translated text
    function openButton(panel) {
      return (
        panel.querySelector('.handlinger__wrapper button') ||
        [...panel.querySelectorAll('button')].find((b) => /åpne|opne|open/i.test(b.textContent))
      );
    }

    // Reads the value shown under a label such as "Dokumentnavn" (label matched via regex from LABELS)
    function getInfoValue(panel, labelRegex, fieldName) {
      const headings = [...panel.querySelectorAll('.info-item__tittel-wrapper h3')];
      const h3 = headings.find((h) => labelRegex.test(h.textContent.trim()));
      if (!h3) {
        if (!warnedLabels.has(fieldName)) {
          warnedLabels.add(fieldName);
          console.warn(`[HN] Could not find the "${fieldName}" label on a panel. Labels found:`,
            headings.map((h) => h.textContent.trim()), `(page language: ${currentLang()})`);
        }
        return null;
      }
      let el = h3.closest('.info-item__tittel-wrapper')?.nextElementSibling;
      while (el && !el.classList.contains('info-item__value')) {
        if (el.classList.contains('info-item__tittel-wrapper')) return null; // hit next label
        el = el.nextElementSibling;
      }
      return el ? el.textContent.trim() : null;
    }

    /* ---------- Filename handling (macOS + Windows safe) ---------- */
    const WIN_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

    // Cleans one piece of a filename (no length limit, no reserved-name check)
    function cleanPart(s) {
      return (s || '')
        .normalize('NFC')
        .replace(/[\u0000-\u001f\u007f]/g, '')                 // control chars
        .replace(/[\\/:*?"<>|]/g, '-')                          // illegal on Windows (and / : on macOS)
        .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, '')     // invisible direction/zero-width chars
        .replace(/\s+/g, ' ')
        .trim();
    }

    // Final pass over the complete name without extension
    function finalizeStem(s) {
      let out = s.slice(0, MAX_STEM_LENGTH).replace(/[. ]+$/g, '').replace(/^[. ]+/g, '');
      if (WIN_RESERVED.test(out)) out = '_' + out;
      return out || 'document';
    }

    // Handles both:
    //   "Endre time pasbestemt POL_b 08-09-2025 kl 0819" -> { date: "2025-09-08", time: "0819", title: "Endre time pasbestemt POL_b" }
    //   "Epikrise 04.04.2019"                            -> { date: "2019-04-04", time: null,   title: "Epikrise" }
    function parseDokumentnavn(raw) {
      if (!raw) return { date: null, time: null, title: '' };
      const re = /(?<!\d)(\d{2})[-.](\d{2})[-.](\d{4})(?!\d)(?:\s*(?:kl\.?|at)\s*(\d{2})[:.]?(\d{2}))?/gi;
      let m, last = null;
      while ((m = re.exec(raw)) !== null) {
        const day = +m[1], month = +m[2];
        if (day >= 1 && day <= 31 && month >= 1 && month <= 12) last = m; // use the last valid date in the string
      }
      if (!last) return { date: null, time: null, title: raw.trim() };
      const [full, dd, mm, yyyy, HH, MM] = last;
      const title = (raw.slice(0, last.index) + raw.slice(last.index + full.length))
        .replace(/[\s,\-–]+$/g, '').replace(/^[\s,\-–]+/g, '').trim();
      return { date: `${yyyy}-${mm}-${dd}`, time: HH ? `${HH}${MM}` : null, title };
    }

    function filenameFromDisposition(header) {
      if (!header) return null;
      let m = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
      if (m) { try { return decodeURIComponent(m[1]); } catch (e) { /* fall through */ } }
      m = header.match(/filename\s*=\s*"?([^";]+)"?/i);
      return m ? m[1] : null;
    }

    const MIME_EXT = {
      'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif',
      'image/tiff': 'tif', 'image/bmp': 'bmp', 'image/webp': 'webp', 'image/heic': 'heic',
      'text/plain': 'txt', 'text/html': 'html', 'text/csv': 'csv', 'text/rtf': 'rtf',
      'application/rtf': 'rtf', 'application/xml': 'xml', 'text/xml': 'xml', 'application/json': 'json',
      'application/zip': 'zip', 'application/msword': 'doc',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
      'application/vnd.ms-excel': 'xls',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
      'application/vnd.ms-powerpoint': 'ppt',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
      'application/dicom': 'dcm', 'audio/mpeg': 'mp3', 'video/mp4': 'mp4',
    };

    function pickExtension({ serverName, fileType, mime }) {
      const clean = (e) => (e || '').toLowerCase().replace(/^\./, '').replace(/[^a-z0-9]/g, '');
      if (serverName && serverName.includes('.')) {
        const e = clean(serverName.split('.').pop());
        if (e) return e;
      }
      if (fileType) {
        const e = fileType.includes('/') ? MIME_EXT[fileType.toLowerCase()] : clean(fileType);
        if (e) return e;
      }
      const m = (mime || '').split(';')[0].trim().toLowerCase();
      if (MIME_EXT[m]) return MIME_EXT[m];
      return 'bin';
    }

    function saveBlob(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }

    /* ---------- History: GUIDs of downloaded documents + SHA-256 hashes of files you already have ---------- */
    // { version: 1, items: { <guid>: { name, sha256 } }, hashes: [ <sha256 of externally known files> ] }
    function loadHistory() {
      let h = null;
      try { h = JSON.parse(GM_getValue(HISTORY_KEY, 'null')); } catch (e) { /* ignore */ }
      if (!h || typeof h !== 'object') h = {};
      if (!h.items || typeof h.items !== 'object') h.items = {};
      if (!Array.isArray(h.hashes)) h.hashes = [];
      h.version = 1;
      // migrate the GUID list used by earlier versions of this script
      try {
        for (const g of JSON.parse(GM_getValue(STORE_KEY, '[]'))) {
          if (!h.items[g]) h.items[g] = { name: null, sha256: null };
        }
      } catch (e) { /* ignore */ }
      return h;
    }
    const saveHistory = (h) => GM_setValue(HISTORY_KEY, JSON.stringify(h));
    function resetHistory() {
      GM_setValue(HISTORY_KEY, '');
      GM_setValue(STORE_KEY, '[]');
    }
    const knownHashSet = (h) => new Set([
      ...h.hashes,
      ...Object.values(h.items).map((i) => i && i.sha256).filter(Boolean),
    ]);

    async function sha256Hex(blob) {
      try {
        const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
        return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
      } catch (e) {
        console.warn('[HN] Could not hash file:', e);
        return null;
      }
    }

    // Accepts our own JSON export, or any text containing SHA-256 hashes (shasum / sha256sum / Get-FileHash output)
    function importText(text, h) {
      let entries = 0, hashes = 0;
      const addHash = (x) => {
        x = String(x).toLowerCase();
        if (/^[a-f0-9]{64}$/.test(x) && !h.hashes.includes(x)) { h.hashes.push(x); hashes++; }
      };
      let parsed = null;
      try { parsed = JSON.parse(text); } catch (e) { /* plain text */ }
      if (parsed && typeof parsed === 'object') {
        const items = Array.isArray(parsed) ? Object.fromEntries(parsed.map((g) => [g, { name: null, sha256: null }])) : parsed.items;
        for (const [guid, info] of Object.entries(items || {})) {
          if (!h.items[guid]) { h.items[guid] = info || { name: null, sha256: null }; entries++; }
        }
        (parsed.hashes || []).forEach(addHash);
      } else {
        (text.match(/\b[a-fA-F0-9]{64}\b/g) || []).forEach(addHash);
      }
      return { entries, hashes };
    }

    /* ---------- State ---------- */
    let stopRequested = false;
    let running = false;

    // states[index] = { state: 'working'|'ok'|'skipped'|'failed', note: string | {k, a} }
    const states = new Map();
    const BADGE_COLORS = {
      working: { bg: '#fff3cd', fg: '#664d03' },
      ok:      { bg: '#d1e7dd', fg: '#0f5132' },
      skipped: { bg: '#e2e3e5', fg: '#41464b' },
      failed:  { bg: '#f8d7da', fg: '#842029' },
    };

    /* ---------- UI ---------- */
    const ui = document.createElement('div');
    ui.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:999999;background:#fff;border:2px solid #126F87;' +
      'border-radius:8px;padding:10px 12px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.25);' +
      'max-width:420px;max-height:85vh;overflow:auto;color:#000';
    ui.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <div id="hn-title" style="font-weight:600"></div>
        <button id="hn-helpbtn" type="button" aria-expanded="false"
          style="width:24px;height:24px;border-radius:50%;border:1px solid #126F87;background:#fff;color:#126F87;font-weight:700;cursor:pointer;padding:0;line-height:1">?</button>
      </div>
      <div id="hn-help" style="display:none;margin-bottom:8px;padding:8px;border:1px solid #ccd;border-radius:6px;background:#fafbfc;font-size:12.5px;line-height:1.45"></div>
      <div id="hn-counters" style="margin-bottom:4px;font-weight:600"></div>
      <div id="hn-status" style="margin-bottom:8px"></div>
      <div id="hn-failed" style="margin-bottom:8px;max-height:120px;overflow:auto;font-size:12px;color:#842029"></div>
      <button id="hn-start" style="padding:4px 10px;cursor:pointer"></button>
      <button id="hn-retry" style="padding:4px 10px;cursor:pointer" disabled></button>
      <button id="hn-stop" style="padding:4px 10px;cursor:pointer" disabled></button>
      <button id="hn-reset" style="padding:4px 10px;cursor:pointer"></button>
      <div style="margin-top:6px">
        <button id="hn-export" style="padding:4px 10px;cursor:pointer"></button>
        <button id="hn-import" style="padding:4px 10px;cursor:pointer"></button>
        <input id="hn-file" type="file" accept=".json,.txt,text/plain,application/json" style="display:none">
      </div>
    `;
    document.body.appendChild(ui);
    const $title = ui.querySelector('#hn-title');
    const $counters = ui.querySelector('#hn-counters');
    const $status = ui.querySelector('#hn-status');
    const $failed = ui.querySelector('#hn-failed');
    const $start = ui.querySelector('#hn-start');
    const $retry = ui.querySelector('#hn-retry');
    const $stop = ui.querySelector('#hn-stop');
    const $reset = ui.querySelector('#hn-reset');
    const $export = ui.querySelector('#hn-export');
    const $import = ui.querySelector('#hn-import');
    const $file = ui.querySelector('#hn-file');
    const $help = ui.querySelector('#hn-help');
    const $helpBtn = ui.querySelector('#hn-helpbtn');

    /* ---------- In-page help ---------- */
    const CMD_MAC = 'shasum -a 256 * > hashes.txt';
    const CMD_WIN = 'Get-ChildItem -File | Get-FileHash -Algorithm SHA256 | Out-File hashes.txt -Width 500';

    function mk(tag, text, css) {
      const e = document.createElement(tag);
      if (text) e.textContent = text;
      if (css) e.style.cssText = css;
      return e;
    }

    function cmdBlock(label, cmd, h) {
      const wrap = mk('div', '', 'margin:4px 0 8px');
      wrap.appendChild(mk('div', label, 'font-size:11px;color:#555'));
      const row = mk('div', '', 'display:flex;gap:6px;align-items:flex-start');
      row.appendChild(mk('code', cmd,
        'flex:1;display:block;background:#f1f3f5;border:1px solid #ccd;border-radius:4px;padding:4px 6px;' +
        'font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;word-break:break-all;user-select:all'));
      const btn = mk('button', h.copy, 'padding:2px 8px;cursor:pointer;font-size:12px');
      btn.type = 'button';
      btn.addEventListener('click', () => {
        navigator.clipboard.writeText(cmd).then(() => {
          btn.textContent = h.copied;
          setTimeout(() => { btn.textContent = h.copy; }, 1500);
        }).catch(() => { /* clipboard blocked – the text is still selectable */ });
      });
      row.appendChild(btn);
      wrap.appendChild(row);
      return wrap;
    }

    function renderHelp() {
      const h = t('help');
      $help.textContent = '';
      const heading = (txt) => $help.appendChild(mk('div', txt, 'font-weight:600;margin:8px 0 2px'));
      const list = (tag, items, onItem) => {
        const el = mk(tag, '', 'margin:0;padding-left:20px');
        items.forEach((txt, i) => {
          const li = mk('li', '', 'margin:2px 0');
          li.appendChild(document.createTextNode(txt));
          if (onItem) onItem(li, i);
          el.appendChild(li);
        });
        $help.appendChild(el);
      };

      heading(h.howTitle);
      list('ol', h.howSteps);

      heading(h.skipTitle);
      list('ol', h.skipSteps, (li, i) => {
        if (i === 0) {
          li.appendChild(cmdBlock(h.cmdMac, CMD_MAC, h));
          li.appendChild(cmdBlock(h.cmdWin, CMD_WIN, h));
        }
      });

      heading(h.historyTitle);
      $help.appendChild(mk('div', h.historyText));

      heading(h.notesTitle);
      list('ul', h.notes);
    }

    // Status line is stored as a key so it can be re-rendered if the page language changes
    let statusState = { key: 'ready', args: [] };
    function renderStatus() { $status.textContent = t(statusState.key, ...statusState.args); }
    function setStatus(key, ...args) {
      statusState = { key, args };
      renderStatus();
      console.log('[HN]', $status.textContent);
    }

    function applyBadges() {
      const panels = getPanels();
      states.forEach((info, index) => {
        const panel = panels[index];
        if (!panel) return;
        const h3 = panel.querySelector('h3');
        if (!h3) return;
        let badge = panel.querySelector('[data-hn-badge]');
        if (!badge) {
          badge = document.createElement('span');
          badge.setAttribute('data-hn-badge', '1');
          badge.style.cssText =
            'display:inline-block;margin:4px 0 0;padding:2px 8px;border-radius:12px;' +
            'font:600 12px/1.5 system-ui,sans-serif;';
          h3.insertAdjacentElement('afterend', badge);
        }
        const note = noteText(info.note);
        badge.textContent = t('badge_' + info.state) + (info.state === 'failed' && note ? ` – ${note}` : '');
        badge.title = note;
        badge.style.background = BADGE_COLORS[info.state].bg;
        badge.style.color = BADGE_COLORS[info.state].fg;
      });
    }

    function updateCounters() {
      let ok = 0, skipped = 0, failed = 0;
      const failedLines = [];
      states.forEach((info, index) => {
        if (info.state === 'ok') ok++;
        else if (info.state === 'skipped') skipped++;
        else if (info.state === 'failed') { failed++; failedLines.push(`#${index + 1}: ${noteText(info.note)}`); }
      });
      $counters.textContent = t('counters', ok, skipped, failed, getPanels().length);
      $failed.innerHTML = '';
      failedLines.forEach((l) => {
        const d = document.createElement('div');
        d.textContent = l;
        $failed.appendChild(d);
      });
      $retry.disabled = running || failed === 0;
    }

    function renderAll() {
      $title.textContent = t('title');
      $start.textContent = t('start');
      $retry.textContent = t('retry');
      $stop.textContent = t('stop');
      $reset.textContent = t('reset');
      $reset.title = t('resetTip');
      $export.textContent = t('exportBtn');
      $export.title = t('exportTip');
      $import.textContent = t('importBtn');
      $import.title = t('importTip');
      $helpBtn.title = t('helpTip');
      renderHelp();
      renderStatus();
      updateCounters();
      applyBadges();
    }

    function setState(index, state, note = '') {
      states.set(index, { state, note });
      applyBadges();
      updateCounters();
    }

    // The site is a React app and may re-render panels; re-apply badges when the list changes
    let badgeTimer = null;
    new MutationObserver(() => {
      clearTimeout(badgeTimer);
      badgeTimer = setTimeout(applyBadges, 200);
    }).observe(document.body, { childList: true, subtree: true });

    // Follow language changes on <html lang="…">
    new MutationObserver(renderAll).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['lang'],
    });

    /* ---------- Modal handling (works for any file type) ---------- */
    const findDownloadLink = () => deepQuery('a[href*="DokumentGuid"]');

    async function closeModal() {
      const dialog = deepQuery('[role="dialog"][aria-modal="true"]');
      if (!dialog) return;
      // "Lukk PDF", "Lukk", "Lukk bilde", "Close", etc.
      const btn = [...dialog.querySelectorAll('button')].find((b) => /^(lukk|close)\b/i.test(b.textContent.trim()));
      if (btn) {
        btn.click();
      } else {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
      }
      await waitFor(() => !deepQuery('[role="dialog"][aria-modal="true"]'), 5000);
      await sleep(STEP_DELAY_MS / 2);
    }

    async function collapse(panel) {
      const live = document.body.contains(panel) ? panel : null;
      const exp = live && expanderBtn(live);
      if (exp && exp.getAttribute('aria-expanded') === 'true') {
        exp.click();
        await sleep(STEP_DELAY_MS / 2);
      }
    }

    // Clicks the open-document button and returns the download URL. Handles two cases:
    //  1) a modal appears containing a link with DokumentGuid (PDF case)
    //  2) the page tries to window.open() the file instead (captured, not actually opened)
    async function openAndGetUrl(openBtn) {
      let opened = null;
      const realOpen = unsafeWindow.open;
      unsafeWindow.open = function (u) { opened = u; return null; };
      try {
        openBtn.click();
        await waitFor(() => findDownloadLink() || opened);
      } finally {
        unsafeWindow.open = realOpen;
      }
      const link = findDownloadLink();
      if (link) return link.href;
      if (opened) return new URL(String(opened), location.href).href;
      return null;
    }

    /* ---------- Core ---------- */
    // Returns { result: 'ok' | 'already-done' | 'failed', note }
    async function processPanel(index, hist, usedNames) {
      const panel = getPanels()[index];
      if (!panel) return { result: 'failed', note: N('err_panelNotFound') };

      const listTitle = panel.querySelector('h3')?.textContent.trim() || `document-${index + 1}`;
      panel.scrollIntoView({ block: 'center' });

      // 1. Expand
      const exp = expanderBtn(panel);
      if (!exp) return { result: 'failed', note: N('err_noExpander') };
      if (exp.getAttribute('aria-expanded') !== 'true') {
        exp.click();
        await waitFor(() => panel.querySelector('[data-testid="panel-details"]'));
        await sleep(STEP_DELAY_MS);
      }

      // Metadata from the details section
      const dokumentnavn = getInfoValue(panel, LABELS.name, 'name') || listTitle;
      const innholdstype = getInfoValue(panel, LABELS.type, 'type');
      const fileType = getInfoValue(panel, LABELS.filetype, 'filetype');
      const parsed = parseDokumentnavn(dokumentnavn);

      // 2. Open the document and find the download URL
      const openBtn = openButton(panel);
      if (!openBtn) return { result: 'failed', note: N('err_noOpenButton') };

      const href = await openAndGetUrl(openBtn);
      if (!href) {
        const dlg = deepQuery('[role="dialog"]');
        console.warn(`[HN] #${index + 1} "${dokumentnavn}" (${fileType}): no download link found. Modal HTML follows:`,
          dlg ? dlg.outerHTML : '(no dialog on screen)');
        await closeModal();
        await collapse(panel);
        return { result: 'failed', note: N('err_noLink', fileType || '?') };
      }

      const guid = new URL(href).searchParams.get('DokumentGuid') || href;
      if (hist.items[guid]) {
        await closeModal();
        await collapse(panel);
        return { result: 'already-done', note: '' };
      }

      // 3. Download via fetch (same origin, session cookies included)
      const resp = await fetch(href, { credentials: 'include' });
      if (!resp.ok) {
        await closeModal();
        await collapse(panel);
        return { result: 'failed', note: N('err_http', resp.status) };
      }
      const blob = await resp.blob();

      // Already have this exact file? (matched by SHA-256 against imported hashes / earlier downloads)
      const sha256 = await sha256Hex(blob);
      if (sha256 && knownHashSet(hist).has(sha256)) {
        hist.items[guid] = { name: null, sha256 };
        saveHistory(hist);
        await closeModal();
        await collapse(panel);
        return { result: 'already-done', note: N('note_matched') };
      }

      const ext = pickExtension({
        serverName: filenameFromDisposition(resp.headers.get('Content-Disposition')),
        fileType,
        mime: blob.type || resp.headers.get('Content-Type'),
      });

      // 4. Build filename:  YYYY-MM-DD HHMM - Innholdstype - Title.ext   (time omitted when the document has none)
      const prefix = parsed.date ? (parsed.time ? `${parsed.date} ${parsed.time}` : parsed.date) : 'undated';
      const parts = [prefix, cleanPart(innholdstype), cleanPart(parsed.title || listTitle)].filter(Boolean);
      const stem = finalizeStem(parts.join(' - '));
      let name = `${stem}.${ext}`;
      for (let n = 2; usedNames.has(name.toLowerCase()); n++) {
        name = `${stem} (${n}).${ext}`;
      }
      usedNames.add(name.toLowerCase());

      saveBlob(blob, name);
      hist.items[guid] = { name, sha256 };
      saveHistory(hist);

      // 5. Close modal, collapse panel
      await sleep(STEP_DELAY_MS);
      await closeModal();
      await collapse(panel);
      return { result: 'ok', note: name };
    }

    // indices: array of panel indexes to process, or null for all
    async function run(indices = null) {
      running = true;
      stopRequested = false;
      $start.disabled = true;
      $retry.disabled = true;
      $stop.disabled = false;

      const hist = loadHistory();
      const usedNames = new Set();

      if (!indices) {
        setStatus('lookingPanels');
        await waitFor(() => getPanels().length > 0, 10000);
      }
      const list = indices || getPanels().map((_, i) => i);

      if (!list.length) {
        const shadowHosts = [...document.querySelectorAll('*')].filter((e) => e.shadowRoot).length;
        const iframes = document.querySelectorAll('iframe').length;
        console.warn('[HN] No document panels found. Frame URL:', location.href,
          `iframes: ${iframes}, shadow roots: ${shadowHosts}`);
        running = false;
        $start.disabled = false;
        $stop.disabled = true;
        setStatus('noPanels', iframes, shadowHosts);
        updateCounters();
        return;
      }

      // A fresh full run starts with a clean slate of badges
      if (!indices) {
        states.clear();
        deepQueryAll('[data-hn-badge]').forEach((b) => b.remove());
      }

      for (let k = 0; k < list.length && !stopRequested; k++) {
        const i = list[k];
        setStatus('processing', k + 1, list.length, i + 1);
        setState(i, 'working');
        try {
          const { result, note } = await processPanel(i, hist, usedNames);
          if (result === 'ok') setState(i, 'ok', note);
          else if (result === 'already-done') setState(i, 'skipped', note);
          else setState(i, 'failed', note);
        } catch (e) {
          console.error(e);
          setState(i, 'failed', e.message);
          await closeModal();
        }
        await sleep(BETWEEN_DOCS_MS);
      }

      // Anything left in "working" (stopped mid-way) is cleared
      states.forEach((info, i) => { if (info.state === 'working') { states.delete(i); } });
      deepQueryAll('[data-hn-badge]').forEach((b) => {
        const stillWorking = [...STRINGS_VALUES('badge_working')].includes(b.textContent);
        if (stillWorking) b.remove();
      });

      const failed = [...states.entries()].filter(([, v]) => v.state === 'failed');
      if (failed.length) {
        console.table(failed.map(([i, v]) => ({ document: i + 1, reason: noteText(v.note) })));
      }

      running = false;
      $start.disabled = false;
      $stop.disabled = true;
      setStatus(stopRequested ? 'stopped' : 'finished');
      updateCounters();
    }

    // All translations of one string key (used to recognise a leftover "working" badge in any language)
    function STRINGS_VALUES(key) {
      return Object.values(STRINGS).map((table) => table[key]);
    }

    $start.addEventListener('click', () => { if (!running) run(null); });
    $retry.addEventListener('click', () => {
      if (running) return;
      const failedIdx = [...states.entries()].filter(([, v]) => v.state === 'failed').map(([i]) => i);
      if (failedIdx.length) run(failedIdx);
    });
    $stop.addEventListener('click', () => { stopRequested = true; setStatus('stopping'); });
    $reset.addEventListener('click', () => { resetHistory(); setStatus('historyCleared'); });
    $export.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(loadHistory(), null, 2)], { type: 'application/json' });
      saveBlob(blob, 'helsenorge-download-history.json');
      setStatus('exported');
    });
    $import.addEventListener('click', () => $file.click());
    $helpBtn.addEventListener('click', () => {
      const open = $help.style.display === 'none';
      $help.style.display = open ? 'block' : 'none';
      $helpBtn.setAttribute('aria-expanded', String(open));
    });
    $file.addEventListener('change', async () => {
      const f = $file.files && $file.files[0];
      $file.value = '';
      if (!f) return;
      try {
        const h = loadHistory();
        const { entries, hashes } = importText(await f.text(), h);
        saveHistory(h);
        setStatus('importDone', entries, hashes);
      } catch (e) {
        console.error(e);
        setStatus('importFailed');
      }
    });

    renderAll();
  } // end main

  // The UI needs document.body, which doesn't exist yet at document-start
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', main);
  else main();
})();