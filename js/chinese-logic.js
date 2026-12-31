// Pure helpers for app/chinese-dictation.html.
import { findVoice } from "./tts-engine.js";

const MARKS = {
  "……": "省略號", "…": "省略號", "——": "破折號", "，": "逗號", ",": "逗號", "。": "句號", "、": "頓號",
  "？": "問號", "?": "問號", "！": "感歎號", "!": "感歎號", "：": "冒號", ":": "冒號", "；": "分號", ";": "分號",
  "「": "開引號", "」": "關引號", "『": "開雙引號", "』": "關雙引號", "《": "開書名號", "》": "關書名號",
  "（": "開括號", "）": "關括號", "(": "開括號", ")": "關括號"
};

// The commas around each name give the voice a short break; they are not read out.
export function chineseSpeechText(text, includePunctuation) {
  if (!includePunctuation) return text;
  return text.trim()
    .replace(/……|…|——|[，,。、？?！!：:；;「」『』《》（）()]/g, mark => `，${MARKS[mark]}，`)
    .replace(/，{2,}/g, "，")
    .replace(/^，|，$/g, "");
}

// Sentences are marked with punctuation. Full-width / half-width forms and quote styles are equal.
export const normaliseSentence = text => String(text)
  .replace(/[“”]/g, match => (match === "“" ? "「" : "」"))
  .replace(/[‘’]/g, match => (match === "‘" ? "『" : "』"))
  .normalize("NFKC")
  .replace(/\s+/g, "");

export const PAUSE_SECONDS = [3, 5, 8];

// Common alternative forms of the same character are accepted when marking.
const VARIANTS = { "羣": "群", "著": "着", "裡": "裏", "衞": "衛", "祕": "秘", "蹟": "跡", "韁": "繮", "衆": "眾", "爲": "為" };
export const foldVariants = text => String(text).replace(/[羣著裡衞祕蹟韁衆爲]/g, char => VARIANTS[char]);

// Each item is read `times` times in a row.
export const repeatEach = (items, times) => items.flatMap(item => Array(times).fill(item));

// Splits text for display. mode "show" keeps everything, "hint" keeps only the focus words,
// "cover" hides every Chinese character. Punctuation always stays.
export function maskSegments(text, focus = [], mode = "show") {
  const marked = Array(text.length).fill(false);
  for (const word of focus) {
    for (let at = text.indexOf(word); word && at >= 0; at = text.indexOf(word, at + 1)) marked.fill(true, at, at + word.length);
  }
  const segments = [];
  for (let i = 0; i < text.length; i++) {
    const highlight = mode !== "cover" && marked[i];
    const char = mode === "show" || highlight ? text[i] : text[i].replace(/\p{Script=Han}/u, "□");
    const last = segments.at(-1);
    if (last?.focus === highlight) last.text += char;
    else segments.push({ text: char, focus: highlight });
  }
  return segments;
}

// What the 默書 card shows. mask "show" | "hint" | "cover"; peek reveals everything for a moment.
export function focusParts(item, mask, peek = false) {
  if (mask === "show" || peek) return maskSegments(item.text, item.focus || [], "show");
  if (mask === "cover") return [];
  // Words and idioms hint with their first character; chunks with their difficult words.
  return maskSegments(item.text, item.focus || [item.text[0]], "hint");
}

// 1 -> "①" ... 50 -> "㊿"
export function circled(n) {
  const [first, base] = n <= 20 ? [1, 0x2460] : n <= 35 ? [21, 0x3251] : [36, 0x32b1];
  return n >= 1 && n <= 50 ? String.fromCodePoint(base + n - first) : `(${n})`;
}

export const hanCount = text => (String(text).match(/\p{Script=Han}/gu) || []).length;

// Tapping a chunk reads it. While the text is masked, tapping the chunk just read again peeks
// instead, so jumping around during a dictation never gives an answer away.
export const tapAction = ({ view, heard }) => (view !== "show" && heard ? "peek" : "read");

// "《十四、秦兵馬俑》＋成語單元五" -> "《秦兵馬俑》"
export function shortTitle(heading) {
  const name = heading.match(/《([^》]+)》/)?.[1];
  return name ? `《${name.replace(/^.*?、/, "")}》` : heading;
}

// Some Android voices label Cantonese "yue-HK" instead of "zh-HK".
export const chineseVoice = (voices, lang) =>
  findVoice(voices, lang) || (lang === "zh-HK" ? voices.find(voice => /^yue/i.test(voice.lang)) : undefined);

// Returns a list of problems in a data/units/<unit>.json file; empty means usable.
export function unitProblems(unit) {
  const problems = [];
  for (const key of ["lesson", "heading"]) {
    if (!unit?.[key]?.trim?.()) problems.push(`missing ${key}`);
  }
  if (unit?.type !== "chinese-dictation") problems.push("type must be chinese-dictation");
  if (unit?.subject !== "chinese") problems.push("subject must be chinese");
  if (unit?.lang && !["zh-HK", "zh-CN"].includes(unit.lang)) problems.push("lang must be zh-HK or zh-CN");
  const words = unit?.words || [];
  const idioms = unit?.idioms || [];
  const glossary = unit?.glossary || [];
  const sentences = unit?.sentences || [];
  const chunks = (unit?.paragraphs || []).flatMap(paragraph => paragraph?.chunks || []);
  if (![words, idioms, sentences, chunks].some(list => list.length)) problems.push("no words or sentences");
  for (const [name, list] of [["word", words], ["idiom", idioms], ["glossary", glossary]]) {
    list.forEach((word, i) => {
      if (!word?.text?.trim?.()) problems.push(`${name} ${i + 1} has no text`);
      // The hint is shown before answering, also in the revision drill.
      else if (word.hint?.includes(word.text)) problems.push(`${name} ${i + 1}: hint gives away the answer`);
    });
  }
  (unit?.paragraphs || []).forEach((paragraph, i) => {
    if (!paragraph?.label?.trim?.() || !paragraph.chunks?.length) problems.push(`paragraph ${i + 1} needs a label and chunks`);
  });
  const terms = new Set([...words, ...idioms, ...glossary].map(word => word?.text));
  chunks.forEach((chunk, i) => {
    if (!chunk?.text?.trim?.()) problems.push(`chunk ${i + 1} is empty`);
    for (const word of chunk?.focus || []) {
      if (!chunk.text?.includes(word) || !terms.has(word)) problems.push(`chunk ${i + 1}: bad focus word ${word}`);
    }
  });
  sentences.forEach((sentence, i) => {
    if (typeof sentence !== "string" || !sentence.trim()) problems.push(`sentence ${i + 1} is empty`);
  });
  const texts = [...[...words, ...idioms, ...glossary, ...chunks].map(item => item?.text), ...sentences];
  if (new Set(texts).size !== texts.length) problems.push("duplicate words or sentences");
  return problems;
}
