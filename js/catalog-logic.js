// Pure hub logic: unit order, partial display and search. No DOM, so it can be tested.
export const DEFAULT_VISIBLE = 3;

const fold = value => String(value ?? "").toLowerCase();

// Dated units come first, newest at the top; undated ones keep their catalog order.
export function unitsOf(subject) {
  return (subject.groups || [])
    .flatMap(group => group.links.map(link => ({ group: group.title, link })))
    .sort((a, b) => (b.link.date || "").localeCompare(a.link.date || ""));
}

// A subject may set "initialVisible" in data/catalog.json.
export function visibleLimit(subject) {
  const limit = subject.initialVisible;
  return Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_VISIBLE;
}

// The most recent date in the whole catalog, to point out the subject that has it.
export function latestDate(subjects) {
  return subjects.flatMap(unitsOf).map(unit => unit.link.date || "").sort().at(-1) || "";
}

// What one subject shows. With no options it is collapsed and partial.
export function subjectView(subject, { open = false, showAll = false, query = "" } = {}) {
  const units = unitsOf(subject);
  const q = fold(query).trim();
  if (q) {
    const wholeSubject = fold(`${subject.zh} ${subject.en}`).includes(q);
    const found = wholeSubject ? units
      : units.filter(({ group, link }) => fold(`${group} ${link.title} ${link.tag || ""}`).includes(q));
    const match = wholeSubject || found.length > 0;
    return { match, open: match, units: found, total: units.length, toggle: "" };
  }
  const limit = visibleLimit(subject);
  const extra = Math.max(0, units.length - limit);
  return {
    match: true,
    open,
    units: showAll ? units : units.slice(0, limit),
    total: units.length,
    toggle: !extra ? "" : showAll ? "收起較舊單元 ▲" : `顯示其餘 ${extra} 個單元 ▼`
  };
}

// Splits text into parts so that search hits can be marked.
export function highlightParts(text, query) {
  const q = fold(query).trim();
  const source = String(text);
  const parts = [];
  let from = 0;
  for (let at = q ? fold(source).indexOf(q) : -1; at >= 0; at = fold(source).indexOf(q, from)) {
    if (at > from) parts.push({ text: source.slice(from, at), hit: false });
    from = at + q.length;
    parts.push({ text: source.slice(at, from), hit: true });
  }
  if (from < source.length) parts.push({ text: source.slice(from), hit: false });
  return parts;
}
