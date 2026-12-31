// Turns the dashboard's filtered records into a spreadsheet for parents and teachers.
import { SUBJECTS } from "./config.js";
import { CATEGORIES, categoryOf, isFlagged, isMastered, wrongCount } from "./tracker.js";

const HEADER = ["科目", "課題", "字詞 / 句子 / 概念", "提示", "上次作答", "答案", "錯誤次數", "不認識", "已掌握", "最後更新", "分類", "家長備註"];

function cell(value) {
  let text = String(value ?? "");
  // Stops a spreadsheet from running typed text as a formula.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

// The leading BOM lets Excel read the Chinese text as UTF-8.
export function toCsv(records) {
  const rows = records.map(record => [
    SUBJECTS[record.subject] || record.subject,
    record.lesson,
    record.text,
    record.hint,
    record.lastAnswer,
    record.answer,
    wrongCount(record),
    isFlagged(record) ? "是" : "",
    isMastered(record) ? "是" : "",
    new Date(record.updatedAt).toLocaleDateString("zh-HK"),
    CATEGORIES[categoryOf(record)],
    record.note
  ]);
  return `\uFEFF${[HEADER, ...rows].map(row => row.map(cell).join(",")).join("\r\n")}`;
}
