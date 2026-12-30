// read_events: reads the event and career fair pages you saved into events/ and saves them to data/events.json.
// Usage: node tools/read-events.js [--examples]
// If events/ has no pages yet (or you add --examples), it reads the made-up examples in examples/ instead.
// It also saves the generic scout's five picks to app/before-data.js, for comparison on your page.
const fs = require("fs");
const path = require("path");
const { p, args, print, fail, writeJson, writeDataScript } = require("./lib/common");
const { readPage } = require("./lib/events");

const a = args();
const pagesIn = (dir) => (fs.existsSync(p(dir)) ? fs.readdirSync(p(dir)) : [])
  .filter((f) => /\.(html?|txt|md)$/i.test(f) && !/^readme\.md$/i.test(f) && !f.startsWith("."))
  .sort()
  .map((f) => path.join(dir, f));

let from = "events/";
let files = pagesIn("events");
if (a.examples || !files.length) { from = "examples/"; files = pagesIn("examples"); }
if (!files.length) fail("No pages found. Save some event pages into events/ (see events/README.md).");

const events = [];
const ids = new Set();
for (const f of files) {
  let ev;
  try { ev = readPage(p(f)); } catch (e) { events.push({ id: path.basename(f), file: f, problems: [`Couldn't read it: ${e.message}`] }); continue; }
  ev.file = f;
  while (ids.has(ev.id)) ev.id += "-2";
  ids.add(ev.id);
  events.push(ev);
}

writeJson(p("data", "events.json"), { readAt: new Date().toISOString(), from, count: events.length, events });

// The generic scout: the five soonest events that haven't happened yet, with the same opener for everyone.
const upcoming = events.filter((e) => e.when && e.when.date && !e.past).sort((x, y) => x.when.date.localeCompare(y.when.date));
const before = upcoming.slice(0, 5).map((e) => ({
  event: e.id,
  title: e.title,
  org: e.org,
  when: e.when,
  format: e.format,
  where: e.where || "",
  tags: e.tags,
  kind: e.kind,
  summary: e.summary,
  who: e.host ? { title: e.host.title } : null,
  opener: `Hi, I'm a student and I'm interested in opportunities at ${e.kind === "fair" ? "your company" : e.org}. What positions are you hiring for?`,
}));
writeDataScript(p("app", "before-data.js"), "BEFORE", { savedAt: new Date().toISOString(), picks: before });

print({
  ok: true,
  readFrom: from,
  pages: events.length,
  events: events.map((e) => ({
    id: e.id,
    title: e.title,
    org: e.org,
    when: e.when ? e.when.label : null,
    past: e.past || undefined,
    format: e.format,
    tags: e.tags,
    host: e.host || undefined,
    employers: e.employers && e.employers.length ? e.employers.map((x) => `${x.name} (${x.hiring || x.details})`) : undefined,
    problems: e.problems && e.problems.length ? e.problems : undefined,
  })),
  next: from === "examples/"
    ? "These are made-up examples. Save your own event pages into events/ (see events/README.md) and read them again."
    : "Read an event in full with show_event before your scout picks it.",
});
