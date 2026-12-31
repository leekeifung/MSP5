# System Patterns

## Current
- `index.html` + `js/catalog.js` render `data/catalog.json`; styles in `css/theme.css`.
- Lesson pages are standalone HTML. Each loads `js/bridge.js`, which reads their saved
  records (`js/adapters.js`) or receives `window.MSP5.wrong/flag` calls.
- `js/tracker.js` (local, mergeable records) and `js/cloud-sync.js` (Firestore).
- `app/dashboard.html`, `app/practice.html`. Old hub: `legacy/index.html`.
- `js/profile.js`: student name in `msp5:carl_p5:profile` and Firestore `profile/main`.
- Parent-edited record fields (`note`, `category`) merge by their own `noteAt`/`categoryAt`.

- `app/dictation.html` loads `data/units/<unit>.json`, speaks through `js/tts-engine.js`
  and sets `window.MSP5_PAGE` before importing `js/bridge.js`.

- `app/chinese-dictation.html?unit=<unit>` (units with `type: chinese-dictation`) reports through
  `window.MSP5.wrong/flag`; records live only in the tracker (no per-page storage key).
  Pure helpers: `js/chinese-logic.js`; playback state, pause timing and marking sheet (no DOM):
  `js/chinese-player.js`; styles: `css/chinese.css`. The pause starts from `onend`; there is no
  visual countdown.
- A page with `data-msp5-no-button` opts out of the floating 🤔 button from `js/bridge.js`.

## Conventions
- A new file in `app/`, `js/`, `css/` or `data/units/` must be added to `SHELL` in `sw.js`, and a new
  `app/*.html` needs the same head tags, `.home-link` and `js/pwa.js` (tests check both).
- Play All: start the 3 s timer from the utterance's `onend`; stopping or replaying must cancel
  both the timer and speech (a playback token guards stale callbacks).
- Link from `index.html` with relative, lowercase folder paths (`chinese/...`).
- Keep existing `localStorage` keys, or migrate them, so saved records are not lost.
