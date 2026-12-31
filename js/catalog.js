// Renders the hub cards from data/catalog.json.
const el = (tag, className = "", text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

function linkItem(link) {
  const item = el("li");
  const anchor = el(link.href ? "a" : "span", link.href ? "" : "off");
  if (link.href) anchor.href = link.href;
  anchor.append(el("span", "le", link.icon || "📄"), link.title);
  const tag = link.href ? link.tag : "暫未提供";
  if (tag) anchor.append(el("span", `tg ${link.tagStyle === "new" ? "tg-n" : "tg-r"}`, tag));
  item.append(anchor);
  return item;
}

function group(data) {
  const box = el("div", "tp");
  const list = el("ul", "ll");
  list.append(...data.links.map(linkItem));
  if (data.archived) {
    const details = el("details");
    details.append(el("summary", "abtn", data.title), list);
    box.append(details);
  } else {
    box.append(el("div", "tp-t", data.title), list);
  }
  return box;
}

function card(subject) {
  const box = el("div", `card ${subject.id}`);
  const head = el("div", "card-hd");
  const titles = el("div");
  titles.append(el("h2", "", subject.zh), el("div", "lb", subject.en));
  head.append(el("div", "ib", subject.icon), titles);
  const body = el("div", "card-bd");
  body.append(...subject.groups.map(group));
  if (subject.comingSoon !== undefined) {
    const placeholder = el("div", "ph");
    placeholder.append(el("div", "big", subject.comingSoon), el("p", "", "即將推出 · Coming Soon"));
    body.append(placeholder);
  }
  box.append(head, body);
  return box;
}

const grid = document.getElementById("grid");
try {
  const response = await fetch("data/catalog.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(response.status);
  grid.append(...(await response.json()).subjects.map(card));
} catch {
  grid.append(el("p", "", "未能載入課程目錄，請重新整理頁面。"));
}

const hour = new Date().getHours();
const greeting = hour < 12 ? "☀️ 早安！Good morning!" : hour < 18 ? "🌤️ 午安！Good afternoon!" : "🌙 晚安！Good evening!";
document.getElementById("greet").textContent = `${greeting} 歡迎使用 MSP5 學習平台。`;
