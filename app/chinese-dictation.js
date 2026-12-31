// Chinese dictation (詞語 + 成語 + 課文小句), driven by data/units/<unit>.json.
import { createSpeaker, RATES, DEFAULT_RATE } from "../js/tts-engine.js";
import {
  chineseSpeechText, normaliseSentence, chineseVoice, unitProblems,
  foldVariants, repeatEach, maskSegments, PAUSE_SECONDS
} from "../js/chinese-logic.js";
import { shuffle, escapeHtml } from "../js/dictation-logic.js";
import { STUDENT_KEY } from "../js/config.js";
import { tracker, browserStorage, normalise, recordId, isFlagged, isDeleted } from "../js/tracker.js";

const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];

const id = new URLSearchParams(location.search).get("unit") || "";
let unit;
try {
  if (!/^[\w-]+$/.test(id)) throw new Error("bad unit");
  const response = await fetch(`../data/units/${id}.json`, { cache: "no-cache" });
  if (!response.ok) throw new Error(response.status);
  unit = await response.json();
  const problems = unitProblems(unit);
  if (problems.length) throw new Error(problems.join("; "));
} catch (error) {
  $("heading").textContent = "未能載入課程，請返回學習平台再試。";
  throw error;
}

// bridge.js connects the tracker and cloud sync, and adds the 🤔 side tab.
window.MSP5_PAGE = [unit.subject, unit.lesson];
await import("../js/bridge.js");

// Every markable or playable thing, by key.
const ITEMS = new Map();
function add(key, item) {
  ITEMS.set(key, { key, ...item });
  return ITEMS.get(key);
}
const wordItem = (key, word, kind) =>
  add(key, { text: word.text, hint: word.hint || "", say: word.say || word.text, kind });

// Difficult words inside the passage share their record with the word and idiom lists.
for (const [list, kind] of [[unit.glossary, "詞語"], [unit.words, "詞語"], [unit.idioms, "成語"]]) {
  for (const word of list || []) wordItem(`term:${word.text}`, word, kind);
}

// The older flat "sentences" list is shown as one paragraph.
const paragraphs = unit.paragraphs ||
  (unit.sentences?.length ? [{ label: "課文", chunks: unit.sentences.map(text => ({ text })) }] : []);
let chunkCount = 0;
const passage = paragraphs.map(paragraph => ({
  label: paragraph.label,
  items: paragraph.chunks.map((chunk, i) => {
    const label = `${paragraph.label}・第 ${i + 1} 小句`;
    return add(`passage:${chunkCount++}`, { text: chunk.text, focus: chunk.focus || [], kind: "句子", label, hint: label });
  })
}));

const SECTIONS = {
  words: { title: "重點詞語 (Words)", items: (unit.words || []).map((word, i) => wordItem(`words:${i}`, word, "詞語")) },
  idioms: { title: "成語 (Idioms)", items: (unit.idioms || []).map((word, i) => wordItem(`idioms:${i}`, word, "成語")) },
  passage: { title: "課文 (Passage)", items: passage.flatMap(paragraph => paragraph.items) }
};
const LEARNABLE = Object.values(SECTIONS).flatMap(section => section.items);


// ---- progress (this device only) ----
const storage = browserStorage();
const PROGRESS_KEY = `msp5:${STUDENT_KEY}:progress:${id}`;
let done = new Set();
try {
  done = new Set(JSON.parse(storage.getItem(PROGRESS_KEY)) || []);
} catch { /* unreadable storage: start again */ }

function showProgress() {
  const count = LEARNABLE.filter(item => done.has(item.text)).length;
  $("progressBar").max = LEARNABLE.length;
  $("progressBar").value = count;
  $("progressText").textContent = `已跟讀／溫習 ${count} / ${LEARNABLE.length} 項（${Math.round(count / LEARNABLE.length * 100)}%）`;
  for (const item of LEARNABLE) $(`card-${item.key}`).classList.toggle("done", done.has(item.text));
}

function saveProgress() {
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify([...done]));
  } catch { /* quota or private mode: kept for this page only */ }
  showProgress();
}

function complete(item) {
  if (!LEARNABLE.includes(item) || done.has(item.text)) return;
  done.add(item.text);
  saveProgress();
}

// ---- speech ----
let rate = DEFAULT_RATE;
const voices = () => window.speechSynthesis?.getVoices() || [];
const speaker = createSpeaker({
  options: () => {
    const lang = $("langSelect").value;
    return { rate, lang, voice: chineseVoice(voices(), lang) };
  }
});

function checkVoice() {
  const missing = voices().length && !chineseVoice(voices(), $("langSelect").value);
  $("voiceWarning").textContent = missing ? "⚠️ 此裝置未安裝所選語音，讀音可能不正確。" : "";
}

const status = text => { $("playStatus").textContent = text; };
const unhighlight = () => all(".item-card.playing").forEach(card => card.classList.remove("playing"));

function stopAudio() {
  speaker.stop();
  unhighlight();
  status("已停止");
}

function supported() {
  if (!speaker.supported) alert("此瀏覽器不支援語音朗讀功能，建議使用 Chrome、Edge 或 Safari。");
  return speaker.supported;
}

const speechOf = item => item.kind === "句子"
  ? chineseSpeechText(item.text, $("readPunctuation").checked)
  : item.say;

// Reads each item once or twice, pausing after every reading.
function play(items, scroll = true) {
  stopAudio();
  if (!supported() || !items.length) return;
  const times = Number($("repeatSelect").value);
  const queue = repeatEach(items, times);
  speaker.play(queue, {
    textOf: speechOf,
    pauseMs: () => Number($("pauseSelect").value) * 1000,
    onItem: (item, position) => {
      unhighlight();
      const card = $(`card-${item.key}`);
      card?.classList.add("playing");
      if (scroll) card?.scrollIntoView({ behavior: "smooth", block: "center" });
      const turn = times > 1 ? `（第 ${position % times + 1} 次）` : "";
      status(`正在朗讀 ${Math.floor(position / times) + 1} / ${items.length}${turn}`);
    },
    onPause: next => {
      if (queue[next] !== queue[next - 1]) complete(queue[next - 1]);
      status(`停頓 ${$("pauseSelect").value} 秒…`);
    },
    onDone: () => {
      complete(queue.at(-1));
      unhighlight();
      status("播放完畢");
    }
  });
}

// ---- display ----
const mode = () => document.body.dataset.mode;

function textHtml(item) {
  // Words and idioms show their first character as the hint; chunks show their difficult words.
  const focus = item.focus || (mode() === "hint" ? [item.text[0]] : []);
  return maskSegments(item.text, focus, mode())
    .map(part => part.focus ? `<mark>${escapeHtml(part.text)}</mark>` : escapeHtml(part.text)).join("");
}

function setMode(value) {
  document.body.dataset.mode = value;
  all(".mode-btn").forEach(button => button.setAttribute("aria-pressed", button.dataset.mode === value));
  for (const item of LEARNABLE) $(`card-${item.key}`).querySelector(".chi-text").innerHTML = textHtml(item);
}

const markButtons = key => `
  <button class="btn btn-sm btn-wrong" type="button" data-wrong="${escapeHtml(key)}"></button>
  <button class="btn btn-sm btn-flag" type="button" data-flag="${escapeHtml(key)}"></button>`;

function cardHtml(item, number) {
  const isChunk = item.kind === "句子";
  const chips = (item.focus || []).map(word => `
    <span class="focus-chip"><button class="btn btn-sm" type="button" data-play="term:${escapeHtml(word)}">🔊 ${escapeHtml(word)}</button>
    ${markButtons(`term:${word}`)}</span>`).join("");
  return `
    <article class="item-card" id="card-${item.key}">
      <div class="chi-head"><span>${isChunk ? escapeHtml(item.label) : `${item.kind} ${number}`}</span><span class="done-mark">✓ 已溫習</span></div>
      <button class="chi-text" type="button" data-play="${item.key}" title="按一下朗讀"></button>
      ${isChunk ? "" : `<p class="chi-meaning">釋義：${escapeHtml(item.hint)}</p>`}
      <div class="chi-actions">
        <button class="btn btn-primary btn-sm" type="button" data-play="${item.key}">🔊 朗讀</button>
        ${isChunk
          ? `<button class="btn btn-sm" type="button" data-from="${item.key}">⏩ 由此續播</button>`
          : `<button class="btn btn-sm" type="button" data-meaning="${item.key}">🔈 讀釋義</button>`}
        ${markButtons(item.key)}
      </div>
      ${chips ? `<div class="focus-chips">${chips}</div>` : ""}
      <div class="answer-area">
        <div class="answer-row">
          <input class="passage-input" type="text" lang="zh-Hant" autocomplete="off" autocorrect="off" spellcheck="false" data-answer="${item.key}" aria-label="答案" placeholder="聆聽後在這裏默寫">
          <button class="btn btn-success btn-sm" type="button" data-check="${item.key}">✔ 核對</button>
        </div>
        <div class="ans-reveal" role="status"></div>
      </div>
    </article>`;
}

function sectionHtml(name, section) {
  const count = unit.testCount?.[name];
  const isPassage = name === "passage";
  const grid = items => `<div class="chi-grid">${items.map((item, i) => cardHtml(item, i + 1)).join("")}</div>`;
  return `
    <div class="card">
      <div class="section-header"><div>
        <h2>${section.title}</h2>
        <p>${isPassage ? "按任何一小句可反覆聆聽，跟着讀；默寫時選「難字提示」或「遮字默寫」。" : "先看字和釋義，再選「遮字默寫」自我檢查。"}</p>
      </div></div>
      <div class="toolbar">
        <button class="btn btn-primary" type="button" data-all="${name}">▶ ${isPassage ? "全部跟讀／默書連播" : "全部播放"}</button>
        ${isPassage && passage.length > 1 ? passage.map((paragraph, p) => `<button class="btn" type="button" data-para="${p}">▶ ${escapeHtml(paragraph.label)}</button>`).join("") : ""}
        ${count ? `<button class="btn" type="button" data-test="${name}">🎲 模擬默書：抽 ${count} 題</button><button class="btn" type="button" data-show-all="${name}">顯示全部</button>` : ""}
        <button class="btn btn-success" type="button" data-check-all="${name}">✔ 核對已填答案</button>
        <button class="btn" type="button" data-reset="${name}">↺ 清空重做</button>
      </div>
      <div class="score-banner" id="${name}Score" role="status"></div>
      ${isPassage
        ? passage.map(paragraph => `<h3>${escapeHtml(paragraph.label)}</h3>${grid(paragraph.items)}`).join("")
        : grid(section.items)}
    </div>`;
}

// Cards in the order shown, without those left out of a mock test.
const visible = name => all(`#${name} .item-card:not([hidden])`).map(card => ITEMS.get(card.id.slice(5)));

// ---- mistakes and flags ----
const marked = new Set(); // 寫錯 is counted once per item until the section is reset

function flagged(text) {
  const record = tracker.raw()[recordId(unit.subject, text)];
  return Boolean(record && !isDeleted(record) && isFlagged(record));
}

// Redraws only the mark buttons, so typed answers stay in place.
function refreshMarks() {
  for (const button of all("[data-flag]")) {
    const on = flagged(ITEMS.get(button.dataset.flag).text);
    button.classList.toggle("flagged", on);
    button.setAttribute("aria-pressed", on);
    button.textContent = on ? "📌 已標記" : "🤔 不認識／不明白";
  }
  for (const button of all("[data-wrong]")) {
    const on = marked.has(ITEMS.get(button.dataset.wrong).text);
    button.classList.toggle("marked", on);
    button.disabled = on;
    button.textContent = on ? "✗ 已記錄" : "✗ 寫錯";
  }
}

const extra = item => ({ kind: item.kind, hint: item.hint });

// Blank answers are not counted as mistakes, as on the other lesson pages.
function check(item) {
  const card = $(`card-${item.key}`);
  const input = card.querySelector("input");
  const answer = input.value.trim();
  if (!answer) return null;
  const same = item.kind === "句子" ? normaliseSentence : normalise;
  const ok = same(foldVariants(answer)) === same(foldVariants(item.text));
  input.classList.toggle("is-ok", ok);
  input.classList.toggle("is-err", !ok);
  const reveal = card.querySelector(".ans-reveal");
  reveal.textContent = ok ? "✅ 正確！" : `❌ 正確答案：${item.text}`;
  reveal.classList.add("show");
  if (ok) {
    window.MSP5.correct(item.text);
    complete(item);
  } else {
    window.MSP5.wrong(item.text, answer, extra(item));
  }
  return ok;
}

function banner(name, text) {
  $(`${name}Score`).textContent = text;
  $(`${name}Score`).classList.toggle("show", Boolean(text));
}

function checkAll(name) {
  if (mode() === "show") return banner(name, "請先選「難字提示」或「遮字默寫」作答。");
  const results = visible(name).map(check);
  const right = results.filter(ok => ok === true).length;
  const blank = results.filter(ok => ok === null).length;
  banner(name, `核對完成：答對 ${right} / ${results.length}${blank ? `，未作答 ${blank}` : ""}。答錯的項目已加入紀錄。`);
}

// A fresh attempt counts again, even if the same wrong answer is typed.
function reset(name) {
  stopAudio();
  for (const item of SECTIONS[name].items) {
    const card = $(`card-${item.key}`);
    for (const word of [item.text, ...(item.focus || [])]) {
      marked.delete(word);
      window.MSP5.correct(word);
    }
    const input = card.querySelector("input");
    input.value = "";
    input.classList.remove("is-ok", "is-err");
    card.querySelector(".ans-reveal").classList.remove("show");
  }
  banner(name, "");
  refreshMarks();
}

function showAll(name) {
  const grid = $(name).querySelector(".chi-grid");
  for (const item of SECTIONS[name].items) {
    $(`card-${item.key}`).hidden = false;
    grid.append($(`card-${item.key}`));
  }
  banner(name, "");
}

function mockTest(name) {
  reset(name);
  const grid = $(name).querySelector(".chi-grid");
  shuffle(SECTIONS[name].items).forEach((item, i) => {
    $(`card-${item.key}`).hidden = i >= unit.testCount[name];
    grid.append($(`card-${item.key}`));
  });
  setMode("cover");
  banner(name, `模擬默書：已抽出 ${visible(name).length} 題。按「全部播放」開始。`);
}

// ---- wiring ----
for (const [name, section] of Object.entries(SECTIONS)) {
  $(name).innerHTML = section.items.length ? sectionHtml(name, section) : "";
  $(`${name}Count`).textContent = section.items.length;
}

document.querySelector("main").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const data = button.dataset;
  if (button.classList.contains("mode-btn")) return setMode(data.mode);
  if (data.play) return play([ITEMS.get(data.play)], false);
  if (data.from) {
    const items = visible("passage");
    return play(items.slice(items.indexOf(ITEMS.get(data.from))));
  }
  if (data.meaning) {
    stopAudio();
    status("正在朗讀釋義");
    if (supported()) speaker.speak(ITEMS.get(data.meaning).hint);
    return;
  }
  if (data.all) return play(visible(data.all));
  if (data.para) return play(passage[data.para].items);
  if (data.check) return check(ITEMS.get(data.check));
  if (data.checkAll) return checkAll(data.checkAll);
  if (data.reset) return reset(data.reset);
  if (data.test) return mockTest(data.test);
  if (data.showAll) return showAll(data.showAll);
  if (data.wrong) {
    const item = ITEMS.get(data.wrong);
    window.MSP5.correct(item.text);
    window.MSP5.wrong(item.text, "紙上默寫寫錯", extra(item));
    marked.add(item.text);
    refreshMarks();
  }
  if (data.flag) {
    const item = ITEMS.get(data.flag);
    window.MSP5.flag(item.text, !flagged(item.text), extra(item));
    refreshMarks();
  }
});

document.title = unit.pageTitle || unit.heading;
$("heading").textContent = unit.heading;
$("subheading").textContent = unit.subheading || "";
$("practise").href = `practice.html?${new URLSearchParams({ subject: unit.subject, lesson: unit.lesson, state: "open", lang: unit.lang || "zh-HK" })}`;
$("notes").hidden = !unit.notes?.length;
$("notesList").innerHTML = (unit.notes || []).map(note => `<li>${escapeHtml(note)}</li>`).join("");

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
for (const seconds of PAUSE_SECONDS) $("pauseSelect").add(new Option(`${seconds} 秒`, seconds));
// The number of readings is fixed when playback starts, so a change stops it.
$("repeatSelect").addEventListener("change", stopAudio);

$("langSelect").value = unit.lang || "zh-HK";
$("langSelect").addEventListener("change", () => { stopAudio(); checkVoice(); });
window.speechSynthesis?.addEventListener?.("voiceschanged", checkVoice);
checkVoice();

function showTab(name) {
  stopAudio();
  status("按任何 🔊 或小句開始");
  all(".tab-btn[data-tab]").forEach(tab => tab.classList.toggle("active", tab.dataset.tab === name));
  all(".section").forEach(section => section.classList.toggle("active", section.id === name));
}
for (const tab of all(".tab-btn[data-tab]")) {
  tab.addEventListener("click", () => showTab(tab.dataset.tab));
  tab.hidden = !SECTIONS[tab.dataset.tab].items.length;
}

$("progressReset").addEventListener("click", () => {
  if (!confirm("重設本課的溫習進度？（錯題紀錄不受影響）")) return;
  done.clear();
  saveProgress();
});

setMode("show");
refreshMarks();
showProgress();
showTab(Object.keys(SECTIONS).find(name => SECTIONS[name].items.length));

$("stopAudioBtn").addEventListener("click", stopAudio);
addEventListener("pagehide", stopAudio);
// Flags changed by the side tab, the cloud or another tab show up here.
tracker.onChange(refreshMarks);
addEventListener("storage", refreshMarks);