// Turns a saved event or career fair page into an event your scout can read and cite. It reads three kinds of file:
// - markdown in the format in events/README.md (what your agent writes when you paste it a page),
// - text copied straight from a Handshake event or fair page, and
// - a page saved from Chrome as HTML.
// Whatever it can't find, your scout can still read in the page's text.
const fs = require("fs");
const path = require("path");
const { htmlToText, decodeEntities } = require("./common");

const DAY = 24 * 60 * 60 * 1000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE_LINE = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+([a-z]{3,9})\.?\s+(\d{1,2})\b/i;
const FORMAT = /^(virtual|in-person|in person|hybrid)$/i;
const TAGS = /^(hiring|employer info|networking|guidance|career fair|info session|workshop|academic|diversity|social|panel|interviews?)$/i;
// Page furniture that isn't part of the event: Handshake's menus and buttons.
const JUNK = /^(←\s*)?back$|^(skip to (content|main content|ai search)|home|jobs|inbox|events|people|employers|feed|ai skills studio|showcase|ai work|finish setup|get the app|upload resume|complete profile|set job interests|register|registered|saved|check-ins|follow|following|send a message|share|show more|show less|\d+ of \d+ tasks complete|·|-|–)$/i;
const ASK_LINE = /^ask questions you have about the event/i;

const fmt = (d) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const isoDay = (d) => d.toISOString().slice(0, 10);
const todayUTC = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); };

// Example pages write dates as {{+5}} (five days from today), so they never go out of date.
function fillDates(text, today = todayUTC()) {
  return text.replace(/\{\{([+-]\d+)\}\}/g, (_, n) => fmt(new Date(today.getTime() + Number(n) * DAY)));
}

// "Tue, Jan 5" has no year: pick the year that puts it nearest to today.
function dateOf(line, today = todayUTC()) {
  const m = DATE_LINE.exec(line);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
  if (month < 0) return null;
  const year = (line.match(/\b(20\d\d)\b/) || [])[1];
  if (year) return new Date(Date.UTC(Number(year), month, Number(m[3])));
  const y = today.getUTCFullYear();
  const options = [y - 1, y, y + 1].map((yy) => new Date(Date.UTC(yy, month, Number(m[3]))));
  options.sort((a, b) => Math.abs(a - today) - Math.abs(b - today));
  return options[0];
}

function slug(name) {
  return name.toLowerCase().replace(/\.(html?|txt|md)$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page";
}

function readPage(file, today = todayUTC()) {
  const raw = fs.readFileSync(file, "utf8");
  const isHtml = /\.html?$/i.test(file) || /^\s*<(!doctype|html)/i.test(raw);
  const titleTag = isHtml ? decodeEntities((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").replace(/\s*\|\s*Handshake.*$/i, "").trim() : "";
  const text = fillDates(isHtml ? htmlToText(raw) : raw.replace(/\r/g, ""), today);
  const rawLines = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l && !JUNK.test(l.replace(/^(#{1,6}|[-*>])\s+/, "")));
  const level = rawLines.map((l) => (l.match(/^(#{1,6})\s/) || [, ""])[1].length);
  const lines = rawLines.map((l) => l.replace(/^(#{1,6}|[-*>])\s+/, "").replace(/\*\*/g, ""));
  // Markdown written in the format in events/README.md has fields like "Date: Wed, Dec 23 · 6 PM".
  const field = (name) => { const l = lines.find((x) => new RegExp("^" + name + ":\\s*", "i").test(x)); return l ? l.replace(/^[^:]+:\s*/, "").trim() : ""; };
  const md = !!field("date") && level.some((n) => n === 1);

  const event = { id: slug(path.basename(file)), file: "", kind: "event", title: "", org: "", when: null, past: false, format: "", tags: [], host: null, link: "", where: "", summary: "", employers: [], text: lines.join("\n"), problems: [] };

  // The date line comes right after the title, and the title right after the organizer.
  const d = md ? -1 : lines.findIndex((l) => DATE_LINE.test(l));
  if (md) {
    const date = dateOf(field("date"), today);
    event.when = { label: field("date"), date: date ? isoDay(date) : null };
    event.past = !!date && date < today;
    if (!date) event.problems.push("Couldn't read the Date field. Write it like: Date: Wed, Dec 23 · 6 PM - 7:30 PM EST");
    event.title = lines[level.indexOf(1)];
    event.org = field("organizer");
    event.format = field("format");
    event.tags = field("tags").split(/\s*,\s*/).filter(Boolean);
    if (field("host")) event.host = { name: field("host"), title: field("host title") };
    event.link = field("link").replace(/^none$/i, "");
    event.where = field("where");
  } else if (d >= 0) {
    const date = dateOf(lines[d], today);
    event.when = { label: lines[d], date: date ? isoDay(date) : null };
    event.past = !!date && date < today;
    event.title = lines[d - 1] || "";
    event.org = lines[d - 2] || "";
    for (const l of lines.slice(d + 1, d + 12)) {
      if (FORMAT.test(l) && !event.format) event.format = l.replace(/in person/i, "In-person");
      else if (TAGS.test(l)) event.tags.push(l.replace(/\b\w/g, (c) => c.toUpperCase()));
    }
  } else if (!md) {
    event.problems.push("No date found. Check the page and add the date to the file if it's missing.");
  }
  if (titleTag && (!event.title || (d < 0 && !md))) event.title = titleTag;
  if (!event.title) event.title = lines[0] || event.id;

  // The host: the person under "Have a question?". Their email, if the page shows one, isn't kept.
  const a = md ? -1 : lines.findIndex((l) => ASK_LINE.test(l));
  if (a >= 0) {
    const [name, title] = lines.slice(a + 1, a + 3);
    if (name && !/^what you/i.test(name)) event.host = { name, title: title && !/@/.test(title) && !/^what you/i.test(title) ? title : "" };
  }
  event.text = event.text.split("\n").filter((l) => !/^\S+@\S+\.\S+$/.test(l)).join("\n");

  // A short summary: the first sentences under "What you'll get out of it".
  const w = lines.findIndex((l) => /^what you('|’)ll get out of it$/i.test(l));
  const body = lines.slice(w >= 0 ? w + 1 : Math.max(d + 1, 0)).find((l) => l.length >= 60) || "";
  let summary = "";
  for (const s of body.split(/(?<=[.!?])\s+/)) {
    if (summary && (summary + " " + s).length > 240) break;
    summary = summary ? summary + " " + s : s;
  }
  event.summary = summary;

  // A career fair page lists its employers: a name, then a line like "Industry · City · Booth 4".
  if (event.tags.some((t) => /career fair/i.test(t)) || lines.some((l) => /^employers attending/i.test(l))) {
    event.kind = "fair";
    const under = lines.findIndex((l) => /^employers attending/i.test(l));
    const isEmployer = (i) => (md ? level[i] === 3 && i > under : /·\s*Booth\s+\w+/i.test(lines[i + 1] || ""));
    for (let i = 0; i < lines.length - 1; i++) {
      if (isEmployer(i)) {
        const rest = [];
        for (let k = i + 2; k < lines.length && !isEmployer(k) && !(md && level[k] && level[k] < 3); k++) rest.push(lines[k]);
        const hiring = (rest.find((l) => /^hiring:/i.test(l)) || "").replace(/^hiring:\s*/i, "");
        event.employers.push({ name: lines[i], details: lines[i + 1], hiring });
      }
    }
  }
  return event;
}

module.exports = { readPage, fillDates, slug, todayUTC };
