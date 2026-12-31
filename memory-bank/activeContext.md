# Active Context (2026-12-31)

## Latest: Firebase config filled (31 Dec 2026)
`js/config.js` now holds the `msp5-study` web config; `sw.js` cache is `msp5-pwa-v3`. Still for the
parent: enable Email/Password, add the family account, put its UID in the Firestore rules in the
console (both places) and Publish, then sign in on `app/dashboard.html`. Sync is not yet tested
against the real project. This replaces next step 3 below.

## Latest: school-crest app icon (31 Dec 2026)
`assets/icons/icon.svg` is now an original shield (道 / 循, books and oil lamp, CARL · P5 badge) on a
full-bleed square; `sw.js` cache is `msp5-pwa-v2`. All artwork is paths, so no font is needed to
show it; 道 and 循 are outlines from Free HK Kai (CC BY 4.0, credited in the SVG). Keep the artwork
inside the maskable safe circle (radius 205 of 512). Regenerate all three PNGs after any SVG change,
at their exact sizes, opaque RGB, and bump `CACHE`. Checked in headless Chrome only.


## Current state
Hub renders from `data/catalog.json`; tracker, Firestore sync, dashboard and mistake drill
are built. Latest change: J.5 Dec dictation moved to `app/dictation.html?unit=j5-dec` with shared
`js/tts-engine.js` (also used by the drill). The old page is kept at its old URL.
`186b45f` and `bd5deb9` were pushed and went live on 2026-12-31. A headless Chrome check of the
live site (16 local pages at 1280x800 and 390x844, PWA files, MSP4 links) found two problems,
both fixed the same day: 19 broken MSP4 links in `legacy/index.html` (17 now full `/MSP4/` URLs,
2 missing in MSP4 too and shown as 暫時失效) and no favicon on the older pages (icon link added).
`Chinese/MS-P5-Dictation2.html`, `3` and `4` (capital C) were left out of the commit, so they
still show as modified.
Pre-commit privacy check done: the student key is `carl_p5` (never include the surname).

Phase 1 gap fill: dashboard keyword, lesson and category filters, parent notes, student display
name (`js/profile.js`), Recite added to the hub. The repo is public: never commit the student's
full name; it is typed on the dashboard.

Phase 2: shared Chinese engine `app/chinese-dictation.html` (format: `docs/chinese-dictation.md`)
and sync acceptance list `docs/sync-checklist.md`. No Chinese unit JSON or catalog link yet:
**waiting for the user to send the unit name and content**; do not invent it.
`practice.js` imports `js/chinese-logic.js`.

## Latest: Chinese dictation for 5 Jan 2027
Unit `chi-2027-01-05-terracotta` added with chunk read-along and linked from the hub (this
replaces the "waiting for content" note above). Checked in headless Chrome with a fake speech
engine; not yet heard on a real device. The parent still has to check the textbook queries in
the unit's `notes`.

## Latest: responsive hub (live 2026-12-31)
Hub is now a collapsed accordion with search (`js/catalog.js`, pure logic in
`js/catalog-logic.js`, tests in `tests/catalog.test.mjs`; 34 tests pass). Optional per-subject
`initialVisible` in `data/catalog.json`. `css/theme.css` rewritten (also styles dashboard and
practice). `js/bridge.js`: side tab becomes a bottom-corner button at 1024px and below, and sits
above the player bar on older lesson pages. Checked in headless Chrome at 390x844, 820x1180 and
1280x800; not on real devices.

## Latest: installable web app (live 2026-12-31)
`manifest.webmanifest`, `assets/icons/`, `sw.js` (network first, same-origin GET only, deletes only
`msp5-` caches because MSP2/MSP4 share the origin), `js/pwa.js` (registration and install guide).
Home buttons: `.home-link` in `app/` headers; `js/bridge.js` adds one on older lesson pages.
Checked in headless Chrome only (served under `/MSP5/`, offline, simulated safe areas). Not yet
installed on a real iPhone, iPad or Mac. An installed app may not share `localStorage` with Safari,
and cloud sync is not set up, so back up (JSON) before installing and import inside the app.
PNGs are headless Chrome screenshots of `assets/icons/icon.svg` (see the app icon section).
MSP2's `sw.js` deletes every cache on the origin except its own, which
would remove MSP5's offline copy; fix that in the MSP2 repo. The hub UI above is in the same local commit.

## Latest: child-friendly Chinese dictation page (live 2026-12-31)
`app/chinese-dictation.html` redesigned: modes 溫習 / 默書專注 / 對卷標錯, voice settings in a sheet,
fixed player dock, own stylesheet `css/chinese.css`. The typed self-check on that page was removed
(paper dictation then 對卷; typing remains in the mistake drill). 寫錯 is saved on mode or scope
change or on leaving or hiding the page, and can be undone before that. `js/bridge.js` puts the 🤔
button inline where a page has `[data-msp5-slot]`. 49 tests pass; checked in headless Chrome with a
fake speech engine, not on real devices. The `.chi` rules in `css/dictation.css` may now be unused.

## Latest: compact Chinese dictation layout (live 2026-12-31)
Replaces the player dock, countdown and `[data-msp5-slot]` button described above. One card per
group with side-by-side chunk chips, card controls, 重點難字 pills and keyboard shortcuts
(Space, R, ←/→, H). Masked chips: tapping the current one peeks, as does a 350ms hold; 重聽 or R
replays. 52 tests pass; checked in headless Chrome (1280x800, 1024x768, 390x844) with a fake
speech engine, not on real devices. On phones the card controls are not sticky.

## Open decisions / next steps
1. Add explicit paths only. Never add `Chinese/MS-P5-Dictation4.html` (case collision).
   `Chinese/MS-P5-Dictation2.html` and `3` have an uncommitted one-line `bridge.js` change;
   the hub does not link to them (it uses `chinese/MSP5-Dictation2.html` and `3`).
2. Listen on the student's device: new dictation page, drill, Sep, Oct and Recite.
3. Parent creates the Firebase project and fills `js/config.js` (`docs/cloud-sync.md`).
4. Move lesson content into `data/` JSON and shared `app/` engines, one lesson at a time.
5. Track the MSP4-hosted pages (17 links), or copy them into this repo.
