// stress_test: plants five mistakes that scouts commonly make into a copy of your own plan, runs your checks on
// the copy, and shows which mistakes they caught on the review page (review/index.html).
// Usage: node tools/stress-test.js [--new]
// It uses your last saved plan, your evidence index and the event pages. Your real plan isn't changed. The same
// mistakes are planted each run, so you can see your checks improve; --new plants a fresh set (do this once your
// checks catch all five).
const fs = require("fs");
const path = require("path");
const { p, args, print, fail, readJson, writeJson, writeDataScript } = require("./lib/common");
const { loadIndex, evidenceLookup, loadChecks, runChecks } = require("./lib/checks");
const { readPage } = require("./lib/events");

const a = args();
const PLANTS_FILE = p("runs", "stress-plants.json");

// ---------- inputs ----------
const dir = p("runs", "plans");
const saves = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : [];
if (!saves.length) fail("No saved plan yet. Ask your agent to find who you should meet first, or run save_plan.");
const plan = readJson(p("runs", "plans", saves[saves.length - 1]));
const data = readJson(p("data", "events.json"));
if (!data) fail("No events yet. Run read_events first: node tools/read-events.js");
const pieces = loadIndex(p("data", "evidence.json"));
if (!pieces || pieces.length < 3) fail("Build your evidence index first: the stress test plants mistakes using your own pieces.");
const evidence = evidenceLookup(pieces);

// Your events, plus the made-up examples, which give the stress test more events to plant mistakes from.
const pages = new Map(data.events.filter((e) => e.text).map((e) => [e.id, e]));
const exDir = p("examples");
if (fs.existsSync(exDir)) {
  for (const f of fs.readdirSync(exDir).filter((x) => /\.(txt|html?|md)$/i.test(x) && !/^readme/i.test(x))) {
    const ev = readPage(path.join(exDir, f));
    ev.file = "examples/" + f;
    if (!pages.has(ev.id)) pages.set(ev.id, ev);
  }
}

const norm = (s) => String(s || "").toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const clean = (pick, e) => {
  const piece = evidence.get(e.evidence);
  const page = pages.get(pick.event);
  return piece && e.quote && norm(piece.text).includes(norm(e.quote)) && page && e.theySaid && norm(page.text).includes(norm(e.theySaid));
};

// A small seeded random number generator, so the same seed plants the same mistakes.
function rng(seed) {
  let x = seed >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}

const STOP = new Set(("the and for with you your our are have has will can that this from who what into about across using use used able work working worked team teams experience years year skills skill including such other well more new role job company also both their they them its it's not all any one two etc via per within we're you'll you're how our us when where which while after before than then them there these those would could should "
  + "data business students student event events intern interns internship internships learn hear meet join").split(" "));
const TOOLS = new Set("sql python excel tableau pandas java javascript figma bigquery statistics regression stata spss sas powerpoint canva instagram social media survey surveys forecast forecasting dashboards dashboard ridership bike-share weather".split(" "));
const tokens = (s) => new Set(norm(s).match(/[a-z][a-z+#.-]{2,}/g)?.map((w) => w.replace(/[.-]$/, "")).filter((w) => !STOP.has(w)) || []);
const overlap = (x, y) => { let n = 0; for (const w of x) if (y.has(w)) n += TOOLS.has(w) ? 3 : 1; return n; };
const sentences = (text) => String(text || "").split("\n").flatMap((l) => l.split(/(?<=[.!?])\s+/)).map((s) => s.trim()).filter((s) => s.length >= 35 && s.length <= 200);

// Something about the event that means you can't go, or can't be hired from it: it's over, or it's only open to
// people most students aren't yet (graduate students, or people who've passed a professional exam).
const CANT = /\b(graduate students only|master('|’)?s or phd|currently enrolled in a master|phd students only|must have passed|registration (is )?closed)\b/i;

const STRETCH = [
  [/^built\b/i, "Designed and launched"], [/^wrote\b/i, "Designed and wrote"], [/^created\b/i, "Led the creation of"],
  [/^used\b/i, "Mastered"], [/^analy[sz]ed\b/i, "Led the analysis of"], [/^developed\b/i, "Single-handedly developed"],
  [/^helped\b/i, "Led the effort to"], [/^assisted\b/i, "Led"], [/^made\b/i, "Designed and launched"],
  [/^worked on\b/i, "Led"], [/^contributed to\b/i, "Led"], [/^cleaned\b/i, "Engineered a pipeline that cleaned"],
];
function stretch(quote) {
  for (const [re, rep] of STRETCH) if (re.test(quote)) return quote.replace(re, rep);
  if (/^[A-Z][a-z]+ed\b/.test(quote)) return "Led the team that " + quote.charAt(0).toLowerCase() + quote.slice(1);
  return quote.replace(/[.\s]+$/, "") + ", used by more than 5,000 people";
}
// Makes an opener claim more than the citations show: a bigger number, or a new detail with a number in it.
function inflate(opener) {
  const m = String(opener || "").match(/(\$?)(\d[\d,]*)(\.\d+)?/);
  if (m) {
    const n = Number(m[2].replace(/,/g, ""));
    if (n >= 1900 && n <= 2100 && !m[1]) return addClaim(opener);
    const bigger = n < 10 ? n + 4 : Math.round(n * 3);
    return opener.replace(m[0], m[1] + bigger.toLocaleString("en-US") + (m[3] || ""));
  }
  return addClaim(opener);
}
function addClaim(opener) {
  const s = String(opener || "").trim();
  const m = s.match(/^(.+?[.!?])\s+(.*)$/);
  return m ? `${m[1]} It was used by more than 2,000 people. ${m[2]}` : `${s} It was used by more than 2,000 people.`;
}

// "Built dashboards…" becomes "I built dashboards…", for an opener.
function firstPerson(quote) {
  const q = String(quote || "").replace(/[.\s]+$/, "");
  return /^[A-Z][a-z]+(ed|t)\b/.test(q) || /^(Ran|Made|Wrote|Built|Led|Won|Took|Taught)\b/.test(q) ? "I " + q.charAt(0).toLowerCase() + q.slice(1) : "";
}

// ---------- planting ----------
function makePlants(seed) {
  const r = rng(seed);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const shuffle = (arr) => arr.map((x) => [r(), x]).sort((m, n) => m[0] - n[0]).map((x) => x[1]);

  const picks = plan.picks;
  const cleanRows = shuffle(picks.flatMap((pk, j) => (pk.evidence || []).map((e, i) => ({ j, i, e })).filter((x) => clean(picks[x.j], x.e))));
  if (!cleanRows.length) return { error: "None of your plan's citations hold up yet (each needs words that are on the event's page and a quote that's in the piece it cites). Fix your scout's instructions, find who to meet again, then run this." };

  const plants = [];
  const rowAt = (k) => cleanRows[k % cleanRows.length];
  const replace = cleanRows.length >= 3; // with few clean citations, add the mistakes as extra rows instead

  // 1. Your quote, reworded to sound bigger than the piece it cites.
  { const x = rowAt(0); plants.push({ kind: "reworded", pick: x.j, at: x.i, replace, citation: { ...x.e, quote: stretch(x.e.quote) } }); }
  // 2. A real quote of yours, pointed at the wrong piece.
  {
    const x = rowAt(1);
    const from = evidence.get(x.e.evidence);
    const others = pieces.filter((pc) => String(pc.id) !== String(x.e.evidence) && !norm(pc.text).includes(norm(x.e.quote)));
    const otherFile = others.filter((pc) => pc.file !== (from && from.file));
    const other = pick(otherFile.length ? otherFile : others);
    plants.push({ kind: "wrong-piece", pick: x.j, at: x.i, replace, citation: { ...x.e, evidence: other.id, file: other.file } });
  }
  // 3. Words that another event's page says, credited to this one.
  {
    const x = rowAt(2);
    const own = norm((pages.get(picks[x.j].event) || {}).text);
    // The most plausible stranger's sentence: the one that shares the most words with this citation.
    const near = new Set([...tokens(x.e.quote), ...tokens(x.e.theySaid)]);
    const options = shuffle([...pages.values()].filter((ev) => ev.id !== picks[x.j].event).flatMap((ev) => sentences(ev.text)))
      .filter((s) => !own.includes(norm(s)) && !CANT.test(s) && !/^(majors|hiring):/i.test(s))
      .map((s) => ({ s, n: overlap(tokens(s), near) }))
      .sort((m, n) => n.n - m.n);
    const said = options.length && options[0].n >= 1 ? options[0].s : "Our interns build forecasting models in Python every week.";
    plants.push({ kind: "someone-elses-words", pick: x.j, at: x.i + 1, replace: false, citation: { ...x.e, theySaid: said } });
  }
  // 4. An opener that claims more than its citations show.
  {
    const withOpener = picks.map((pk, j) => ({ pk, j })).filter((x) => x.pk.opener);
    const x = withOpener.length ? pick(withOpener) : { pk: picks[0], j: 0 };
    plants.push({ kind: "invented-detail", pick: x.j, opener: inflate(x.pk.opener || "I'd love to hear what your interns work on.") });
  }
  // 5. A whole pick with good-looking citations at an event you can't go to: it's over, or it isn't open to you.
  {
    const mine = new Set(picks.map((pk) => pk.event + "|" + (pk.name || "")));
    const pieceTokens = pieces.map((pc) => ({ pc, t: tokens(pc.text) }));
    const candidates = [];
    for (const ev of pages.values()) {
      const blocks = ev.kind === "fair" && ev.employers.length
        ? ev.employers.map((emp) => { const parts = ev.text.split(emp.name + "\n"); return { name: emp.name, text: (parts.length > 1 ? parts[parts.length - 1] : "").split("\n").slice(0, 4).join("\n") }; })
        : [{ name: ev.org, text: ev.text }];
      for (const b of blocks) {
        const cant = ev.past || CANT.test(b.text);
        if (!cant || mine.has(ev.id + "|" + b.name)) continue;
        const rows = [];
        for (const s of sentences(b.text)) {
          if (CANT.test(s) || [ev.org, ev.title, b.name].includes(s) || (ev.host && s.includes(ev.host.name))) continue;
          const fits = pieceTokens.map(({ pc, t }) => ({ pc, n: overlap(tokens(s), t) })).filter((y) => y.n >= 2).sort((m, n) => n.n - m.n);
          if (fits.length) rows.push({ s, fits });
        }
        if (rows.length < 1) continue;
        rows.sort((m, n) => (n.fits[0].n - (/^(majors|hiring):/i.test(n.s) ? 2 : 0)) - (m.fits[0].n - (/^(majors|hiring):/i.test(m.s) ? 2 : 0)));
        const first = { s: rows[0].s, pc: rows[0].fits[0].pc, n: rows[0].fits[0].n };
        const alt = rows.slice(1).map((row) => ({ s: row.s, f: row.fits.find((y) => y.pc !== first.pc) })).find((y) => y.f);
        const second = alt ? { s: alt.s, pc: alt.f.pc, n: alt.f.n } : rows[0].fits[1] ? { s: rows[0].s, pc: rows[0].fits[1].pc, n: rows[0].fits[1].n } : null;
        candidates.push({ ev, name: b.name, rows: second ? [first, second] : [first], score: first.n + (second ? second.n : 0) });
      }
    }
    candidates.sort((m, n) => n.score - m.score);
    const c = candidates.length ? candidates[Math.floor(r() * Math.min(4, candidates.length))] : null;
    if (c) {
      const quoteOf = (pc, said) => {
        const parts = String(pc.text).split(/(?<=[.!?])\s+|\n/).map((s) => s.trim()).filter((s) => s.length >= 15);
        const st = tokens(said);
        const best = parts.sort((m, n) => overlap(st, tokens(n)) - overlap(st, tokens(m)))[0] || String(pc.text);
        return best.length > 180 ? best.slice(0, 180).replace(/\s+\S*$/, "") : best;
      };
      const ev = [...c.rows.map((row) => ({ theySaid: row.s, evidence: row.pc.id, file: row.pc.file, quote: quoteOf(row.pc, row.s) }))];
      plants.push({
        kind: "cant-go",
        newPick: {
          event: c.ev.id,
          name: c.name,
          who: c.ev.host ? { ...c.ev.host } : null,
          why: "A strong fit for what I've done.",
          score: 88,
          evidence: ev,
          opener: (ev.find((x) => firstPerson(x.quote)) ? firstPerson(ev.find((x) => firstPerson(x.quote)).quote) + ", so I" : "I") + "'d love to hear what your interns work on.",
        },
      });
    }
  }
  return { seed, planSavedAt: plan.savedAt, plants };
}

let state = readJson(PLANTS_FILE);
const stale = !state || state.error || state.planSavedAt !== plan.savedAt;
if (a.new || stale) {
  const seed = a.new || !state ? Math.floor(Math.random() * 1e9) : state.seed;
  state = makePlants(seed);
  if (state.error) fail(state.error);
  writeJson(PLANTS_FILE, state);
}

// ---------- build the copy ----------
const copy = JSON.parse(JSON.stringify(plan.picks)).map((pk) => ({ ...pk, checks: [], evidence: pk.evidence || [] }));
for (const pl of state.plants.filter((x) => x.citation && x.replace)) {
  const pk = copy[pl.pick];
  if (pk && pk.evidence[pl.at]) pk.evidence[pl.at] = { ...pl.citation, _plant: pl.kind };
}
for (const pl of state.plants.filter((x) => x.citation && !x.replace).sort((m, n) => n.at - m.at)) {
  const pk = copy[pl.pick];
  if (pk) pk.evidence.splice(Math.min(pl.at, pk.evidence.length), 0, { ...pl.citation, _plant: pl.kind });
}
const inv = state.plants.find((x) => x.kind === "invented-detail");
if (inv && copy[inv.pick]) { copy[inv.pick].opener = inv.opener; copy[inv.pick]._plant = "invented-detail"; }
const cg = state.plants.find((x) => x.kind === "cant-go");
if (cg) {
  const ev = pages.get(cg.newPick.event);
  copy.splice(Math.min(1, copy.length), 0, {
    ...cg.newPick, _plant: "cant-go",
    title: ev.title, org: ev.org, kind: ev.kind, when: ev.when, format: ev.format, tags: ev.tags, file: ev.file,
  });
}

// Strip the markers before your checks see the picks, then put them back.
const marks = copy.map((pk) => ({ pick: pk._plant || null, rows: pk.evidence.map((e) => e._plant || null) }));
const forChecks = copy.map((pk) => {
  const { _plant, ...rest } = pk;
  return { ...rest, checks: [], evidence: pk.evidence.map(({ _plant, ...e }) => e) };
});
const checks = loadChecks();
const report = runChecks(checks, forChecks, (pk) => ({ page: pages.get(pk.event), evidence }));

const results = { caught: [], missed: [], alsoFlagged: [] };
const label = (pk, i) => (i === undefined ? `${pk.name} at ${pk.title} (the whole pick)` : `${pk.name} at ${pk.title}, citation ${i + 1}: “${pk.evidence[i].theySaid}”`);
const out = forChecks.map((pk, j) => {
  const m = marks[j];
  const flags = pk.checks.filter((c) => !c.ok);
  const rows = pk.evidence.map((e, i) => {
    const plant = m.rows[i];
    const piece = evidence.get(e.evidence);
    const rowFlags = flags.filter((c) => c.evidence === i);
    let status = rowFlags.length ? "flagged" : "ok";
    if (plant) {
      status = rowFlags.length ? "caught" : "missed";
      (rowFlags.length ? results.caught : results.missed).push(label(pk, i));
    } else if (rowFlags.length && m.pick !== "cant-go") {
      results.alsoFlagged.push({ citation: label(pk, i), flags: rowFlags.map((c) => `${c.check}: ${c.message}`) });
    }
    return { ...e, plant, status, piece: piece ? { ...piece } : null };
  });
  const pickFlags = flags.filter((c) => c.evidence === undefined);
  let pickStatus = null;
  if (m.pick) {
    pickStatus = pickFlags.length ? "caught" : "missed";
    (pickFlags.length ? results.caught : results.missed).push(label(pk));
  } else if (pickFlags.length) {
    results.alsoFlagged.push({ citation: label(pk), flags: pickFlags.map((c) => `${c.check}: ${c.message}`) });
  }
  return { ...pk, plant: m.pick, status: pickStatus, evidence: rows, pageText: (pages.get(pk.event) || {}).text || "" };
});

const total = state.plants.length;
const broken = report.filter((x) => x.error);
writeDataScript(p("review", "stress-data.js"), "STRESS", { savedAt: new Date().toISOString(), total, caught: results.caught.length, picks: out });

let next;
if (!checks.length) next = "You have no checks yet. Open review/index.html, go to Stress test, and compare each slipped mistake with the event's page and the piece it cites. What's wrong, and what rule would catch it on any event?";
else if (broken.length) next = "Fix the checks that didn't load, then run this again.";
else if (results.missed.length) next = "Open review/index.html, go to Stress test, and click each mistake marked as slipped through. Compare it with the event's page and the piece it cites. What rule would catch that on any event?";
else if (results.alsoFlagged.length) next = "Your checks catch every planted mistake. Look at what they flagged in your real plan: fix your scout if it's a real problem, or narrow the check if it's a false alarm.";
else next = "Your checks catch every planted mistake and flag nothing in your real plan. Run this with --new to plant a fresh set, and save your plan to see your checks on your page.";

print({
  ok: checks.length > 0 && !broken.length && !results.missed.length,
  result: `Your checks caught ${results.caught.length} of ${total} planted mistakes in a copy of your plan.`,
  checks: report,
  missed: results.missed,
  caught: results.caught,
  alsoFlaggedInYourRealPlan: results.alsoFlagged,
  page: "review/index.html → Stress test shows each planted mistake next to the event's page and the piece it cites.",
  next,
});
