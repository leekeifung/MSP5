// Chinese dictation (詞語 + 成語 + 課文小句), driven by data/units/<unit>.json.
// Three modes: 溫習 (review), 默書專注 (focus), 對卷標錯 (check). 溫習 and 默書專注 share one card
// per group: every chunk or word side by side, tap to hear it, with the text shown or masked.
import { createSpeaker, RATES, DEFAULT_RATE } from "../js/tts-engine.js";
import {
  chineseSpeechText, chineseVoice, unitProblems, maskSegments, focusParts, shortTitle, PAUSE_SECONDS,
  circled, hanCount, tapAction
} from "../js/chinese-logic.js";
import { createPlayer, createMarkSheet } from "../js/chinese-player.js";
import { shuffle, escapeHtml } from "../js/dictation-logic.js";
import { STUDENT_KEY } from "../js/config.js";
import { tracker, browserStorage, recordId, isFlagged, isDeleted } from "../js/tracker.js";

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
  $("heading").textContent = "未能載入課程";
  $("voiceWarning").textContent = "請返回學習平台再試。";
  throw error;
}

// bridge.js connects the tracker and cloud sync (this page opts out of its 🤔 button).
window.MSP5_PAGE = [unit.subject, unit.lesson];
await import("../js/bridge.js");

// ---- items ----
// Difficult words inside the passage share their record with the word and idiom lists (same text).
const wordItem = (word, kind) =>
  ({ text: word.text, hint: word.hint || "", say: word.say || word.text, kind });
const words = (unit.words || []).map(word => wordItem(word, "詞語"));
const idioms = (unit.idioms || []).map(word => wordItem(word, "成語"));
const terms = new Map([
  ...(unit.glossary || []).map(word => [word.text, wordItem(word, "詞語")]),
  ...[...words, ...idioms].map(item => [item.text, item])
]);

// The older flat "sentences" list is shown as one paragraph.
const paragraphs = (unit.paragraphs ||
  (unit.sentences?.length ? [{ label: "課文", chunks: unit.sentences.map(text => ({ text })) }] : []))
  .map(paragraph => ({
    label: paragraph.label,
    items: paragraph.chunks.map((chunk, i) => {
      const label = `${paragraph.label}・第 ${i + 1} 小節`;
      return { text: chunk.text, focus: chunk.focus || [], kind: "句子", group: paragraph.label, hint: label };
    })
  }));

const GROUPS = [
  { key: "words", label: "詞語", items: words },
  { key: "idioms", label: "成語", items: idioms },
  ...paragraphs.map((paragraph, i) => ({ key: `p${i}`, label: paragraph.label.replace(/\s+/g, ""), title: paragraph.label, items: paragraph.items, passage: true }))
].filter(group => group.items.length);
const LEARNABLE = GROUPS.flatMap(group => group.items);
LEARNABLE.forEach((item, i) => { item.n = i; });
const byText = new Map([...terms, ...LEARNABLE.map(item => [item.text, item])]);

let scope = "all";
let mock = null; // items drawn for 模擬默書
const shownGroups = () => GROUPS.filter(group => scope === "all" || group.key === scope);
// 默書專注 shows the drawn items while 模擬默書 is on.
const learnGroups = () => mock && document.body.dataset.mode === "focus"
  ? [{ key: "mock", label: "模擬默書", items: mock }] : shownGroups();

// ---- progress (this device only) ----
const storage = browserStorage();
const PROGRESS_KEY = `msp5:${STUDENT_KEY}:progress:${id}`;
let done = new Set();
try {
  done = new Set(JSON.parse(storage.getItem(PROGRESS_KEY)) || []);
} catch { /* unreadable storage: start again */ }

function showProgress() {
  const count = LEARNABLE.filter(item => done.has(item.text)).length;
  $("progressText").textContent = `已溫習 ${count} / ${LEARNABLE.length}`;
  for (const card of all("#learn [data-item]")) card.classList.toggle("done", done.has(LEARNABLE[card.dataset.item].text));
}

function saveProgress() {
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify([...done]));
  } catch { /* quota or private mode: kept for this page only */ }
  showProgress();
}

function complete(item) {
  if (done.has(item.text)) return;
  done.add(item.text);
  saveProgress();
}

// ---- speech and settings ----
const settings = { lang: unit.lang || "zh-HK", rate: DEFAULT_RATE, pause: PAUSE_SECONDS[0], repeat: 1 };
const voices = () => window.speechSynthesis?.getVoices() || [];
const speaker = createSpeaker({
  options: () => ({ rate: settings.rate, lang: settings.lang, voice: chineseVoice(voices(), settings.lang) })
});
let punctuation = true; // 朗讀標點, passages only
const speechOf = item => item.kind === "句子"
  ? chineseSpeechText(item.text, punctuation)
  : item.say;

function checkVoice() {
  const missing = voices().length && !chineseVoice(voices(), settings.lang);
  $("voiceWarning").textContent = !speaker.supported ? "⚠️ 此瀏覽器不支援語音朗讀，請用 Safari 或 Chrome。"
    : missing ? "⚠️ 此裝置未安裝所選語音，讀音可能不正確。" : "";
}

// ---- playback ----
// kind: "follow" 跟讀 (3 s to repeat aloud), "dictate" 分小節默書 (chosen pause), "whole" 朗讀整段.
let kind = "follow";
let view = "show";          // "show" | "hint" | "cover"
let peek = null;            // chip being peeked at: "group:index"
let heard = null;           // the chip read last: tapping it again while masked peeks
let activeKey = null;       // group the player is loaded with
const selected = new Map(); // group key -> selected index
let lastSpot = "";

const player = createPlayer({
  speaker,
  textOf: speechOf,
  pauseMs: () => kind === "whole" ? 0 : (kind === "follow" ? PAUSE_SECONDS[0] : settings.pause) * 1000,
  times: () => kind === "whole" ? 1 : settings.repeat,
  onChange: renderPlayer,
  onRead: complete
});
const busy = () => ["speaking", "waiting"].includes(player.state().status);
const defaultKind = () => document.body.dataset.mode === "focus" ? "dictate" : "follow";
const stopAll = () => player.stop();

function renderPlayer({ item, index, status }) {
  if (!item || !activeKey) return;
  selected.set(activeKey, index);
  const spot = `${activeKey}:${index}`;
  const moved = spot !== lastSpot;
  lastSpot = spot;
  if (moved) peek = null;
  if (status === "speaking") heard = spot;
  paint();
  if (moved && status === "speaking") {
    document.querySelector(`[data-group="${activeKey}"] [data-chip="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }
}

// Points the player at one group's card.
function activate(key) {
  if (key === activeKey) return;
  const group = learnGroups().find(entry => entry.key === key);
  if (!group) return;
  activeKey = key;
  player.load(group.items, selected.get(key) || 0);
}

function start(next) {
  const { index, items, status, auto } = player.state();
  // The running mode's own button pauses and resumes it.
  if (kind === next && (busy() ? auto : status === "paused")) return player.toggle();
  stopAll();
  kind = next;
  if (next === "follow") setView("show");
  if (next === "dictate" && view === "show") setView("cover");
  player.jump(next === "whole" || (status === "done" && index === items.length - 1) ? 0 : index);
}

function tapChip(index) {
  const spot = `${activeKey}:${index}`;
  if (tapAction({ view, heard: heard === spot && index === player.state().index }) === "peek") {
    peek = peek === spot ? null : spot;
    return paint();
  }
  if (!busy()) kind = defaultKind();
  player.pick(index);
}

function setView(value) {
  view = value;
  peek = null;
  paint();
}

// ---- shared HTML ----
const partsHtml = parts => parts
  .map(part => part.focus ? `<mark>${escapeHtml(part.text)}</mark>` : escapeHtml(part.text)).join("");
const textHtml = item => partsHtml(maskSegments(item.text, item.focus || []));
const markButton = (type, item, extra = "") =>
  `<button class="btn mark mark-${type}" type="button" data-mark="${type}" data-text="${escapeHtml(item.text)}" ${extra}></button>`;
const wrongButton = (item, extra) => markButton("wrong", item, extra);
const flagButton = (item, extra) => markButton("flag", item, extra);

// ---- 溫習 / 默書專注 ----
const VIEWS = [["show", "👁️ 顯示課文"], ["hint", "🧩 提示"], ["cover", "🙈 隱藏課文"]];
const MODE_LABELS = {
  follow: passage => `📖 跟讀模式 (逐${passage ? "小節" : "項"})`,
  dictate: passage => `✍️ ${passage ? "分小節" : "逐項"}默書 (${settings.pause}秒)`,
  whole: passage => passage ? "🔁 朗讀整段" : "🔁 連續朗讀"
};
const measureOf = group => group.passage ? "小節" : "項";
const passageTitle = group => {
  const name = unit.heading.match(/《[^》]+》/)?.[0];
  return name ? `${name}· ${group.title}` : group.title;
};

const chipButton = (i, extra = "") => `<button class="chip${extra}" type="button" data-chip="${i}" lang="zh-Hant-HK"></button>`;
const chunkCell = (item, i) => `<li data-item="${item.n}">${chipButton(i)}</li>`;
const wordCell = (item, i) => `
  <li class="word-card" data-item="${item.n}">
    ${chipButton(i, " word")}
    <details><summary>釋義</summary><p>${escapeHtml(item.hint)}</p>
      <button class="btn" type="button" data-meaning="${item.n}">🔈 讀釋義</button></details>
    <div class="word-marks">${wrongButton(item)}${flagButton(item)}</div>
  </li>`;

function termsBlock(group) {
  const list = [...new Set(group.items.flatMap(item => item.focus))].map(text => terms.get(text));
  if (!list.length) return "";
  return `
    <div class="terms">
      <p>🏷️ 本段重點難字／詞語（點選可朗讀或標記「寫錯／需重溫」）：</p>
      <ul>${list.map((item, i) => `
        <li class="term-pill">
          <button class="btn term-say" type="button" data-term="${escapeHtml(item.text)}" data-n="${i + 1}" lang="zh-Hant-HK"></button>
          ${wrongButton(item, "data-icon")}${flagButton(item, "data-icon")}
        </li>`).join("")}</ul>
    </div>`;
}

const groupCard = group => `
  <article class="group" data-group="${group.key}">
    <div class="toolbar">
      <div class="tool-left">
        <strong>${escapeHtml(group.title || group.label)} (${group.items.length}${measureOf(group)})</strong>
        ${group.passage ? `<label class="check-label"><input type="checkbox" data-punct> 朗讀標點</label>` : ""}
      </div>
      <div class="segmented views" role="group" aria-label="文字顯示">${VIEWS.map(([value, text]) =>
        `<button type="button" data-view="${value}">${text}</button>`).join("")}</div>
    </div>
    <div class="card">
      <div class="card-head">
        <h2>${escapeHtml(group.passage ? passageTitle(group) : group.label)}</h2>
        <span class="counter"></span>
      </div>
      <ol class="${group.passage ? "flow" : "cards"}">${group.items.map(group.passage ? chunkCell : wordCell).join("")}</ol>
      <div class="actions">
        <div class="row play-row" role="group" aria-label="朗讀模式">
          <button class="btn primary" type="button" data-act="follow"></button>
          <button class="btn warn" type="button" data-act="dictate"></button>
          <button class="btn soft" type="button" data-act="whole"></button>
          <button class="btn danger" type="button" data-act="stop">■ 停止</button>
        </div>
        <div class="row nav-row">
          <div class="nav" role="group" aria-label="上下${measureOf(group)}">
            <button class="btn" type="button" data-act="prev">← 上一${measureOf(group)}</button>
            <button class="btn" type="button" data-act="replay">🔊 重聽本${measureOf(group)}</button>
            <button class="btn" type="button" data-act="next">下一${measureOf(group)} →</button>
          </div>
          ${group.passage ? `<div class="sel-marks" role="group" aria-label="標記本小節">
            ${wrongButton(group.items[0], "data-selected")}${flagButton(group.items[0], "data-selected")}</div>` : ""}
        </div>
      </div>
    </div>
    ${group.passage ? termsBlock(group) : ""}
  </article>`;

// Painting only changes what differs, so a press on a chip is not interrupted.
function paintChip(button, group, i) {
  const item = group.items[i];
  const peeking = peek === `${group.key}:${i}`;
  const state = `${view}|${peeking}`;
  if (button.dataset.shown !== state) {
    button.dataset.shown = state;
    const parts = focusParts(item, view, peeking);
    const number = view === "show" ? "" : `<b>${circled(i + 1)}</b>`;
    const count = view === "hint" && !peeking ? `<small>${hanCount(item.text)}字</small>` : "";
    button.innerHTML = number + (parts.length
      ? `<span>${partsHtml(parts)}</span>${count}`
      : `<span class="dots">${"•".repeat(hanCount(item.text))}</span>`);
  }
  // The label must not give away a masked answer.
  if (view === "show" || peeking) button.removeAttribute("aria-label");
  else button.setAttribute("aria-label", `第 ${i + 1} ${measureOf(group)}（已遮蓋）`);
  button.setAttribute("aria-current", group.key === activeKey && i === (selected.get(group.key) || 0));
  button.classList.toggle("peeking", peeking);
}

function paint() {
  const { status, auto } = player.state();
  const groups = learnGroups();
  for (const card of all("#learn [data-group]")) {
    const group = groups.find(entry => entry.key === card.dataset.group);
    if (!group) continue;
    const active = group.key === activeKey;
    const index = Math.min(selected.get(group.key) || 0, group.items.length - 1);
    card.querySelector(".counter").textContent = `${measureOf(group)} ${index + 1} / ${group.items.length}`;
    card.querySelectorAll("[data-chip]").forEach(button => paintChip(button, group, Number(button.dataset.chip)));
    for (const name of Object.keys(MODE_LABELS)) {
      const button = card.querySelector(`[data-act="${name}"]`);
      const running = active && kind === name && auto && busy();
      const paused = active && kind === name && status === "paused";
      button.textContent = running ? "⏸ 暫停" : paused ? "▶ 繼續" : MODE_LABELS[name](group.passage);
      button.setAttribute("aria-pressed", running || paused);
    }
    card.querySelector('[data-act="prev"]').disabled = index === 0;
    card.querySelector('[data-act="next"]').disabled = index === group.items.length - 1;
    for (const button of card.querySelectorAll("[data-selected]")) button.dataset.text = group.items[index].text;
    for (const button of card.querySelectorAll("[data-term]")) {
      const text = button.dataset.term;
      button.textContent = view === "show" ? text
        : view === "hint" ? maskSegments(text, [text[0]], "hint").map(part => part.text).join("")
        : `${circled(Number(button.dataset.n))} ${"•".repeat(hanCount(text))}`;
      if (view === "show") button.removeAttribute("aria-label");
      else button.setAttribute("aria-label", `朗讀重點詞 ${button.dataset.n}（已遮蓋）`);
    }
  }
  all("[data-view]").forEach(button => button.setAttribute("aria-pressed", button.dataset.view === view));
  all("[data-punct]").forEach(box => { box.checked = punctuation; });
  paintMarks();
}

function renderLearn() {
  activeKey = heard = peek = null;
  lastSpot = "";
  selected.clear();
  const groups = learnGroups();
  $("learn").innerHTML = groups.map(groupCard).join("");
  const count = unit.testCount?.[scope];
  $("mock").hidden = document.body.dataset.mode !== "focus" || !count;
  $("mock").textContent = mock ? "↺ 返回全部項目" : `🎲 模擬默書：隨機抽 ${count} 題`;
  activate(groups[0].key);
  showProgress();
}

// ---- 對卷標錯 ----
const marks = createMarkSheet(item => {
  window.MSP5.correct(item.text); // a new attempt counts again
  window.MSP5.wrong(item.text, "紙上默寫寫錯", { kind: item.kind, hint: item.hint });
});

function flagged(text) {
  const record = tracker.raw()[recordId(unit.subject, text)];
  return Boolean(record && !isDeleted(record) && isFlagged(record));
}

const checkRow = item => `
  <li class="check-row">
    <div class="check-text">
      <p lang="zh-Hant-HK">${textHtml(item)}</p>
      ${(item.focus || []).map(text => `
        <div class="term"><span lang="zh-Hant-HK">${escapeHtml(text)}</span>${wrongButton(terms.get(text))}${flagButton(terms.get(text))}</div>`).join("")}
    </div>
    <div class="pair">${wrongButton(item)}${flagButton(item)}</div>
  </li>`;

function renderCheck() {
  const groups = mock ? [{ label: "模擬默書", items: mock }] : shownGroups();
  const practice = new URLSearchParams({ subject: unit.subject, lesson: unit.lesson, state: "open", lang: settings.lang });
  $("check").innerHTML = `
    <div class="summary">
      <p id="summary" role="status"></p>
      <div class="summary-links">
        <a class="btn primary" href="practice.html?${escapeHtml(practice.toString())}">🎯 立即重溫錯題</a>
        <a class="btn" href="dashboard.html">📊 查看儀表板</a>
      </div>
    </div>
    <p class="note">「寫錯」會在轉換模式或離開本頁時儲存；儲存前再按一下可取消。</p>
    ${groups.map(group => `<h2>${escapeHtml(group.label)}</h2><ol class="check-list">${group.items.map(checkRow).join("")}</ol>`).join("")}
    <button class="btn wide" type="button" data-again>↺ 重新默書後再對卷</button>
    ${unit.notes?.length ? `<details class="box"><summary>📌 給家長：請對照課本</summary><ul>${unit.notes.map(note => `<li>${escapeHtml(note)}</li>`).join("")}</ul></details>` : ""}`;
  paintMarks();
}

// Redraws only the mark buttons, the chip badges and the counts.
function paintMarks() {
  for (const button of all("[data-mark]")) {
    const { mark, text } = button.dataset;
    const wrong = mark === "wrong";
    const on = wrong ? marks.has(text) : flagged(text);
    const saved = wrong && marks.saved(text);
    const label = wrong ? (saved ? "已記錄" : on ? "已選寫錯" : "寫錯") : on ? "已標記" : "不認識";
    const icon = wrong ? "✏️" : "❓";
    const compact = "icon" in button.dataset;
    button.setAttribute("aria-pressed", on);
    button.disabled = saved;
    button.textContent = compact ? icon : `${icon} ${label}`;
    if (compact) {
      button.title = label;
      // A masked word must not be named.
      button.setAttribute("aria-label", `${label}：${view === "show" ? text : "重點詞"}`);
    }
  }
  for (const chip of all("#learn [data-chip]")) {
    const { text } = LEARNABLE[chip.closest("[data-item]").dataset.item];
    chip.classList.toggle("flagged", flagged(text));
    chip.classList.toggle("wrong", marks.has(text));
  }
  const unknown = [...byText.keys()].filter(flagged).length;
  if ($("summary")) $("summary").innerHTML = `本次已標記：<strong class="n-wrong">寫錯 ${marks.count()} 題</strong>・<strong class="n-flag">不認識 ${unknown} 題</strong>`;
}

// ---- modes and scope ----
function setMode(mode) {
  stopAll();
  marks.commit();
  document.body.dataset.mode = mode;
  $("learn").hidden = $("keys").hidden = mode === "check";
  $("check").hidden = mode !== "check";
  all("button[data-mode]").forEach(button => button.setAttribute("aria-pressed", button.dataset.mode === mode));
  if (mode === "check") {
    $("mock").hidden = true;
    renderCheck();
  } else {
    kind = defaultKind();
    view = mode === "focus" ? "cover" : "show";
    renderLearn();
  }
  scrollTo(0, 0);
}

function setScope(value) {
  stopAll();
  marks.commit();
  scope = value;
  mock = null;
  all("[data-scope]").forEach(button => button.setAttribute("aria-pressed", button.dataset.scope === scope));
  if (document.body.dataset.mode === "check") renderCheck();
  else renderLearn();
}

// ---- settings sheet ----
const OPTIONS = [
  ["lang", "語言", [["zh-HK", "粵語 (zh-HK)"], ["zh-CN", "普通話 (zh-CN)"]]],
  ["rate", "語速", RATES.map(value => [value, `${value}x`])],
  ["pause", "默書停頓", PAUSE_SECONDS.map(value => [value, `${value} 秒`])],
  ["repeat", "每句朗讀次數", [[1, "讀 1 次"], [2, "讀 2 次"]]]
];

function showSettings() {
  for (const button of all("[data-set]")) {
    button.setAttribute("aria-pressed", String(settings[button.dataset.set]) === button.dataset.value);
  }
  $("voiceBtn").textContent =
    `⚙️ ${settings.lang === "zh-HK" ? "粵" : "普"} · ${settings.rate}x · 停${settings.pause}s`;
}

$("settings").innerHTML = OPTIONS.map(([key, label, values]) => `
  <fieldset><legend>${label}</legend><div class="choices">${values.map(([value, text]) =>
    `<button type="button" data-set="${key}" data-value="${value}">${text}</button>`).join("")}</div></fieldset>`).join("");

$("settings").addEventListener("click", event => {
  const { set, value } = event.target.dataset;
  if (!set) return;
  settings[set] = set === "lang" ? value : Number(value);
  // The reading queue is built when playback starts, so these two stop it.
  if (set === "lang" || set === "repeat") stopAll();
  showSettings();
  checkVoice();
  if (document.body.dataset.mode !== "check") paint();
});
$("voiceBtn").addEventListener("click", () => $("voiceSheet").showModal());
$("sheetClose").addEventListener("click", () => $("voiceSheet").close());
// A click on the dialog itself (not its content) is a click on the backdrop.
$("voiceSheet").addEventListener("click", event => {
  if (event.target === $("voiceSheet")) $("voiceSheet").close();
});
$("progressReset").addEventListener("click", () => {
  if (!confirm("重設本課的溫習進度？（錯題紀錄不受影響）")) return;
  done.clear();
  saveProgress();
});

// ---- wiring ----
$("scopes").innerHTML = [{ key: "all", label: "全部" }, ...GROUPS]
  .map(group => `<button type="button" data-scope="${group.key}">${escapeHtml(group.label)}</button>`).join("");

// Press and hold a masked chip to peek; letting go hides it again.
let holdTimer = null;
let holding = false;
let held = false;

document.querySelector("main").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const data = button.dataset;
  if (data.mode) return setMode(data.mode);
  if (data.scope) return setScope(data.scope);
  if (data.view) return setView(data.view);
  if (data.meaning) {
    stopAll();
    return speaker.speak(LEARNABLE[data.meaning].hint);
  }
  if (data.term) {
    stopAll();
    return speaker.speak(terms.get(data.term).say);
  }
  if (data.mark) {
    const item = byText.get(data.text);
    if (data.mark === "wrong") marks.toggle(item);
    else window.MSP5.flag(item.text, !flagged(item.text), { kind: item.kind, hint: item.hint });
    return paintMarks();
  }
  if ("again" in data) {
    marks.reset();
    paintMarks();
    return scrollTo(0, 0);
  }
  const card = button.closest("[data-group]");
  if (!card) return;
  // A long press was a peek, not a tap.
  if (data.chip && held) return void (held = false);
  activate(card.dataset.group);
  if (data.chip) return tapChip(Number(data.chip));
  if (data.act === "stop") return stopAll();
  if (Object.hasOwn(MODE_LABELS, data.act)) return start(data.act);
  if (!busy()) kind = defaultKind();
  player[data.act]?.();
});

$("learn").addEventListener("change", event => {
  if (!event.target.matches("[data-punct]")) return;
  punctuation = event.target.checked;
  paint();
});

$("mock").addEventListener("click", () => {
  stopAll();
  marks.commit();
  mock = mock ? null : shuffle(shownGroups()[0].items).slice(0, unit.testCount[scope]);
  if (mock) view = "cover";
  renderLearn();
});

$("learn").addEventListener("pointerdown", event => {
  const button = event.target.closest("[data-chip]");
  held = false;
  if (!button || event.button || view === "show") return;
  const spot = `${button.closest("[data-group]").dataset.group}:${button.dataset.chip}`;
  holdTimer = setTimeout(() => {
    holding = held = true;
    peek = spot;
    paint();
  }, 350);
});
function release() {
  clearTimeout(holdTimer);
  if (!holding) return;
  holding = false;
  peek = null;
  paint();
}
addEventListener("pointerup", release);
addEventListener("pointercancel", release);
$("learn").addEventListener("contextmenu", event => {
  if (event.target.closest("[data-chip]")) event.preventDefault();
});

const KEYS = {
  " ": player.toggle,
  r: player.replay,
  ArrowLeft: player.prev,
  ArrowRight: player.next,
  h: () => setView(view === "show" ? "cover" : "show")
};
addEventListener("keydown", event => {
  if (document.body.dataset.mode === "check" || event.metaKey || event.ctrlKey || event.altKey) return;
  // composedPath reaches into shadow dialogs.
  if (event.composedPath()[0].closest?.("input,textarea,select,dialog,[contenteditable]")) return;
  const action = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!action) return;
  event.preventDefault();
  if (!event.repeat) action();
});

// Leaving the page: save the marks first, so the drill and dashboard see them.
$("check").addEventListener("click", event => {
  if (event.target.closest("a")) marks.commit();
});
addEventListener("pagehide", () => { stopAll(); marks.commit(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden") return;
  marks.commit();
  paintMarks();
});
// Flags changed here, by the cloud or in another tab show up here.
tracker.onChange(paintMarks);
addEventListener("storage", paintMarks);
window.speechSynthesis?.addEventListener?.("voiceschanged", checkVoice);

document.title = unit.pageTitle || unit.heading;
$("heading").textContent = shortTitle(unit.heading);
$("heading").title = [unit.heading, unit.subheading].filter(Boolean).join("\n");
showSettings();
checkVoice();
setMode("review");
setScope("all");
