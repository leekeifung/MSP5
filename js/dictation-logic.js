// Pure helpers for app/dictation.html.
const MARKS = {
  "...": "dot dot dot", "?": "question mark", "!": "exclamation mark",
  ".": "full stop", ",": "comma", "'": "close quotation mark"
};

// One pass, so the pause commas added here are never read out as "comma".
// Apostrophes inside words (It's, We're, Today's) match no branch and are kept.
export function passageToSpeechText(raw, includePunctuation) {
  if (!includePunctuation) return raw;
  return raw.trim()
    .replace(/(^|\s)'|\.\.\.|[?!.,]|(?<![A-Za-z])'|'(?![A-Za-z])/g, (mark, space) =>
      space !== undefined ? `${space}open quotation mark, ` : ` , ${MARKS[mark]} `)
    .replace(/\s+/g, " ")
    .replace(/(?: ,)+/g, " ,")
    .trim();
}

export function normalizePassageText(text) {
  return text
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

export function shuffle(list, random = Math.random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// These strings identify saved records, so they must match the original page exactly.
export const verbTarget = v => `${v.base} | ${v.ing} | ${v.past} | ${v.pp} (${v.zh})`;
export const sentenceTarget = (sentence, index) => `第${index + 1}句：${sentence}`;
export const wordTarget = w => `${w.id}. ${w.text} (${w.zh})`;

export const escapeHtml = value => String(value)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");
