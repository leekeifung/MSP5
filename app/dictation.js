// Three-part English dictation, driven by data/units/<unit>.json.
import { createSpeaker, RATES, DEFAULT_RATE } from "../js/tts-engine.js";
import { passageToSpeechText, normalizePassageText, shuffle, escapeHtml,
  verbTarget, sentenceTarget, wordTarget } from "../js/dictation-logic.js";
import { j5Items } from "../js/adapters.js";
import { createTeacherLog } from "./teacher-log.js";

const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];

const id = new URLSearchParams(location.search).get("unit") || "j5-dec";
let unit;
try {
  if (!/^[\w-]+$/.test(id)) throw new Error("bad unit");
  const response = await fetch(`../data/units/${id}.json`, { cache: "no-cache" });
  if (!response.ok) throw new Error(response.status);
  unit = await response.json();
} catch (error) {
  $("heading").textContent = "未能載入課程，請返回學習平台再試。";
  throw error;
}

let log;
let rate = DEFAULT_RATE;
let voiceURI = "";
let verbs = [];
let questions = [];
const shown = { p1: false, p2: false, p3: false };
let statusTimer = null;

const voices = () => window.speechSynthesis?.getVoices() || [];
const speaker = createSpeaker({
  options: () => {
    const voice = voices().find(v => v.voiceURI === voiceURI) || voices().find(v => /^en/i.test(v.lang));
    return { rate, voice, lang: voice?.lang || "en-GB" };
  }
});

function populateVoices() {
  const english = voices().filter(v => /^en/i.test(v.lang));
  const list = english.length ? english : voices();
  $("voiceSelect").replaceChildren(...list.map(v => new Option(`${v.name} (${v.lang})`, v.voiceURI)));
  if (!voiceURI && list.length) {
    voiceURI = (list.find(v => /en-GB/i.test(v.lang)) || list.find(v => /en-US/i.test(v.lang)) || list[0]).voiceURI;
  }
  $("voiceSelect").value = voiceURI;
}

function status(text) {
  clearTimeout(statusTimer);
  $("playStatus").textContent = text;
  $("playStatus").classList.toggle("show", Boolean(text));
}

const unhighlight = () => all(".item-card.playing").forEach(card => card.classList.remove("playing"));

function stopAudio() {
  speaker.stop();
  unhighlight();
  status("");
}

function speak(text) {
  stopAudio();
  if (!speaker.supported) return alert("此瀏覽器不支援語音朗讀功能，建議使用 Chrome、Edge 或 Safari。");
  speaker.speak(text);
}

function playAll(items, textOf, cardOf, label) {
  stopAudio();
  speaker.play(items, {
    textOf,
    onItem: (item, i) => {
      unhighlight();
      const card = $(cardOf(item, i));
      card?.classList.add("playing");
      card?.scrollIntoView({ behavior: "smooth", block: "center" });
      status(`${label}：第 ${i + 1} / ${items.length} 項`);
    },
    onPause: next => status(`停頓 3 秒… (下一項：${next + 1}/${items.length})`),
    onDone: () => {
      unhighlight();
      status("播放完畢");
      statusTimer = setTimeout(() => status(""), 1800);
    }
  });
}

const flagLabel = key => (log.isFlagged(key) ? "📌 已標記" : "📌 不認識");
const flagButton = (key, attribute) =>
  `<button class="btn btn-sm btn-flag ${log.isFlagged(key) ? "flagged" : ""}" type="button" data-flag-key="${key}" ${attribute}>${flagLabel(key)}</button>`;

// Redraws only the flag buttons, so typed answers stay in place.
function refreshFlags() {
  for (const button of all("[data-flag-key]")) {
    button.classList.toggle("flagged", log.isFlagged(button.dataset.flagKey));
    button.textContent = flagLabel(button.dataset.flagKey);
  }
}

function toggleFlag(key, part, target) {
  log.record({ key, part, target, toggleFlag: true });
  refreshFlags();
}

function banner(part, text) {
  $(`${part}Score`).textContent = text;
  $(`${part}Score`).classList.add("show");
}

const percent = (right, total) => Math.round(right / total * 100);
const answerClass = part => `ans-reveal ${shown[part] ? "show" : ""}`;

/* Part 1: verb table */
const columns = [["base", "Simple present (原形)", "聽音輸入原形"], ["ing", "Present continuous", "-ing"],
  ["past", "Simple past", "過去式"], ["pp", "Present perfect", "過去分詞"]];

function renderVerbs() {
  $("p1Score").classList.remove("show");
  $("p1Grid").innerHTML = verbs.map((v, i) => `
    <div class="item-card" id="p1-card-${v.id}">
      <div class="verb-top">
        <div class="verb-badge-wrap">
          <div class="verb-icon">${v.icon}</div>
          <div><div class="verb-num">第 ${i + 1} 題</div><div class="verb-hint-text">提示：${escapeHtml(v.zh)}</div></div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-primary btn-sm" type="button" data-play-verb="${v.id}">🔊 聽原形</button>
          ${flagButton(`p1_${v.id}`, `data-flag-verb="${v.id}"`)}
        </div>
      </div>
      <div class="form-grid">${columns.map(([col, label, hint]) => `
        <div class="field"><label>${label}</label>${v[col] === "-"
          ? `<input type="text" value="— (不考)" disabled>`
          : `<input type="text" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" data-vid="${v.id}" data-col="${col}" placeholder="${hint}">`}
        </div>`).join("")}
      </div>
      <div class="${answerClass("p1")}" id="p1-ans-${v.id}">
        <strong>正確答案：</strong> ${[v.base, v.ing, v.past, v.pp].map(escapeHtml).join(" &nbsp;|&nbsp; ")}
        <button class="btn btn-sm" style="margin-left:8px;" type="button" data-play-forms="${v.id}">🔊 讀全部形式</button>
      </div>
    </div>`).join("");
}

function shuffleVerbs() {
  verbs = shuffle(unit.verbs);
  renderVerbs();
}

$("p1Grid").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const { playVerb, playForms, flagVerb } = button.dataset;
  const v = unit.verbs.find(item => item.id === (playVerb || playForms || flagVerb));
  if (playVerb) speak(v.base);
  if (playForms) speak([v.base, v.ing, v.past, v.pp].filter(form => form !== "-").join(", "));
  if (flagVerb) toggleFlag(`p1_${v.id}`, "Part 1", verbTarget(v));
});

$("p1Check").addEventListener("click", () => {
  let total = 0;
  let right = 0;
  for (const v of verbs) {
    const wrong = [];
    for (const input of all(`input[data-vid="${v.id}"]`)) {
      const col = input.dataset.col;
      const ok = input.value.trim().toLowerCase() === v[col].toLowerCase();
      total++;
      if (ok) right++;
      else wrong.push(`${col}: "${input.value.trim() || "(空白)"}"`);
      input.classList.toggle("is-ok", ok);
      input.classList.toggle("is-err", !ok);
    }
    $(`p1-ans-${v.id}`).classList.add("show");
    if (wrong.length) {
      log.record({ key: `p1_${v.id}`, part: "Part 1", target: verbTarget(v), isWrong: true, lastInput: wrong.join(", ") });
    }
  }
  banner("p1", `核對完成：答對 ${right} / ${total} 格（${percent(right, total)}%）。答錯的動詞已自動加入「老師記錄」。`);
});

/* Part 2: passage */
const spokenSentence = sentence => passageToSpeechText(sentence, $("p2ReadPunc").checked);

function renderPassage() {
  $("p2Score").classList.remove("show");
  $("p2List").innerHTML = unit.passage.map((sentence, i) => `
    <div class="item-card" id="p2-card-${i}">
      <div class="passage-row-top">
        <strong>第 ${i + 1} 句 / ${unit.passage.length}</strong>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          <button class="btn btn-primary btn-sm" type="button" data-play="${i}">🔊 朗讀此句</button>
          <button class="btn btn-sm" type="button" data-from="${i}">⏩ 從此句續播</button>
          ${flagButton(`p2_${i + 1}`, `data-flag="${i}"`)}
        </div>
      </div>
      <input class="passage-input" type="text" autocomplete="off" autocorrect="off" spellcheck="false" data-sentence="${i}" aria-label="第 ${i + 1} 句" placeholder="聆聽後輸入英文句子及標點符號…">
      <div class="${answerClass("p2")}" id="p2-ans-${i}"><strong>原文：</strong> <span>${escapeHtml(sentence)}</span></div>
    </div>`).join("");
}

const playPassage = start => playAll(
  unit.passage.slice(start), spokenSentence, (_, i) => `p2-card-${start + i}`, "Part 2 文章默書");

$("p2List").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const { play, from, flag } = button.dataset;
  if (play !== undefined) speak(spokenSentence(unit.passage[play]));
  if (from !== undefined) playPassage(Number(from));
  if (flag !== undefined) {
    const i = Number(flag);
    toggleFlag(`p2_${i + 1}`, "Part 2", sentenceTarget(unit.passage[i], i));
  }
});

$("p2Check").addEventListener("click", () => {
  let right = 0;
  for (const input of all("input[data-sentence]")) {
    const i = Number(input.dataset.sentence);
    const ok = normalizePassageText(input.value) === normalizePassageText(unit.passage[i]);
    input.classList.toggle("is-ok", ok);
    input.classList.toggle("is-err", !ok);
    $(`p2-ans-${i}`).classList.add("show");
    if (ok) right++;
    else log.record({ key: `p2_${i + 1}`, part: "Part 2", target: sentenceTarget(unit.passage[i], i), isWrong: true, lastInput: input.value.trim() || "(空白)" });
  }
  banner("p2", `核對完成：完全正確 ${right} / ${unit.passage.length} 句（${percent(right, unit.passage.length)}%）。答錯的句子已自動加入「老師記錄」。`);
});

/* Part 3: word bank */
const word = wordId => unit.wordbank.find(item => item.id === wordId);
const fullSentence = q => `${q.before}${word(q.answerId).speak}${q.after}`;

function renderQuestions() {
  $("p3Score").classList.remove("show");
  const options = `<option value="">-- 請選擇動詞／片語 --</option>` + unit.wordbank
    .map(w => `<option value="${w.id}">${w.id}. ${escapeHtml(w.text)}</option>`).join("");
  $("p3List").innerHTML = questions.map((q, i) => {
    const answer = word(q.answerId);
    return `
    <div class="item-card" id="p3-card-${i}">
      <div class="passage-row-top">
        <strong>第 ${i + 1} 題 / ${questions.length}</strong>
        <div style="display:flex; flex-wrap:wrap; gap:6px;">
          <button class="btn btn-primary btn-sm" type="button" data-play="${i}">🔊 朗讀英文句子</button>
          <button class="btn btn-sm" type="button" data-word="${answer.id}">🔊 單讀目標詞</button>
          ${flagButton(`p3_w${answer.id}`, `data-flag="${answer.id}"`)}
        </div>
      </div>
      <div class="p3-sentence">
        ${escapeHtml(q.before)}
        <select class="p3-select" data-question="${i}" aria-label="選擇答案">${options}</select>
        ${escapeHtml(q.after)}
      </div>
      <div class="${answerClass("p3")}" id="p3-ans-${i}">
        <strong>正確答案：</strong> ${answer.id}. ${escapeHtml(answer.text)}（${escapeHtml(answer.zh)}）
      </div>
    </div>`;
  }).join("");
}

// onePerWord: one random question for each word; otherwise the whole pool.
function newQuestions(onePerWord) {
  questions = shuffle(onePerWord
    ? unit.wordbank.map(w => shuffle(unit.questions.filter(q => q.answerId === w.id))[0])
    : unit.questions);
  renderQuestions();
}

$("p3List").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const { play, word: spoken, flag } = button.dataset;
  if (play !== undefined) speak(fullSentence(questions[play]));
  if (spoken !== undefined) speak(word(Number(spoken)).speak);
  if (flag !== undefined) {
    const item = word(Number(flag));
    toggleFlag(`p3_w${item.id}`, "Part 3", wordTarget(item));
  }
});

$("p3Check").addEventListener("click", () => {
  let right = 0;
  for (const select of all("select[data-question]")) {
    const i = Number(select.dataset.question);
    const answer = word(questions[i].answerId);
    const chosen = word(Number(select.value));
    const ok = chosen === answer;
    select.classList.toggle("is-ok", ok);
    select.classList.toggle("is-err", !ok);
    $(`p3-ans-${i}`).classList.add("show");
    if (ok) right++;
    else log.record({ key: `p3_w${answer.id}`, part: "Part 3", target: wordTarget(answer), isWrong: true, lastInput: chosen ? `${chosen.id}. ${chosen.text}` : "(未選擇)" });
  }
  banner("p3", `核對完成：答對 ${right} / ${questions.length} 題（${percent(right, questions.length)}%）。答錯的詞彙已自動加入「老師記錄」。`);
});

/* Page wiring */
document.title = unit.pageTitle;
for (const key of ["heading", "subheading", "verbTitle", "wordbankTitle"]) $(key).textContent = unit[key];
$("p1Count").textContent = unit.verbs.length;
$("p2Count").textContent = `${unit.passage.length}句`;
$("p3Count").textContent = `${unit.wordbank.length}詞`;

log = createTeacherLog(unit, refreshFlags);

for (const value of RATES) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `speed-btn ${value === rate ? "active" : ""}`;
  button.textContent = `${value}×`;
  button.addEventListener("click", () => {
    rate = value;
    all(".speed-btn").forEach(other => other.classList.toggle("active", other === button));
  });
  $("speedGroup").append(button);
}

if (window.speechSynthesis) {
  populateVoices();
  window.speechSynthesis.onvoiceschanged = populateVoices;
}
$("voiceSelect").addEventListener("change", event => { voiceURI = event.target.value; });
$("stopAudioBtn").addEventListener("click", stopAudio);
addEventListener("pagehide", stopAudio);

for (const tab of all(".tab-btn")) {
  tab.addEventListener("click", () => {
    stopAudio();
    all(".tab-btn").forEach(other => other.classList.toggle("active", other === tab));
    all(".section").forEach(section => section.classList.toggle("active", section.id === tab.dataset.tab));
    if (tab.dataset.tab === "teacher") log.render();
  });
}

for (const part of ["p1", "p2", "p3"]) {
  $(`${part}ToggleAns`).addEventListener("click", () => {
    shown[part] = !shown[part];
    all(`[id^='${part}-ans-']`).forEach(node => node.classList.toggle("show", shown[part]));
  });
}

$("p1PlayAll").addEventListener("click", () => playAll(verbs, v => v.base, v => `p1-card-${v.id}`, "Part 1 動詞表"));
$("p1Shuffle").addEventListener("click", () => { stopAudio(); shuffleVerbs(); });
$("p1Reset").addEventListener("click", () => { stopAudio(); renderVerbs(); });
$("p2PlayAll").addEventListener("click", () => playPassage(0));
$("p2Reset").addEventListener("click", () => { stopAudio(); renderPassage(); });
$("p3PlayAll").addEventListener("click", () => playAll(questions, fullSentence, (_, i) => `p3-card-${i}`, "Part 3 詞彙選填"));
$("p3Some").addEventListener("click", () => { stopAudio(); newQuestions(true); });
$("p3All").addEventListener("click", () => { stopAudio(); newQuestions(false); });

shuffleVerbs();
renderPassage();
$("wbChips").append(...unit.wordbank.map(item => {
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "wb-chip";
  chip.innerHTML = `🔊 <strong>${item.id}. ${escapeHtml(item.text)}</strong> <span>(${escapeHtml(item.zh)})</span>`;
  chip.addEventListener("click", () => speak(item.speak));
  return chip;
}));
newQuestions(true);

// Shares this unit's records with the dashboard and adds the 🤔 side tab.
window.MSP5_PAGE = [unit.subject, unit.lesson, unit.storageKey, j5Items];
await import("../js/bridge.js");
