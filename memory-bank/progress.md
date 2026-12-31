# Progress (2026-12-31)

## Tracker
- [x] Audit live site; modular `html + js + data + app` design; sync data schema
- [x] `.clinerules` and `memory-bank/`
- [x] Clone repository and audit the HTML files
- [x] Create Firebase project and Firestore database, fill `js/config.js` (31 Dec 2026)
- [ ] Enable Email/Password, add the family account, publish rules with its UID (parent)
- [x] Core JS: `cloud-sync.js`, `tracker.js`, `tts-engine.js`
      (`ui-shell.js` was not built; `bridge.js` adds the shared side tab)
- [x] `index.html` rendered from `data/catalog.json`
- [x] `app/dashboard.html` and mistake drill (`app/practice.html`)
- [ ] English into `app/` + `data/`: J.5 Dec done (`data/units/j5-dec.json`); Sep, Oct, Oct22 remain
- [ ] Chinese into `app/` + data: engine built (`app/chinese-dictation.html`), tested with a
      placeholder unit in headless Chrome; first real unit waits for content; old pages not moved
- [x] Sync acceptance checklist (`docs/sync-checklist.md`); not yet run
- [ ] Maths and Humanities into `app/` + data: not started (Humanities label typo is fixed locally)
- [x] Local checkpoint commit: Phase 1, Phase 2, 5 Jan 2027 dictation (`186b45f`, pushed)
- [x] Hub UI refactor: collapsed subject accordion, search, responsive Mac/iPad/iPhone layout
      (`bd5deb9`, pushed; checked in headless Chrome only, not on real Apple devices)
- [ ] Old `chinese/MSP5-Dictation3.html`: some links (37–39px) and summaries (28px) are under 44px
- [ ] Give older units a `date` in `data/catalog.json` (only the 5 Jan 2027 unit has one)
- [x] Deploy: `186b45f` and `bd5deb9` pushed, live on 2026-12-31; live pages checked
- [x] Older pages: fixed the MSP4 links in `legacy/index.html` and added the favicon (2026-12-31)
- [ ] Restore or drop the 2 暫時失效 lessons (`MS-P4-Chinese-23March26-V2`, `MS-4-4C-Restaurant`)
- [ ] Test PC ↔ iPad sync (needs Firebase)

## Working
- Chinese dictation 5 Jan 2027 (`app/chinese-dictation.html?unit=chi-2027-01-05-terracotta`):
  詞語, 成語, chunk read-along, 寫錯/不認識 tracking, 成語 category in the dashboard.
  Fake speech engine only; not yet checked by ear.
- 30 hub links: 11 local, 17 to the MSP4 site, 2 shown as unavailable.
- Dashboard: keyword, lesson and category (字詞/句子/概念) filters, parent notes, student name.
- Cloud SDK loading waits until the browser is online (not yet tested offline).
- Mistake tracking on the local pages, dashboard, drill (local storage).
- Sync tested only against a stand-in Firebase, not a real project.
- `english/MS-5-Dictation-Sep.html`, `english/MS-5-Dictation-Oct.html`, `christian/Recite.html`:
  rates are now 0.2/0.3/0.5/0.6/0.8/1 and Play All pauses 3 s between items.
  Checked in headless Chrome with a fake speech engine; not yet checked by ear on a real device.

- `app/dictation.html` + `data/units/j5-dec.json`: checked in headless Chrome with a fake
  speech engine. It no longer reads the added pause commas aloud as "comma".

- Dashboard exports the filtered list as CSV (`js/export-csv.js`), plus the full JSON backup.
- Fully blank verb answers are no longer counted as mistakes, matching sentences.

## Web app (31 Dec 2026, live)
- [x] Manifest, icons, Apple meta tags on the hub and `app/` pages, safe areas, home buttons
- [x] Network-first service worker, install guide, `tests/webapp.test.mjs`, `tests/sw.test.mjs` (41 tests pass)
- [ ] Install and test on the student's iPhone / iPad / Mac

## Chinese dictation redesign (31 Dec 2026, live)
- [x] Three modes, settings sheet, player dock, countdown, paper-marking sheet (49 tests pass)
- [ ] Try on the student's iPhone / iPad / Mac: Cantonese voice, auto-advance on iOS, safe areas

## Chinese dictation compact layout (31 Dec 2026, live)
- [x] Chunk chips, card controls, difficult-word pills, shortcuts; dock and countdown removed
      (52 tests pass, headless Chrome at three sizes)
- [ ] Try on real devices: voice, auto-advance on iOS, long-press peek, control position on iPhone

## Known gaps
- Lesson content is still embedded in each HTML page, except J.5 Dec.
- `christian/Recite.html` still starts at 1x (other pages start at 0.8x).
- "Play whole passage" (Sep, Oct) keeps its short pause for natural reading, by design.
- `english/MS-5-Dictation-Oct.html` has a pause selector (1/2/3/5 s, default 3 s).
- `Chinese/` and `chinese/` case collision (see techContext.md).

## App icon redesign (31 Dec 2026)
- [x] Crest-style SVG and three PNGs, `sw.js` cache v2
- [ ] Check on real devices (an installed app may need to be removed and added again)

