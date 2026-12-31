import test from "node:test";
import assert from "node:assert/strict";
import { createTracker, categoryOf } from "../js/tracker.js";
import { filterRecords } from "../js/filters.js";
import { createProfile } from "../js/profile.js";

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
function device(start = 1000) {
  let time = start;
  return createTracker(memoryStorage(), { now: () => ++time });
}
const word = { subject: "english", text: "hide" };

test("notes and categories survive later practice on another device", () => {
  const parent = device(5000);
  const child = device(90000);
  const { id } = parent.wrong(word);
  child.importRecords(parent.all());
  parent.annotate(id, { note: "注意拼法", category: "concept" });
  child.wrong(word);
  child.importRecords(parent.all());
  parent.importRecords(child.all());
  for (const tracker of [parent, child]) {
    assert.deepEqual([tracker.all()[0].note, tracker.all()[0].category], ["注意拼法", "concept"]);
  }
  parent.annotate(id, { note: "" });
  child.importRecords(parent.all());
  assert.equal(child.all()[0].note, "");
});

test("category, lesson and keyword filters", () => {
  assert.equal(categoryOf({ text: "hide | hiding | hid | hidden" }), "word");
  assert.equal(categoryOf({ text: "ice cream" }), "word");
  assert.equal(categoryOf({ text: "故宮是一座很宏偉的皇宮。" }), "sentence");
  const tracker = device();
  const { id } = tracker.wrong({ ...word, lesson: "L1" });
  tracker.wrong({ subject: "chinese", text: "宮殿", lesson: "L2" });
  tracker.annotate(id, { note: "Silent E" });
  const count = filters => filterRecords(tracker.all(), filters).length;
  assert.equal(count({ lesson: "L2" }), 1);
  assert.equal(count({ category: "word" }), 2);
  assert.equal(count({ category: "concept" }), 0);
  assert.equal(count({ q: "silent e" }), 1);
  assert.equal(count({ q: "宮" }), 1);
});

test("the newer student name wins", () => {
  const profile = createProfile(memoryStorage(), { now: () => 100 });
  profile.setName(" Test Name ");
  assert.equal(profile.get().name, "Test Name");
  assert.equal(profile.importProfile({ name: "Old", updatedAt: 50 }), false);
  assert.equal(profile.importProfile({ name: "New", updatedAt: 200 }), true);
  assert.equal(profile.get().name, "New");
});
