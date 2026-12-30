// save_plan: puts your plan on your networking scout page (app/index.html).
// Usage: node tools/save-plan.js [--file plan.json]
// It fills in each event's title, organizer, date and format from data/events.json, adds the file of each piece
// of evidence it cites from data/evidence.json, runs your checks in checks/, and saves the result for the page.
// The page you share shows the people to meet by job title only. The review page, which stays on your
// computer, shows each event's full page next to the pieces it cites. Your checks judge the citations: this doesn't.
const fs = require("fs");
const path = require("path");
const { p, args, print, fail, readJson, writeJson, writeDataScript } = require("./lib/common");
const { loadIndex, evidenceLookup, loadChecks, runChecks } = require("./lib/checks");

const a = args();
const file = path.resolve(p(), String(a.file || "plan.json"));
let plan;
try {
  plan = JSON.parse(fs.readFileSync(file, "utf8"));
} catch (e) {
  fail(`Couldn't read ${path.relative(p(), file)}: ${e.message}`);
}
if (!plan || !Array.isArray(plan.picks)) fail('The plan needs a "picks" array. See the format in tools/TOOLS.md.');

const data = readJson(p("data", "events.json"));
if (!data) fail("No events yet. Run read_events first: node tools/read-events.js");
const byId = new Map(data.events.map((e) => [e.id, e]));

const pieces = loadIndex(p("data", "evidence.json"));
const evidence = evidenceLookup(pieces || []);

// At a career fair, the booth of the employer you picked, from its line like "Industry · City · Booth 4".
function boothOf(ev, name) {
  const emp = name && (ev.employers || []).find((x) => x.name.toLowerCase() === String(name).toLowerCase());
  const m = emp && /Booth\s+(\w+)/i.exec(emp.details);
  return m ? m[1] : "";
}

const problems = [];
const picks = [];
for (const [i, item] of plan.picks.entries()) {
  const ev = byId.get(item.event);
  if (!ev) {
    problems.push(`Pick ${i + 1}: there's no event with id "${item.event}". Only pick events that read_events found.`);
    continue;
  }
  picks.push({
    ...item,
    name: item.name || ev.org,
    title: ev.title,
    org: ev.org,
    kind: ev.kind,
    when: ev.when,
    format: ev.format,
    tags: ev.tags,
    file: ev.file,
    link: ev.link || "",
    where: ev.where || "",
    booth: boothOf(ev, item.name),
    evidence: (Array.isArray(item.evidence) ? item.evidence : []).map((e) => {
      const piece = e && e.evidence !== undefined ? evidence.get(e.evidence) : null;
      return piece && piece.file ? { ...e, file: piece.file } : { ...e };
    }),
  });
}

const checks = loadChecks();
const report = runChecks(checks, picks, (item) => ({ page: byId.get(item.event), evidence }));

const saved = {
  savedAt: new Date().toISOString(),
  owner: plan.owner || "",
  headline: plan.headline || "",
  goal: plan.goal || "",
  sources: Array.isArray(plan.sources) ? plan.sources : [],
  picks,
};
writeJson(p("runs", "plans", saved.savedAt.replace(/[:.]/g, "-") + ".json"), saved);
// The shared page shows people by job title, not by name.
const forPage = { ...saved, picks: picks.map((x) => ({ ...x, who: x.who ? { title: x.who.title || "" } : null })) };
writeDataScript(p("app", "plan-data.js"), "PLAN", forPage);
writeDataScript(p("review", "review-data.js"), "REVIEW", {
  savedAt: saved.savedAt,
  picks: picks.map((x) => ({
    ...x,
    pageText: (byId.get(x.event) || {}).text || "",
    evidence: x.evidence.map((e) => {
      const piece = e && e.evidence !== undefined ? evidence.get(e.evidence) : null;
      return { ...e, piece: piece ? { ...piece } : null };
    }),
  })),
});

print({
  ok: problems.length === 0,
  saved: picks.length,
  problems,
  evidenceIndex: pieces ? `${pieces.length} pieces in data/evidence.json` : "No data/evidence.json yet, so citations show only their ids.",
  yourChecks: checks.length ? report : "No checks yet. Any .js file you add to checks/ runs here on every pick.",
  page: "app/index.html now shows this plan (it reloads every two seconds). review/index.html shows each event's page next to the pieces it cites.",
});
