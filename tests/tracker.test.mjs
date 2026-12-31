import test from "node:test";
import assert from "node:assert/strict";
import { createTracker, merge, normalise, wrongCount, isFlagged, isMastered } from "../js/tracker.js";
import { recordMap, profileList, j5Items } from "../js/adapters.js";
import { filterRecords } from "../js/filters.js";
import { toCsv } from "../js/export-csv.js";

function device(start = 1000) {
  const values = new Map();
  let time = start;
  return createTracker(
    { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    { now: () => ++time }
  );
}
const word = { subject: "english", text: "hide" };

test("wrong answers are counted once per event and merge across devices", () => {
  const ipad = device();
  const pc = device(5000);
  ipad.wrong(word);
  ipad.wrong(word);
  pc.wrong(word);
  pc.importRecords(ipad.all());
  ipad.importRecords(pc.all());
  assert.equal(wrongCount(ipad.all()[0]), 3);
  assert.equal(wrongCount(pc.all()[0]), 3);
  assert.equal(pc.importRecords(ipad.all()), 0, "repeating a sync changes nothing");
});

test("merge does not depend on order", () => {
  const a = device().wrong(word);
  const b = device(5000).flag(word);
  assert.deepEqual(merge(a, b), merge(b, a));
});

test("two correct answers master a word; a later mistake reopens it", () => {
  const tracker = device();
  const { id } = tracker.wrong(word);
  tracker.practised(id, true);
  assert.equal(isMastered(tracker.all()[0]), false);
  tracker.practised(id, true);
  assert.equal(isMastered(tracker.all()[0]), true);
  tracker.practised(id, false, "hid");
  assert.equal(isMastered(tracker.all()[0]), false);
});

test("flag, unflag, reopen and delete", () => {
  const tracker = device();
  const { id } = tracker.flag(word);
  assert.equal(isFlagged(tracker.all()[0]), true);
  tracker.flag(word, false);
  assert.equal(isFlagged(tracker.all()[0]), false);
  tracker.setMastered(id, true);
  assert.equal(isMastered(tracker.all()[0]), true);
  tracker.setMastered(id, false);
  assert.equal(isMastered(tracker.all()[0]), false);
  tracker.remove(id);
  assert.equal(tracker.all().length, 0);
});

test("observing an app's records repeatedly does not double count or undo the dashboard", () => {
  const tracker = device();
  const entry = { ...word, count: 2, flagged: true };
  tracker.observe("page", entry);
  tracker.observe("page", entry);
  assert.equal(wrongCount(tracker.all()[0]), 2);
  tracker.flag(word, false);
  tracker.observe("page", entry);
  assert.equal(isFlagged(tracker.all()[0]), false);
  tracker.observe("page", { ...entry, count: 3 });
  assert.equal(wrongCount(tracker.all()[0]), 3);
});

test("normalise ignores punctuation but keeps English word breaks", () => {
  assert.equal(normalise("故宮， 北京。"), "故宮北京");
  assert.equal(normalise("hide | hiding"), normalise("Hide, hiding"));
  assert.notEqual(normalise("ice cream"), normalise("icecream"));
});

test("adapters read each app format and skip blank answers", () => {
  const [a] = recordMap({ records: { k: { content: "煙斗", issueCount: 3, reasons: { "未作答": 1 }, active: true } } });
  assert.equal(a.count, 2);
  const [b] = profileList({ currentId: "p", profiles: [{ id: "p", records: [{ text: "宮殿", auto: false, wrongCount: 0, status: "pending" }] }] });
  assert.equal(b.flagged, true);
  const [c, d] = j5Items({ items: {
    x: { target: "1. frown (皺眉)", wrongCount: 1, lastInput: "pout" },
    y: { target: "第2句：from here", wrongCount: 1, lastInput: "(空白)" }
  } });
  assert.deepEqual([c.text, c.hint, c.count], ["frown", "皺眉", 1]);
  assert.deepEqual([d.text, d.count], ["from here", null]);
  const [empty, partly] = j5Items({ items: {
    x: { target: "hide | hiding", wrongCount: 1, lastInput: 'base: "(空白)", ing: "(空白)"' },
    y: { target: "hit | hitting", wrongCount: 1, lastInput: 'base: "(空白)", ing: "hiting"' }
  } });
  assert.deepEqual([empty.count, partly.count], [null, 1]);
  const tracker = device();
  for (const count of [2, null, 3]) tracker.observe("j5", { ...word, count });
  assert.equal(wrongCount(tracker.all()[0]), 3);
});

test("filters by subject, status and date", () => {
  const now = new Date(2026, 11, 31, 12).getTime();
  const records = [
    { subject: "english", updatedAt: now, counts: {} },
    { subject: "chinese", updatedAt: now - 10 * 86400000, counts: {}, masteredAt: 5 }
  ];
  assert.equal(filterRecords(records, { subject: "english" }, now).length, 1);
  assert.equal(filterRecords(records, { state: "mastered" }, now).length, 1);
  assert.equal(filterRecords(records, { days: "7" }, now).length, 1);
  assert.equal(filterRecords(records, {}, now).length, 2);
});

test("CSV export keeps Chinese, quotes text and defuses formulas", () => {
  const tracker = device();
  tracker.wrong({ subject: "chinese", text: "宮殿,\"故宮\"", lastAnswer: "=1+1" });
  const csv = toCsv(tracker.all());
  assert.ok(csv.startsWith("\uFEFF\"科目\""));
  assert.ok(csv.includes('"宮殿,""故宮"""'));
  assert.ok(csv.includes(`"'=1+1"`));
  assert.equal(csv.split("\r\n").length, 2);
});
