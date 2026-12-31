// Drill built only from the student's open mistakes and flags.
import { SUBJECTS } from "../js/config.js";
import { tracker, normalise, MASTER_STREAK } from "../js/tracker.js";
import { filterRecords } from "../js/filters.js";
import { createSpeaker, findVoice } from "../js/tts-engine.js";
import { chineseVoice, foldVariants } from "../js/chinese-logic.js";
import "../js/cloud-sync.js";

const $ = id => document.getElementById(id);
const params = Object.fromEntries(new URLSearchParams(location.search));
let queue = [];
let index = 0;
let answered = false;
let started = false;
let score = 0;

const promptIsVisible = record => record.subject === "maths" || Boolean(record.answer);
const speaker = createSpeaker({ options: () => ({ rate: Number($("rate").value) }) });
const stop = () => speaker.stop();

function voiceFor(record) {
  const chinese = /\p{Script=Han}/u.test(record.text);
  const lang = !chinese ? "en-GB" : record.subject === "putonghua" ? "zh-CN" : $("zhLang").value;
  const find = chinese ? chineseVoice : findVoice;
  return { lang, voice: find(window.speechSynthesis.getVoices(), lang) };
}

// Plays each item, waiting 3 seconds between items.
const play = records =>
  speaker.play(records, { textOf: record => record.text.replaceAll("|", ","), optionsOf: voiceFor });

function show() {
  stop();
  const record = queue[index];
  $("card").hidden = !record;
  if (!record) {
    $("progress").textContent = "";
    $("done").textContent = queue.length
      ? `完成！答對 ${score} / ${queue.length} 題。連續答對 ${MASTER_STREAK} 次便列為已掌握。`
      : "沒有需要重練的題目 🎉";
    return;
  }
  answered = false;
  $("done").textContent = "";
  $("progress").textContent = `第 ${index + 1} / ${queue.length} 題`;
  $("meta").textContent = [SUBJECTS[record.subject], record.lesson, record.hint].filter(Boolean).join(" · ");
  $("question").textContent = promptIsVisible(record) ? record.text : "聽一聽，然後默寫。";
  $("listen").hidden = promptIsVisible(record);
  $("input").value = "";
  $("result").textContent = "";
  $("check").disabled = false;
  $("reveal").disabled = false;
}

// The first queue is taken once; records synced later join the next round.
function load() {
  if (started) return;
  queue = filterRecords(tracker.all(), { ...params, state: params.state || "open" });
  started = queue.length > 0;
  show();
}

function finish(correct, message) {
  const record = queue[index];
  answered = true;
  if (correct) score++;
  tracker.practised(record.id, correct, $("input").value.trim());
  $("result").textContent = message;
  $("check").disabled = true;
  $("reveal").disabled = true;
}

$("form").addEventListener("submit", event => {
  event.preventDefault();
  if (answered || !$("input").value.trim()) return;
  const record = queue[index];
  const expected = record.answer || record.text;
  const correct = normalise(foldVariants($("input").value)) === normalise(foldVariants(expected));
  finish(correct, correct ? "✅ 答對了！" : `❌ 正確答案：${expected}`);
});
$("reveal").addEventListener("click", () => {
  if (!answered) finish(false, `答案：${queue[index].answer || queue[index].text}`);
});
$("next").addEventListener("click", () => { index++; show(); });
$("listen").addEventListener("click", () => play([queue[index]]));
$("playAll").addEventListener("click", () => play(queue.slice(index).filter(r => !promptIsVisible(r))));
$("stop").addEventListener("click", stop);
$("zhLang").value = params.lang === "zh-CN" ? "zh-CN" : "zh-HK";
$("zhLang").addEventListener("change", stop);
addEventListener("pagehide", stop);
tracker.onChange(load);
load();
