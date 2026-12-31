import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createPlayer, createMarkSheet } from "../js/chinese-player.js";
import { focusParts, shortTitle, chineseSpeechText, circled, hanCount, tapAction } from "../js/chinese-logic.js";
import { createSpeaker } from "../js/tts-engine.js";

const items = [{ text: "一" }, { text: "二" }, { text: "三" }];

// A speech synthesis and a clock that only move when the test says so.
function rig({ times = 1 } = {}) {
  const spoken = [];
  const timers = new Map();
  let id = 0;
  const clock = {
    // The engine's short cancel()-to-speak delay runs at once; writing pauses wait for tick().
    setTimeout: (run, ms) => {
      if (ms < 1000) return run(), 0;
      timers.set(++id, { run, ms });
      return id;
    },
    clearTimeout: key => timers.delete(key)
  };
  const speaker = createSpeaker({
    synth: { speak: utterance => spoken.push(utterance), cancel() {}, resume() {}, pause() {} },
    Utterance: class { constructor(text) { this.text = text; } },
    timers: clock
  });
  const read = [];
  const player = createPlayer({
    speaker,
    textOf: item => item.text,
    pauseMs: () => 5000,
    times: () => times,
    onRead: item => read.push(item.text)
  });
  player.load(items);
  return {
    player, spoken, read, timers,
    end: () => spoken.at(-1).onend(),
    tick() {
      const [key, timer] = [...timers][0];
      timers.delete(key);
      timer.run();
    }
  };
}

test("the pause starts only after speech ends, then the next item is read", () => {
  const { player, spoken, read, timers, end, tick } = rig();
  assert.equal(player.state().status, "idle");
  player.toggle();
  assert.equal(player.state().status, "speaking");
  assert.equal(timers.size, 0);
  end();
  assert.equal(player.state().status, "waiting");
  assert.deepEqual(player.state().wait, { ms: 5000, repeat: false });
  assert.deepEqual([...timers.values()].map(timer => timer.ms), [5000]);
  assert.deepEqual(read, ["一"]);
  tick();
  assert.equal(spoken.at(-1).text, "二");
  assert.equal(player.state().index, 1);
});

test("pausing clears the timer, resumes at the next item and ignores late callbacks", () => {
  const { player, spoken, timers, end } = rig();
  player.toggle();
  end();
  player.toggle();
  assert.equal(player.state().status, "paused");
  assert.equal(timers.size, 0);
  player.toggle();
  assert.equal(spoken.at(-1).text, "二");
  const stale = spoken.at(-1);
  player.stop();
  stale.onend();
  assert.equal(player.state().status, "idle");
  assert.equal(timers.size, 0);
});

test("reading twice repeats before moving on", () => {
  const { player, spoken, read, end, tick } = rig({ times: 2 });
  player.toggle();
  end();
  assert.equal(player.state().wait.repeat, true);
  assert.deepEqual(read, []);
  tick();
  assert.equal(player.state().turn, 2);
  end();
  assert.equal(player.state().wait.repeat, false);
  assert.deepEqual(spoken.map(utterance => utterance.text), ["一", "一"]);
});

test("replay alone reads one item; picking from the list carries on", () => {
  const { player, timers, end } = rig();
  player.replay();
  end();
  assert.equal(player.state().status, "done");
  assert.equal(timers.size, 0);
  player.jump(1);
  end();
  assert.equal(player.state().status, "waiting");
  assert.equal(player.state().index, 1);
});

test("寫錯 can be undone until saved, and is saved once", () => {
  const saved = [];
  const marks = createMarkSheet(item => saved.push(item.text));
  marks.toggle(items[0]);
  marks.toggle(items[1]);
  marks.toggle(items[1]);
  marks.commit();
  marks.toggle(items[0]);
  marks.commit();
  assert.deepEqual(saved, ["一"]);
  assert.equal(marks.count(), 1);
  marks.reset();
  marks.toggle(items[0]);
  marks.commit();
  assert.deepEqual(saved, ["一", "一"]);
});

test("the masks show, hint or cover the text", () => {
  const item = { text: "秦始皇陵", focus: ["陵"] };
  const shown = parts => parts.map(part => part.text).join("");
  assert.equal(shown(focusParts(item, "show")), "秦始皇陵");
  assert.equal(shown(focusParts(item, "hint")), "□□□陵");
  assert.equal(shown(focusParts({ text: "天氣" }, "hint")), "天□");
  assert.deepEqual(focusParts(item, "cover"), []);
  assert.equal(shown(focusParts(item, "cover", true)), "秦始皇陵");
});

test("the header uses the lesson name only", () => {
  assert.equal(shortTitle("《十四、秦兵馬俑》＋成語單元五"), "《秦兵馬俑》");
  assert.equal(shortTitle("默書"), "默書");
});

test("朗讀標點 names every mark and can be switched off", () => {
  assert.equal(chineseSpeechText("呈「品」字形排列，", true), "呈，開引號，品，關引號，字形排列，逗號");
  assert.equal(chineseSpeechText("陶俑、陶馬。", true), "陶俑，頓號，陶馬，句號");
  assert.equal(chineseSpeechText("呈「品」字形排列，", false), "呈「品」字形排列，");
});

test("masked chunks are numbered, and jumping never reveals them", () => {
  assert.deepEqual([1, 12, 20, 21, 27, 35, 36, 50].map(circled), [..."①⑫⑳㉑㉗㉟㊱㊿"]);
  assert.equal(hanCount("呈「品」字形排列，"), 6);
  assert.equal(tapAction({ view: "show", heard: true }), "read");
  for (const view of ["cover", "hint"]) {
    assert.equal(tapAction({ view, heard: false }), "read");
    assert.equal(tapAction({ view, heard: true }), "peek");
  }
});

test("picking a chunk reads only it, but keeps a running dictation going", () => {
  const { player, spoken, timers, end } = rig();
  player.pick(2);
  assert.equal(spoken.at(-1).text, "三");
  end();
  assert.equal(player.state().status, "done");
  assert.equal(timers.size, 0);
  player.jump(0);
  end();
  assert.equal(timers.size, 1);
  player.pick(1);
  assert.equal(timers.size, 0, "the old pause is cancelled");
  assert.equal(spoken.at(-1).text, "二");
  end();
  assert.equal(player.state().status, "waiting");
  assert.equal(timers.size, 1);
});

test("the page has no countdown, player dock or floating button", () => {
  const read = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const page = ["app/chinese-dictation.html", "app/chinese-dictation.js", "css/chinese.css", "js/chinese-player.js"]
    .map(read).join("\n");
  assert.doesNotMatch(page, /countdown|⏳|秒後|setInterval|class="dock|data-msp5-slot/i);
  assert.match(read("app/chinese-dictation.html"), /<body[^>]* data-msp5-no-button>/);
});
