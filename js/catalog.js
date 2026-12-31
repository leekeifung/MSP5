// Renders the hub from data/catalog.json: one collapsed accordion card per subject.
import { subjectView, latestDate, unitsOf, highlightParts } from "./catalog-logic.js";
import { profile } from "./profile.js";
import "./cloud-sync.js"; // brings the student's display name from the family's cloud copy

const $ = id => document.getElementById(id);
const el = (tag, className = "", text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

function marked(tag, className, text, query) {
  const node = el(tag, className);
  node.append(...highlightParts(text, query).map(part => part.hit ? el("mark", "", part.text) : part.text));
  return node;
}

function unitItem(link, query) {
  const item = el("li");
  const anchor = el(link.href ? "a" : "span", link.href ? "unit" : "unit off");
  if (link.href) anchor.href = link.href;
  anchor.append(el("span", "le", link.icon || "📄"), marked("span", "ut", link.title, query));
  const tag = link.href ? link.tag : "暫未提供";
  if (tag) anchor.append(el("span", `tg ${link.tagStyle === "new" ? "tg-n" : "tg-r"}`, tag));
  item.append(anchor);
  return item;
}

// Units in display order, with a heading wherever the group changes.
function unitLists(units, query) {
  const nodes = [];
  let group;
  let list;
  for (const unit of units) {
    if (unit.group !== group) {
      group = unit.group;
      list = el("ul", "ll");
      nodes.push(marked("h3", "tp-t", group, query), list);
    }
    list.append(unitItem(unit.link, query));
  }
  return nodes;
}

function card(subject, newest) {
  const state = { open: false, showAll: false, query: "" };
  const units = unitsOf(subject);
  const box = el("section", `card ${subject.id}`);

  const head = el("button", "card-hd");
  head.type = "button";
  head.setAttribute("aria-controls", `${subject.id}-body`);
  const titles = el("span", "titles");
  const name = el("span", "name", subject.zh);
  name.append(el("span", "lb", subject.en));
  const meta = el("span", "meta");
  meta.append(el("span", "count", units.length ? `${units.length} 個單元` : "即將推出"));
  if (newest && units[0]?.link.date === newest) meta.append(el("span", "count hot", "🆕 最新默書"));
  titles.append(name, meta);
  if (units.length) titles.append(el("span", "latest", `最新：${units[0].link.title}`));
  const chevron = el("span", "chev");
  chevron.setAttribute("aria-hidden", "true");
  head.append(el("span", "ib", subject.icon), titles, chevron);
  const heading = el("h2");
  heading.append(head);

  const body = el("div", "card-bd");
  body.id = `${subject.id}-body`;
  const lists = el("div");
  lists.id = `${subject.id}-units`;
  const more = el("button", "more");
  more.type = "button";
  more.setAttribute("aria-controls", lists.id);
  body.append(lists, more);
  if (subject.comingSoon !== undefined) {
    const placeholder = el("div", "ph");
    placeholder.append(el("div", "big", subject.comingSoon), el("p", "", "即將推出 · Coming Soon"));
    body.append(placeholder);
  }
  box.append(heading, body);

  function render() {
    const view = subjectView(subject, state);
    box.hidden = !view.match;
    box.classList.toggle("open", view.open);
    head.setAttribute("aria-expanded", String(view.open));
    body.hidden = !view.open;
    lists.replaceChildren(...unitLists(view.units, state.query));
    more.hidden = !view.toggle;
    more.textContent = view.toggle;
    more.setAttribute("aria-expanded", String(state.showAll));
  }

  head.addEventListener("click", () => {
    // While searching, the results decide what is open.
    if (state.query) return;
    state.open = !state.open;
    state.showAll = false;
    render();
  });
  more.addEventListener("click", () => {
    state.showAll = !state.showAll;
    render();
    more.scrollIntoView({ block: "nearest" });
  });
  render();

  return {
    box,
    // A new or cleared search always starts again from collapsed.
    search(query) {
      Object.assign(state, { open: false, showAll: false, query: query.trim() });
      render();
    }
  };
}

function greet() {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "☀️ 早安" : hour < 18 ? "🌤️ 午安" : "🌙 晚安";
  $("greet").textContent = `${greeting}，${profile.get().name || "Carl"}！Primary 5`;
}
greet();
profile.onChange(greet);

const grid = $("grid");
try {
  const response = await fetch("data/catalog.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(response.status);
  const { subjects } = await response.json();
  const newest = latestDate(subjects);
  const cards = subjects.map(subject => card(subject, newest));
  grid.append(...cards.map(item => item.box));

  const input = $("search");
  const search = () => {
    cards.forEach(item => item.search(input.value));
    $("noResult").hidden = cards.some(item => !item.box.hidden);
  };
  input.addEventListener("input", search);
  input.disabled = false;
  if (input.value) search();
} catch (error) {
  console.warn("MSP5: could not load the catalog", error);
  grid.append(el("p", "", "未能載入課程目錄，請重新整理頁面。"));
}
