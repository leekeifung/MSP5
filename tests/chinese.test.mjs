import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { chineseSpeechText, normaliseSentence, chineseVoice, unitProblems } from "../js/chinese-logic.js";

const sample = {
  type: "chinese-dictation", subject: "chinese", lesson: "測試課", heading: "測試課",
  words: [{ text: "天氣", hint: "晴或雨" }], sentences: ["今天天氣很好。"]
};

test("Chinese punctuation is read by name only when asked", () => {
  assert.equal(chineseSpeechText("他說：「好。」", true), "他說，冒號，開引號，好，句號，關引號");
  assert.equal(chineseSpeechText("好，走吧！", false), "好，走吧！");
});

test("sentence marking checks punctuation but not its width", () => {
  assert.equal(normaliseSentence("好, 走吧!"), normaliseSentence("好，走吧！"));
  assert.equal(normaliseSentence("“好”"), normaliseSentence("「好」"));
  assert.notEqual(normaliseSentence("好走吧"), normaliseSentence("好，走吧！"));
});

test("Cantonese voice lookup accepts zh_HK and yue labels", () => {
  assert.equal(chineseVoice([{ lang: "zh-CN" }, { lang: "zh_HK" }], "zh-HK").lang, "zh_HK");
  assert.equal(chineseVoice([{ lang: "yue-HK" }], "zh-HK").lang, "yue-HK");
  assert.equal(chineseVoice([{ lang: "zh-CN" }], "zh-HK"), undefined);
});

test("unit problems are reported", () => {
  assert.deepEqual(unitProblems(sample), []);
  assert.ok(unitProblems({ ...sample, words: [], sentences: [] }).includes("no words or sentences"));
  assert.ok(unitProblems({ ...sample, words: [{ text: "天氣", hint: "天氣好" }] }).length);
  assert.ok(unitProblems({ ...sample, sentences: ["好。", "好。"] }).length);
});

test("every Chinese unit file is valid", () => {
  const folder = new URL("../data/units/", import.meta.url);
  for (const name of readdirSync(folder)) {
    const unit = JSON.parse(readFileSync(new URL(name, folder)));
    if (unit.type === "chinese-dictation") assert.deepEqual(unitProblems(unit), [], name);
  }
});
