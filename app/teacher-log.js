// The lesson's teacher log. Same storage key and shape as the original standalone page.
import { escapeHtml } from "../js/dictation-logic.js";

const $ = id => document.getElementById(id);
const PARTS = [["Part 1", "動詞表", "tag-p1"], ["Part 2", "文章句子", "tag-p2"], ["Part 3", "WBank 詞彙", "tag-p3"]];

export function createTeacherLog(unit, onCleared) {
  let data = { studentName: "", items: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(unit.storageKey));
    if (saved?.items) data = saved;
  } catch { /* unreadable storage: start empty */ }

  function save() {
    try {
      localStorage.setItem(unit.storageKey, JSON.stringify(data));
    } catch { /* quota or private mode */ }
    $("logCountBadge").textContent = Object.keys(data.items).length;
  }

  function record({ key, part, target, isWrong = false, toggleFlag = false, lastInput = "" }) {
    const item = data.items[key] ||
      { key, part, target, wrongCount: 0, flagged: false, lastInput: "", note: "" };
    if (isWrong) {
      item.wrongCount += 1;
      item.lastInput = lastInput;
    }
    if (toggleFlag) item.flagged = !item.flagged;
    item.updatedAt = Date.now();
    if (!item.flagged && !item.wrongCount && !item.note.trim()) delete data.items[key];
    else data.items[key] = item;
    save();
    render();
  }

  function render() {
    const all = Object.values(data.items).sort((a, b) => b.updatedAt - a.updatedAt);
    const filter = $("logFilter").value;
    const shown = filter === "all" ? all : all.filter(item => item.part === filter);
    const stat = (count, label) =>
      `<div class="stat-box"><div class="stat-num">${count}</div><div class="stat-label">${label}</div></div>`;
    $("teacherStats").innerHTML = stat(all.length, "總需跟進項目") +
      PARTS.map(([part, label]) => stat(all.filter(i => i.part === part).length, `${part} ${label}`)).join("");

    $("logTableBody").innerHTML = shown.length ? shown.map(item => `
      <tr>
        <td><span class="tag ${PARTS.find(([part]) => part === item.part)?.[2] || ""}">${escapeHtml(item.part)}</span></td>
        <td><strong>${escapeHtml(item.target)}</strong></td>
        <td>
          ${item.wrongCount > 0 ? `<span class="tag tag-err">答錯 ${Number(item.wrongCount)} 次</span><br>` : ""}
          ${item.flagged ? `<span class="tag tag-flag">📌 不認識</span>` : ""}
        </td>
        <td>${escapeHtml(item.lastInput || "—")}</td>
        <td><input class="note-input" type="text" value="${escapeHtml(item.note || "")}" placeholder="老師備註…" data-note-key="${escapeHtml(item.key)}" /></td>
        <td><button class="btn btn-sm" type="button" data-del-key="${escapeHtml(item.key)}">移除</button></td>
      </tr>`).join("")
      : `<tr><td colspan="6" style="text-align:center; color:#64748b; padding:24px;">暫時未有錯題或標記不認識的記錄。</td></tr>`;
  }

  function report() {
    const items = Object.values(data.items);
    const lines = [
      "==========================================",
      unit.reportTitle,
      "==========================================",
      `學生姓名 / 學號：${data.studentName.trim() || "(未填寫)"}`,
      `記錄時間：${new Date().toLocaleString("zh-HK")}`,
      `需跟進項目總數：${items.length}`,
      ""
    ];
    for (const [part] of PARTS) {
      const group = items.filter(item => item.part === part);
      if (!group.length) continue;
      lines.push(`【${part}】(${group.length} 項)`);
      group.forEach((item, i) => {
        const status = [item.wrongCount > 0 ? `答錯${item.wrongCount}次` : "", item.flagged ? "標記不認識" : ""]
          .filter(Boolean).join(" / ");
        lines.push(`  ${i + 1}. ${item.target}`, `     狀態：${status} | 最近輸入：${item.lastInput || "—"}`);
        if (item.note) lines.push(`     老師備註：${item.note}`);
      });
      lines.push("");
    }
    if (!items.length) lines.push("（目前沒有錯題或標記不認識的項目）");
    return lines.join("\n");
  }

  $("studentName").value = data.studentName || "";
  $("studentName").addEventListener("input", event => {
    data.studentName = event.target.value;
    save();
  });
  $("logFilter").addEventListener("change", render);
  $("logTableBody").addEventListener("input", event => {
    const item = data.items[event.target.dataset.noteKey];
    if (!item) return;
    item.note = event.target.value;
    save();
  });
  $("logTableBody").addEventListener("click", event => {
    const key = event.target.dataset.delKey;
    if (!key) return;
    delete data.items[key];
    save();
    render();
    onCleared();
  });
  $("copyReportBtn").addEventListener("click", async () => {
    const text = report();
    try {
      await navigator.clipboard.writeText(text);
      alert("已複製老師報告到剪貼簿！");
    } catch {
      prompt("請手動複製以下報告：", text);
    }
  });
  $("downloadReportBtn").addEventListener("click", () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([report()], { type: "text/plain;charset=utf-8" }));
    const name = (data.studentName.trim() || "Student").replace(/[^\w\u4e00-\u9fa5-]/g, "_");
    link.download = `${unit.reportFile}-${name}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  $("clearLogBtn").addEventListener("click", () => {
    if (!confirm("確定要清除全部老師記錄及錯題清單嗎？")) return;
    data.items = {};
    save();
    render();
    onCleared();
  });

  save();
  render();
  return { record, render, isFlagged: key => Boolean(data.items[key]?.flagged) };
}
