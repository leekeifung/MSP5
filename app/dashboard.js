import { SUBJECTS } from "../js/config.js";
import { tracker, CATEGORIES, categoryOf, isFlagged, isMastered, wrongCount } from "../js/tracker.js";
import { filterRecords } from "../js/filters.js";
import { toCsv } from "../js/export-csv.js";
import { profile } from "../js/profile.js";
import { configured, onStatus, signIn, signOut } from "../js/cloud-sync.js";

const $ = id => document.getElementById(id);
const el = (tag, className = "", text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

for (const [value, label] of Object.entries(SUBJECTS)) {
  $("subject").add(new Option(label, value));
  $("addSubject").add(new Option(label, value));
}

for (const [value, label] of Object.entries(CATEGORIES)) {
  $("category").add(new Option(label, value));
  $("addCategory").add(new Option(label, value));
}

const FILTERS = ["subject", "lesson", "category", "state", "days", "q"];
const filters = () => Object.fromEntries(FILTERS.map(id => [id, $(id).value]));

function action(label, handler) {
  const button = el("button", "btn", label);
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

function row(record) {
  const item = el("li", "panel");
  const meta = [
    SUBJECTS[record.subject] || record.subject,
    record.lesson,
    `錯 ${wrongCount(record)} 次`,
    new Date(record.updatedAt).toLocaleDateString("zh-HK")
  ].filter(Boolean).join(" · ");
  const badges = `${isFlagged(record) ? "🤔 不認識 " : ""}${isMastered(record) ? "✅ 已掌握" : ""}`;
  const buttons = el("div", "row");
  const category = el("select");
  category.setAttribute("aria-label", "分類");
  for (const [value, label] of Object.entries(CATEGORIES)) category.add(new Option(label, value));
  category.value = categoryOf(record);
  category.addEventListener("change", () => tracker.annotate(record.id, { category: category.value }));
  buttons.append(
    category,
    action("📝 備註", () => {
      const note = prompt(`「${record.text}」的家長備註：`, record.note || "");
      if (note !== null) tracker.annotate(record.id, { note: note.trim() });
    }),
    action(isFlagged(record) ? "取消不認識" : "🤔 標記不認識", () => tracker.flag(record, !isFlagged(record))),
    action(isMastered(record) ? "重新溫習" : "✅ 已掌握", () => tracker.setMastered(record.id, !isMastered(record))),
    action("刪除", () => { if (confirm(`刪除「${record.text}」？`)) tracker.remove(record.id); })
  );
  item.append(el("strong", "", record.text), el("div", "muted", meta));
  if (record.hint) item.append(el("div", "", record.hint));
  if (record.lastAnswer) item.append(el("div", "muted", `上次作答：${record.lastAnswer}`));
  if (record.answer) item.append(el("div", "muted", `答案：${record.answer}`));
  if (record.note) item.append(el("div", "", `📝 ${record.note}`));
  if (badges) item.append(el("div", "", badges));
  item.append(buttons);
  return item;
}

// Lists only the lessons that have records for the chosen subject.
function listLessons(records) {
  const select = $("lesson");
  const chosen = select.value;
  const subject = $("subject").value;
  const lessons = [...new Set(records.filter(r => !subject || r.subject === subject).map(r => r.lesson))]
    .filter(Boolean).sort();
  select.replaceChildren(new Option("全部", ""), ...lessons.map(lesson => new Option(lesson, lesson)));
  select.value = lessons.includes(chosen) ? chosen : "";
}

function render() {
  const all = tracker.all();
  listLessons(all);
  const shown = filterRecords(all, filters());
  $("summary").textContent =
    `顯示 ${shown.length} 項 · 待溫習 ${all.filter(r => !isMastered(r)).length} · 共 ${all.length}`;
  $("list").replaceChildren(...shown.map(row));
  if (!shown.length) $("list").append(el("li", "muted", "沒有符合條件的紀錄。"));
  const query = new URLSearchParams(filters());
  query.set("state", $("state").value === "flagged" ? "flagged" : "open");
  $("practise").href = `practice.html?${query}`;
}

FILTERS.forEach(id => $(id).addEventListener(id === "q" ? "input" : "change", render));

const showStudent = () => { $("student").textContent = `學生：Primary 5 ${profile.get().name || "Carl"}`; };
profile.onChange(showStudent);
addEventListener("storage", showStudent);
$("rename").addEventListener("click", () => {
  const name = prompt("學生姓名（只儲存在本機及家庭雲端帳戶）：", profile.get().name);
  if (name !== null) profile.setName(name);
});
showStudent();
tracker.onChange(render);
addEventListener("storage", render);

$("add").addEventListener("submit", event => {
  event.preventDefault();
  const text = $("addText").value.trim();
  if (!text) return;
  const { id } = tracker.flag({ subject: $("addSubject").value, lesson: "手動加入", text });
  tracker.annotate(id, { category: $("addCategory").value });
  $("addText").value = "";
});

function download(content, type, extension) {
  const link = el("a");
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = `msp5-records-${new Date().toISOString().slice(0, 10)}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// The backup holds everything; the CSV holds only what the filters show.
$("export").addEventListener("click", () =>
  download(JSON.stringify(Object.values(tracker.raw()), null, 2), "application/json", "json"));
$("exportCsv").addEventListener("click", () =>
  download(toCsv(filterRecords(tracker.all(), filters())), "text/csv;charset=utf-8", "csv"));

$("import").addEventListener("change", async event => {
  try {
    const records = JSON.parse(await event.target.files[0].text());
    if (!Array.isArray(records)) throw new Error();
    alert(`已合併 ${tracker.importRecords(records)} 項紀錄。`);
  } catch {
    alert("檔案格式不正確。");
  }
  event.target.value = "";
});

onStatus(({ state, message }) => {
  $("sync").textContent = message;
  $("login").hidden = !(configured && state === "signed-out");
  $("logout").hidden = !["synced", "offline"].includes(state);
});
$("login").addEventListener("submit", async event => {
  event.preventDefault();
  $("loginError").textContent = "";
  try {
    await signIn($("email").value, $("password").value);
    $("password").value = "";
  } catch (error) {
    $("loginError").textContent = `登入失敗（${error.code || error.message}）`;
  }
});
$("logout").addEventListener("click", signOut);

render();
