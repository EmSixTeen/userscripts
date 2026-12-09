# userscripts

My userscripts. Install with Violentmonkey or Tampermonkey: click a link, then confirm. Scripts update automatically from this repo when `@version` increases.

| Script | Description | Site | Install |
|---|---|---|---|
| BBC Sport: Local time and countdown for fixtures | Converts UK kick-off times to local time, shows a country indicator (e.g. Norwegian time) and adds a live countdown. | bbc.com | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/bbc/bbc-fixtures.user.js) |
| Finn.no: Expand description | Expands the collapsed ad description. | finn.no | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/finn/finn-expand-description.user.js) |
| Finn.no: Highlight search terms on ad | Highlights your last search terms on ad pages. | finn.no | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/finn/finn-highlight-search-terms.user.js) |
| Finn.no: Unenshittifier | Hides ads, business links and other clutter on Finn.no. | finn.no | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/finn/finn-unenshittifier.user.js) |
| Gemini: Show message timestamps | Shows the time of each message exchange in a Gemini chat. Warns visibly if it stops working. | gemini.google.com | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gemini/gemini-message-timestamps.user.js) |
| Gemini: Show last-modified date in sidebar | Shows when each chat was last modified in the Gemini sidebar. Warns visibly if it stops working. | gemini.google.com | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gemini/gemini-sidebar-dates.user.js) |
| GTAForums: Quick navigation sidebar | Adds a persistent sidebar map of forums and subforums. | gtaforums.com | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/gtaforums/gtaforums-quick-nav-sidebar.user.js) |
| Helsenorge: Bulk download documents | Opens each document panel, grabs the download link and saves the file, one after another. | tjenester.helsenorge.no | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/helsenorge/helsenorge-bulk-download-documents.user.js) |
| Scrimba: Course organizer | Color-codes courses: lime for enrolled, red for unenrolled Pro, blue for unenrolled free. | scrimba.com | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/scrimba/scrimba-course-organiser.user.js) |
| YouTube: Buffer fix for Obsidian reader mode | Detects stalled playback and nudges the video to resume. | youtube.com | [install](https://raw.githubusercontent.com/EmSixTeen/userscripts/main/youtube/youtube-obsidian-buffer-fix.user.js) |

## Conventions

- Name: `Site: Sentence-case function`. Description: one sentence, ending with a full stop.
- Version: `x.y.z`.
- Path: `<site>/<site>-<function>.user.js`
- Header: `@namespace` = this repo URL, `@author` = EmSixTeen, `@updateURL`/`@downloadURL` = raw URL on `main`.
- Increase `@version` on every change, or installed copies will not update.

## Licence

MIT. See [LICENSE](LICENSE).
