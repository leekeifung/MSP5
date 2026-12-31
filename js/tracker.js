// Local-first record of wrong answers and 不認識 / 不明白 flags.
// Every field merges by "largest wins", so devices can sync in any order without losing data.
import { STUDENT_KEY } from "./config.js";

const TIMES = ["lastWrongAt", "flaggedAt", "unflaggedAt", "masteredAt", "reopenedAt", "deletedAt", "noteAt", "categoryAt"];
const INFO = ["subject", "lesson", "text", "answer", "hint", "kind", "lastAnswer", "streak"];
// Fields edited by the parent. Each follows its own edit time, so later practice cannot undo it.
const EDITS = { note: "noteAt", category: "categoryAt" };
export const MASTER_STREAK = 2;
export const CATEGORIES = { word: "字詞", idiom: "成語", sentence: "句子", concept: "概念" };
const KIND_CATEGORY = { "詞語": "word", "成語": "idiom", "句子": "sentence" };

// Uses the parent's choice, then the kind set by the lesson; otherwise guesses from the length.
export function categoryOf(record) {
  if (record.category) return record.category;
  if (Object.hasOwn(KIND_CATEGORY, record.kind)) return KIND_CATEGORY[record.kind];
  const text = String(record.text ?? "").trim();
  const han = text.match(/\p{Script=Han}/gu)?.length || 0;
  return (han ? han <= 6 : text.split(/[\s|]+/).length <= 4) ? "word" : "sentence";
}

export function normalise(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/(\p{Script=Han}) (?=\p{Script=Han})/gu, "$1")
    .trim();
}

// FNV-1a, two seeds: a short, stable, Firestore-safe document id.
export function recordId(subject, text) {
  const source = `${subject}|${normalise(text) || String(text).trim()}`;
  return [0x811c9dc5, 0x01000193].map(seed => {
    let hash = seed;
    for (const char of source) hash = Math.imul(hash ^ char.codePointAt(0), 0x01000193) >>> 0;
    return hash.toString(16).padStart(8, "0");
  }).join("");
}

export function merge(a, b) {
  if (!a) return b;
  if (!b) return a;
  const newer = (a.updatedAt || 0) > (b.updatedAt || 0) ||
    ((a.updatedAt || 0) === (b.updatedAt || 0) && JSON.stringify(a) >= JSON.stringify(b));
  const [first, second] = newer ? [a, b] : [b, a];
  const result = { ...second, ...first, counts: { ...a.counts } };
  for (const [key, count] of Object.entries(b.counts || {})) {
    result.counts[key] = Math.max(result.counts[key] || 0, count);
  }
  for (const key of TIMES) result[key] = Math.max(a[key] || 0, b[key] || 0);
  for (const [field, time] of Object.entries(EDITS)) {
    const source = (second[time] || 0) > (first[time] || 0) ? second : first;
    if (source[time]) result[field] = source[field];
  }
  result.createdAt = Math.min(a.createdAt, b.createdAt);
  result.updatedAt = Math.max(a.updatedAt || 0, b.updatedAt || 0);
  return result;
}

export const wrongCount = record => Object.values(record.counts || {}).reduce((sum, n) => sum + n, 0);
export const isFlagged = record => (record.flaggedAt || 0) > (record.unflaggedAt || 0);
export const isDeleted = record =>
  (record.deletedAt || 0) > Math.max(record.lastWrongAt || 0, record.flaggedAt || 0);
export const isMastered = record =>
  (record.masteredAt || 0) >= Math.max(record.lastWrongAt || 0, record.flaggedAt || 0, record.reopenedAt || 0, 1);

export function createTracker(storage, { now = () => Date.now(), studentKey = STUDENT_KEY } = {}) {
  const KEY = `msp5:${studentKey}:v1`;
  const listeners = new Set();
  let memory = null;

  function read() {
    try {
      const data = JSON.parse(storage.getItem(KEY));
      if (data?.records) return data;
    } catch { /* unreadable or unavailable storage: fall back to memory */ }
    return memory ||= { deviceId: Math.random().toString(36).slice(2, 10), records: {}, seen: {} };
  }

  function write(data, ids) {
    memory = data;
    try {
      storage.setItem(KEY, JSON.stringify(data));
    } catch { /* quota or private mode: kept in memory for this page */ }
    if (ids?.length) listeners.forEach(listener => listener(ids));
  }

  function ensure(data, entry) {
    const id = entry.id || recordId(entry.subject, entry.text);
    const record = data.records[id] ||= {
      id, subject: entry.subject, lesson: "", text: String(entry.text).slice(0, 1000),
      answer: "", hint: "", kind: "", lastAnswer: "", streak: 0,
      ...Object.fromEntries(TIMES.map(key => [key, 0])), counts: {}, createdAt: entry.at || now(), updatedAt: 0
    };
    for (const key of INFO) {
      if (entry[key] !== undefined && entry[key] !== "") record[key] = entry[key];
    }
    return record;
  }

  // Applies one change to one record and saves it.
  function change(entry, apply) {
    const data = read();
    const record = ensure(data, entry);
    apply(record, data);
    record.updatedAt = Math.max(record.updatedAt + 1, now());
    write(data, [record.id]);
    return record;
  }

  function addWrong(record, data, source, amount, at) {
    const counter = `${data.deviceId}|${source}`;
    record.counts[counter] = (record.counts[counter] || 0) + amount;
    record.lastWrongAt = Math.max(record.lastWrongAt || 0, at);
    record.streak = 0;
  }

  function master(record) {
    record.masteredAt = Math.max(now(), record.lastWrongAt || 0, record.flaggedAt || 0, record.reopenedAt || 0);
    record.unflaggedAt = Math.max(now(), record.flaggedAt || 0);
  }

  const find = id => read().records[id];

  return {
    all: () => Object.values(read().records).filter(record => !isDeleted(record)),
    raw: () => read().records,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    wrong(entry, source = "direct") {
      return change(entry, (record, data) => addWrong(record, data, source, 1, now()));
    },

    flag(entry, on = true) {
      return change(entry, record => {
        const [set, other] = on ? ["flaggedAt", "unflaggedAt"] : ["unflaggedAt", "flaggedAt"];
        record[set] = Math.max(now(), (record[other] || 0) + 1);
      });
    },

    // Result of one revision question.
    practised(id, correct, answer = "") {
      const current = find(id);
      if (!current) return null;
      return change(current, (record, data) => {
        if (!correct) {
          addWrong(record, data, "practice", 1, Math.max(now(), (record.masteredAt || 0) + 1));
          record.lastAnswer = answer;
          return;
        }
        record.streak = (record.streak || 0) + 1;
        if (record.streak >= MASTER_STREAK) master(record);
      });
    },

    setMastered(id, on) {
      const current = find(id);
      if (!current) return null;
      return change(current, record => {
        if (on) return master(record);
        record.reopenedAt = Math.max(now(), (record.masteredAt || 0) + 1);
        record.streak = 0;
      });
    },

    // Saves a parent note or category. An empty string clears the value.
    annotate(id, edits) {
      const current = find(id);
      if (!current) return null;
      return change(current, record => {
        for (const [field, time] of Object.entries(EDITS)) {
          if (edits[field] === undefined) continue;
          record[field] = String(edits[field]).slice(0, 1000);
          record[time] = Math.max(now(), (record[time] || 0) + 1);
        }
      });
    },

    remove(id) {
      const current = find(id);
      if (!current) return null;
      return change(current, record => {
        record.deletedAt = Math.max(now(), record.lastWrongAt || 0, record.flaggedAt || 0) + 1;
      });
    },

    // Mirrors a record that an existing app keeps itself. Safe to call repeatedly:
    // only differences from what this device saw last time are applied.
    observe(source, entry) {
      const data = read();
      const id = recordId(entry.subject, entry.text);
      const seenKey = `${source}|${id}`;
      const before = data.seen[seenKey] || { count: 0, flagged: false, mastered: false };
      // count null: the app cannot tell this time (e.g. a blank answer), so keep the last one.
      const next = { count: entry.count === null ? before.count : entry.count || 0, flagged: !!entry.flagged, mastered: !!entry.mastered };
      if (before.count === next.count && before.flagged === next.flagged && before.mastered === next.mastered) return;
      data.seen[seenKey] = next;

      // A lower count means the app's records were reset, so the new count is all new.
      const added = next.count < before.count ? next.count : next.count - before.count;
      const newFlag = next.flagged && !before.flagged;
      if (!data.records[id] && !added && !newFlag) return write(data);

      const at = entry.at || now();
      const record = ensure(data, entry);
      if (added) addWrong(record, data, source, added, at);
      if (newFlag) record.flaggedAt = Math.max(record.flaggedAt || 0, at);
      if (!next.flagged && before.flagged) record.unflaggedAt = Math.max(now(), record.flaggedAt || 0);
      if (next.mastered && !before.mastered) master(record);
      record.updatedAt = Math.max(record.updatedAt + 1, at);
      write(data, [record.id]);
    },

    // Merges records from the cloud or a backup file.
    importRecords(records) {
      const data = read();
      const changed = [];
      for (const incoming of records) {
        if (!incoming?.id || !incoming.text || !incoming.subject) continue;
        const merged = merge(data.records[incoming.id], incoming);
        if (JSON.stringify(merged) !== JSON.stringify(data.records[incoming.id])) {
          data.records[incoming.id] = merged;
          changed.push(incoming.id);
        }
      }
      if (changed.length) write(data, changed);
      return changed.length;
    }
  };
}

export function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem() {} };
  }
}

export const tracker = typeof window === "undefined" ? null : createTracker(browserStorage());

