# Tech Context

- Static site on GitHub Pages, branch `main`. No package manager or build. Tests: `node --test tests/*.test.mjs`.
- External resources: Google Fonts (`index.html`), Tailwind CDN (`christian/Recite.html`, `maths/Speed.html`).
- Local machine: macOS, `core.ignorecase=true`.
- Audio timing can be tested in headless Chrome by replacing `speechSynthesis` with a stub.

## Case-collision hazard
Git tracks both `Chinese/` and `chinese/`. macOS shows them as one folder; GitHub Pages
treats them as two different URL paths.
- `git status` shows `Chinese/MS-P5-Dictation4.html` as modified. This is not a real edit:
  the file on disk matches the committed `chinese/MS-P5-Dictation4.html`.
- Do not `git add`, restore or rename these paths casually. Either could overwrite one version.
- To stage an edit to a lowercase `chinese/` file without touching `Chinese/`, write the index
  entry by exact path: `git update-index --cacheinfo 100644,$(git hash-object -w <path>),<path>`.
- Fix in a way that keeps both old URLs working (e.g. redirect pages), committed from a
  case-sensitive checkout or with careful index-only git commands.
