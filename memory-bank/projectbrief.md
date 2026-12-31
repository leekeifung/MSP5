# Project Brief — MSP5

## Purpose
Method School Primary 5 learning hub (dictation, recitation, maths, humanities).
Primary user: one P5 student, referred to only as Carl (public repo: no full name).

## Target
GitHub Pages: https://leekeifung.github.io/MSP5/

## Requirements
- Vanilla HTML + CSS + ES Modules + JSON data (`data/`) + reusable templates (`app/`). No build step.
- Never delete a standalone HTML file without a `legacy/` backup or a working old link.
- UI labels: Traditional Chinese (Hong Kong style), with English headers where useful.
- Every learning app integrates `js/tracker.js` and `js/cloud-sync.js`: mistakes and
  不認識/不明白 flags sync across devices, with `localStorage` offline fallback.
- Dictation/audio: rates 0.2x, 0.3x, 0.5x, 0.6x, 0.8x, 1x; 3-second pause between items in Play All.
