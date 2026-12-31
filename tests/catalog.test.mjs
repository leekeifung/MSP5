import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_VISIBLE, unitsOf, visibleLimit, latestDate, subjectView, highlightParts } from "../js/catalog-logic.js";

const { subjects } = JSON.parse(readFileSync(new URL("../data/catalog.json", import.meta.url)));
const chinese = subjects.find(subject => subject.id === "t-chi");
const sample = (count, extra = {}) => ({
  zh: "科", en: "Test",
  groups: [{ title: "G", links: Array.from({ length: count }, (_, i) => ({ title: `U${i + 1}` })) }],
  ...extra
});
const titles = view => view.units.map(unit => unit.link.title);

test("every subject starts collapsed and partial", () => {
  for (const subject of subjects) {
    const view = subjectView(subject);
    assert.equal(view.open, false, subject.id);
    assert.ok(view.units.length <= visibleLimit(subject), subject.id);
  }
});

test("show more reveals the rest and collapses again", () => {
  const subject = sample(7);
  const partial = subjectView(subject, { open: true });
  assert.deepEqual(titles(partial), ["U1", "U2", "U3"]);
  assert.equal(partial.toggle, "顯示其餘 4 個單元 ▼");
  const full = subjectView(subject, { open: true, showAll: true });
  assert.equal(full.units.length, 7);
  assert.equal(full.toggle, "收起較舊單元 ▲");
});

test("no show-more button when everything already fits", () => {
  for (const count of [0, 1, 3]) assert.equal(subjectView(sample(count)).toggle, "", String(count));
});

test("initialVisible overrides the default; bad values fall back", () => {
  assert.equal(subjectView(sample(7, { initialVisible: 4 })).units.length, 4);
  for (const initialVisible of [0, -1, 2.5, "4", null]) {
    assert.equal(visibleLimit({ initialVisible }), DEFAULT_VISIBLE, String(initialVisible));
  }
});

test("dated units come first, newest at the top; others keep their order", () => {
  const subject = { groups: [
    { title: "A", links: [{ title: "old" }, { title: "d1", date: "2026-09-29" }] },
    { title: "B", links: [{ title: "d2", date: "2027-01-05" }, { title: "last" }] }
  ] };
  assert.deepEqual(unitsOf(subject).map(unit => unit.link.title), ["d2", "d1", "old", "last"]);
});

test("the 5 Jan 2027 dictation tops Chinese and is the latest overall", () => {
  assert.match(titles(subjectView(chinese))[0], /^5 Jan 2027 — 《十四、秦兵馬俑》/);
  assert.equal(latestDate(subjects), "2027-01-05");
});

test("search opens matching subjects, reaches hidden units and clears to collapsed", () => {
  const found = subjectView(sample(12), { query: " u12 " });
  assert.deepEqual([found.open, found.match, titles(found), found.toggle], [true, true, ["U12"], ""]);
  assert.equal(subjectView(sample(5), { query: "test" }).units.length, 5, "subject name shows all its units");
  const none = subjectView(sample(5), { query: "zzz" });
  assert.deepEqual([none.open, none.match], [false, false]);
  assert.equal(subjectView(sample(5), { query: "" }).open, false);
});

test("search hits are split out for highlighting", () => {
  assert.deepEqual(highlightParts("Verb verb", "VERB"),
    [{ text: "Verb", hit: true }, { text: " ", hit: false }, { text: "verb", hit: true }]);
  assert.deepEqual(highlightParts("默書", ""), [{ text: "默書", hit: false }]);
});
