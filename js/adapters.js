// Converts each app's own saved data into tracker observations.
const time = value => (typeof value === "number" ? value : Date.parse(value)) || 0;

// 紫煙斗 and 文房四寶: { records: { key: {...} } }
export function recordMap(data) {
  return Object.values(data?.records || {}).map(record => {
    const blanks = record.reasons?.["未作答"] || 0;
    const count = Math.max(0, (record.issueCount || 0) - blanks);
    return {
      text: record.content,
      kind: record.types?.[0] || "",
      lastAnswer: record.lastWrongAnswer || "",
      count,
      flagged: record.active !== false &&
        (!record.issueCount || record.lastResult === "學生標記：不熟悉"),
      mastered: record.active === false,
      at: time(record.lastAt)
    };
  });
}

// 參觀白金漢宮, 北京故宮 and 人文: { currentId, profiles: [{ records: [] }] }
export function profileList(data) {
  const profile = data?.profiles?.find(item => item.id === data.currentId) || data?.profiles?.[0];
  return (profile?.records || []).map(record => ({
    text: record.text,
    kind: record.kind || "",
    lastAnswer: record.lastWrong || "",
    count: record.wrongCount || 0,
    flagged: record.status !== "mastered" && record.auto === false && !record.wrongCount,
    mastered: record.status === "mastered",
    at: time(record.updatedAt)
  }));
}

// J.5 dictation: { items: { key: {...} } }
export function j5Items(data) {
  const blank = new Set(["(空白)", "(未選擇)"]);
  return Object.values(data?.items || {}).map(item => {
    let text = String(item.target || "").replace(/^第\d+句：/, "").replace(/^\d+\.\s*/, "");
    let hint = "";
    const meaning = text.match(/^(.*?)\s*\(([^()]*\p{Script=Han}[^()]*)\)$/u);
    if (meaning) [, text, hint] = meaning;
    // A verb row lists each form, so it is blank only when every listed form is.
    const unanswered = blank.has(item.lastInput) || /^(\w+: "\(空白\)"(, |$))+$/.test(item.lastInput);
    return {
      text,
      hint,
      kind: item.part || "",
      lastAnswer: unanswered ? "" : item.lastInput || "",
      count: unanswered ? null : item.wrongCount || 0,
      flagged: !!item.flagged,
      at: time(item.updatedAt)
    };
  });
}
