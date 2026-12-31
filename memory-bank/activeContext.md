# Active Context (2026-12-31)

## Current state
Hub renders from `data/catalog.json`; tracker, Firestore sync, dashboard and mistake drill
are built. Latest change: J.5 Dec dictation moved to `app/dictation.html?unit=j5-dec` with shared
`js/tts-engine.js` (also used by the drill). The old page is kept at its old URL.
Phase 1, Phase 2 and the 5 Jan 2027 dictation are saved in a local commit (checkpoint before
the hub UI / web app work). Not pushed: push once, after that work and after the parent has
heard the audio on a real device.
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

## Open decisions / next steps
1. Refactor the hub UI and web app settings, then the parent reviews and pushes. Add explicit
   paths only. Never add `Chinese/MS-P5-Dictation4.html` (case collision).
   `Chinese/MS-P5-Dictation2.html` and `3` have an uncommitted one-line `bridge.js` change;
   the hub does not link to them (it uses `chinese/MSP5-Dictation2.html` and `3`).
2. Listen on the student's device: new dictation page, drill, Sep, Oct and Recite.
3. Parent creates the Firebase project and fills `js/config.js` (`docs/cloud-sync.md`).
4. Move lesson content into `data/` JSON and shared `app/` engines, one lesson at a time.
5. Track the MSP4-hosted pages (17 links), or copy them into this repo.
