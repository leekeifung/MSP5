import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSpeaker, RATES, PAUSE_MS } from "../js/tts-engine.js";
import { passageToSpeechText, normalizePassageText, verbTarget, sentenceTarget, wordTarget } from "../js/dictation-logic.js";

function fake() {
  const spoken = [];
  const queue = new Map();
  let next = 0;
  const speaker = createSpeaker({
    synth: { speak: u => spoken.push(u), cancel() {} },
    Utterance: class { constructor(text) { this.text = text; } },
    timers: {
      setTimeout: (run, ms) => { queue.set(++next, { run, ms }); return next; },
      clearTimeout: id => queue.delete(id)
    }
  });
  // Runs the waiting timers and returns their delays.
  const tick = () => [...queue].map(([id, job]) => { queue.delete(id); job.run(); return job.ms; });
  return { speaker, spoken, tick };
}

test("Play All waits 3 seconds after each item ends", () => {
  const { speaker, spoken, tick } = fake();
  let done = false;
  speaker.play(["a", "b"], { onDone: () => { done = true; } });
  tick();
  assert.deepEqual(tick(), [], "nothing is queued while still speaking");
  spoken[0].onend();
  assert.deepEqual(tick(), [PAUSE_MS]);
  tick();
  assert.deepEqual(spoken.map(u => u.text), ["a", "b"]);
  spoken[1].onend();
  assert.equal(done, true);
});

test("stopping cancels the queue, including late end events", () => {
  const { speaker, spoken, tick } = fake();
  speaker.play(["a", "b"]);
  tick();
  speaker.stop();
  spoken[0].onend();
  assert.deepEqual(tick(), []);
  assert.deepEqual(RATES, [0.2, 0.3, 0.5, 0.6, 0.8, 1]);
});

test("punctuation is read aloud and apostrophes are kept", () => {
  assert.equal(passageToSpeechText("It's here.", true), "It's here , full stop");
  assert.equal(passageToSpeechText("'Yes, you were,'", true),
    "open quotation mark, Yes , comma you were , comma , close quotation mark");
  assert.equal(passageToSpeechText("It's here.", false), "It's here.");
  assert.equal(normalizePassageText("It’s  here…"), "It's here...");
});

test("unit data and record names match the original page", () => {
  const unit = JSON.parse(readFileSync(new URL("../data/units/j5-dec.json", import.meta.url)));
  const html = readFileSync(new URL("../english/MS-5-Dictation-Dec.html", import.meta.url), "utf8");
  assert.deepEqual([unit.verbs.length, unit.passage.length, unit.wordbank.length, unit.questions.length], [8, 41, 12, 24]);
  for (const sentence of unit.passage) assert.ok(html.includes(JSON.stringify(sentence)), sentence);
  assert.equal(verbTarget(unit.verbs[0]), "hide | hiding | hid | hidden (躲藏 / 隱藏)");
  assert.equal(sentenceTarget("x", 0), "第1句：x");
  assert.equal(wordTarget(unit.wordbank[0]), "1. frown (皺眉)");
  for (const q of unit.questions) assert.ok(unit.wordbank.some(w => w.id === q.answerId));
});
