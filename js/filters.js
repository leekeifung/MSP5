// Shared by the dashboard and the revision drill.
import { categoryOf, isFlagged, isMastered, wrongCount } from "./tracker.js";

export function filterRecords(records, { subject = "", state = "", days = "", lesson = "", category = "", q = "" } = {}, now = Date.now()) {
  const fold = value => String(value ?? "").normalize("NFKC").toLowerCase();
  const query = fold(q).trim();
  let since = 0;
  if (days) {
    // "1" means today; "7" means today and the six days before it.
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (Number(days) - 1));
    since = start.getTime();
  }
  return records
    .filter(record =>
      (!subject || record.subject === subject) &&
      (!state ||
        (state === "mastered" && isMastered(record)) ||
        (state === "open" && !isMastered(record)) ||
        (state === "flagged" && isFlagged(record))) &&
      (!lesson || record.lesson === lesson) &&
      (!category || categoryOf(record) === category) &&
      (!query || [record.text, record.hint, record.note, record.lesson, record.answer, record.lastAnswer]
        .some(value => fold(value).includes(query))) &&
      record.updatedAt >= since)
    .sort((a, b) => Number(isFlagged(b)) - Number(isFlagged(a)) ||
      wrongCount(b) - wrongCount(a) || b.updatedAt - a.updatedAt);
}
