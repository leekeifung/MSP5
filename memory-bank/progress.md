# Progress (2026-12-31)

## Tracker
- [x] Audit live site; modular `html + js + data + app` design; sync data schema
- [x] `.clinerules` and `memory-bank/`
- [x] Clone repository and audit the HTML files
- [ ] Create Firebase project, fill `js/config.js`, set the UID in `firestore.rules` (parent)
- [x] Core JS: `cloud-sync.js`, `tracker.js`, `tts-engine.js`
      (`ui-shell.js` was not built; `bridge.js` adds the shared side tab)
- [x] `index.html` rendered from `data/catalog.json`
- [x] `app/dashboard.html` and mistake drill (`app/practice.html`)
- [ ] English into `app/` + `data/`: J.5 Dec done (`data/units/j5-dec.json`); Sep, Oct, Oct22 remain
- [ ] Chinese into `app/` + data: engine built (`app/chinese-dictation.html`), tested with a
      placeholder unit in headless Chrome; first real unit waits for content; old pages not moved
- [x] Sync acceptance checklist (`docs/sync-checklist.md`); not yet run
- [ ] Maths and Humanities into `app/` + data: not started (Humanities label typo is fixed locally)
- [x] Local checkpoint commit: Phase 1, Phase 2, 5 Jan 2027 dictation (not pushed)
- [ ] Hub UI and web app settings refactor
- [ ] Test PC ↔ iPad sync (needs Firebase) and deploy (not pushed yet)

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

## Known gaps
- The live site is still the old version (Humanities subheading bug, no dashboard) until pushed.
- Lesson content is still embedded in each HTML page, except J.5 Dec.
- `christian/Recite.html` still starts at 1x (other pages start at 0.8x).
- "Play whole passage" (Sep, Oct) keeps its short pause for natural reading, by design.
- `english/MS-5-Dictation-Oct.html` has a pause selector (1/2/3/5 s, default 3 s).
- `Chinese/` and `chinese/` case collision (see techContext.md).
