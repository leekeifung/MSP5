import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { unitProblems, maskSegments, repeatEach, foldVariants, PAUSE_SECONDS } from "../js/chinese-logic.js";
import { createSpeaker, PAUSE_MS } from "../js/tts-engine.js";
import { categoryOf, recordId } from "../js/tracker.js";

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const unit = read("data/units/chi-2027-01-05-terracotta.json");
const chunks = unit.paragraphs.flatMap(paragraph => paragraph.chunks);

// The passage exactly as supplied for this dictation.
const PASSAGE = [
  "兵馬俑規模宏大。已發掘三個俑坑，深約五米，呈「品」字形排列，總面積達二萬多平方米，相當於四十八個籃球場。根據陶俑、陶馬排列密度推算，坑內陶質兵馬數目眾多，約七千多件。在三個俑坑中，一號坑最寬闊，面積比另外兩個俑坑加起來還要大。現在一號坑上面已蓋起了一座巨大拱形大廳，成了秦始皇兵馬俑博物館。",
  "兵馬俑不僅規模宏大，而且類型眾多，個性鮮明。騎兵俑上身穿着短甲，下身穿緊口褲，右手執繮繩，左手持弓箭，隨時準備上陣衝殺。車兵俑則分為御手和軍士，御手居中而立，駕着戰車，軍士分列在戰車兩側，保護着御手。弓箭手個個張弓搭箭，或立或跪，隨時準備放箭。將軍俑身材高大，頭戴帽子，身穿鎧甲，手握寶劍，昂首挺胸，站在隊伍前面，像是在指揮身後士兵。武士俑體格健壯，身上穿着戰袍，套着鎧甲，腳上穿着靴。他們神情莊嚴肅穆，像有生命一般，隨時準備上陣殺敵。馬俑與真馬一般大小，頭較寬，脖頸短。一匹匹形體健壯，肌肉豐滿，張大着口，呈嘶鳴狀，尾巴微微翹起，撒開四蹄，像一條氣勢逼人巨龍，騰空而起。",
  "縱使兵馬俑數量眾多，工匠的手工也絕不馬虎。兵馬俑的神態各異，有的神態莊重，有的緊握雙拳，惟妙惟肖地重現了當時秦軍百萬雄兵陣形，每一件都是極為精美藝術珍品。由此可見，工匠技藝超羣，令人佩服。"
];

test("秦兵馬俑 unit is complete and valid", () => {
  assert.deepEqual(unitProblems(unit), []);
  assert.deepEqual([unit.words.length, unit.idioms.length, unit.paragraphs.length], [16, 8, 3]);
  assert.deepEqual(unit.testCount, { words: 7, idioms: 3 });
  for (const item of [...unit.words, ...unit.idioms, ...unit.glossary]) assert.ok(item.hint, item.text);
  for (const { text } of chunks) {
    const length = text.match(/\p{Script=Han}/gu).length;
    assert.ok(length >= 6 && length <= 18, `${text} (${length})`);
  }
  assert.equal(new Set(chunks.map(chunk => recordId("chinese", chunk.text))).size, chunks.length);
});

test("chunks join back into the supplied paragraphs", () => {
  assert.deepEqual(unit.paragraphs.map(p => p.chunks.map(chunk => chunk.text).join("")), PASSAGE);
});

test("the hub links to the unit", () => {
  const chinese = read("data/catalog.json").subjects.find(subject => subject.id === "t-chi");
  const [link] = chinese.groups[0].links;
  assert.equal(link.title, "5 Jan 2027 — 《十四、秦兵馬俑》＋成語單元五");
  assert.equal(link.href, "app/chinese-dictation.html?unit=chi-2027-01-05-terracotta");
  assert.ok(existsSync(new URL("../app/chinese-dictation.html", import.meta.url)));
});

test("chunk playback waits the chosen time after each reading, 3 s by default", () => {
  assert.equal(PAUSE_SECONDS[0] * 1000, PAUSE_MS);
  for (const [options, expected] of [[{}, 3000], [{ pauseMs: () => 8000 }, 8000]]) {
    const spoken = [];
    let jobs = [];
    const speaker = createSpeaker({
      synth: { speak: u => spoken.push(u), cancel() {} },
      Utterance: class { constructor(text) { this.text = text; } },
      timers: { setTimeout: (run, ms) => jobs.push({ run, ms }), clearTimeout() {} }
    });
    const tick = () => jobs.splice(0).map(job => (job.run(), job.ms));
    speaker.play(repeatEach(["甲", "乙"], 2), options);
    tick();
    assert.deepEqual(tick(), [], "no timer before onend");
    spoken[0].onend();
    assert.deepEqual(tick(), [expected]);
    tick();
    assert.deepEqual(spoken.map(u => u.text), ["甲", "甲"]);
    speaker.stop();
    spoken[1].onend();
    assert.deepEqual(tick(), [], "a stale onend starts nothing");
  }
});

test("masking, variants and categories", () => {
  const shown = mode => maskSegments("兵馬俑規模宏大。", ["宏大"], mode).map(part => part.text).join("");
  assert.equal(shown("show"), "兵馬俑規模宏大。");
  assert.equal(shown("hint"), "□□□□□宏大。");
  assert.equal(shown("cover"), "□□□□□□□。");
  assert.equal(foldVariants("技藝超群"), foldVariants("技藝超羣"));
  assert.equal(categoryOf({ text: "惴惴不安", kind: "成語" }), "idiom");
  assert.equal(categoryOf({ text: "下身穿緊口褲，", kind: "句子" }), "sentence");
  assert.equal(categoryOf({ text: "惴惴不安", kind: "成語", category: "word" }), "word");
});
