// Runs the checks in checks/ on the picks in a plan. Used by save_plan and stress_test.
const fs = require("fs");
const path = require("path");
const { p } = require("./common");

// Reads an evidence index: either { "pieces": [...] } or a plain list of pieces.
function loadIndex(file) {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
  const pieces = Array.isArray(raw) ? raw : Array.isArray(raw && raw.pieces) ? raw.pieces : [];
  return pieces.filter((x) => x && typeof x === "object");
}

function evidenceLookup(pieces) {
  const byId = new Map((pieces || []).map((x) => [String(x.id), x]));
  return {
    get: (id) => byId.get(String(id)) || null,
    all: () => (pieces || []).slice(),
  };
}

function loadChecks() {
  const dir = p("checks");
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".js")).sort() : [];
  return files.map((f) => {
    try {
      delete require.cache[require.resolve(path.join(dir, f))];
      const mod = require(path.join(dir, f));
      const fn = typeof mod === "function" ? mod : mod && mod.check;
      const name = mod && typeof mod.name === "string" && mod.name && mod.name !== "check" ? mod.name : f.replace(/\.js$/, "");
      if (typeof fn !== "function") return { file: f, name, error: "It doesn't export a check function." };
      return { file: f, name, fn };
    } catch (e) {
      return { file: f, name: f.replace(/\.js$/, ""), error: `Couldn't load it: ${e.message}` };
    }
  });
}

// Runs every check on every pick. ctxFor(pick) gives { page, evidence }.
// Adds pick.checks and returns a short report per check.
function runChecks(checks, picks, ctxFor) {
  const report = [];
  for (const c of checks) {
    if (c.error) { report.push({ check: c.file, error: c.error }); continue; }
    let flagged = 0;
    for (const pick of picks) {
      let results;
      try {
        const out = c.fn(pick, ctxFor(pick)) || [];
        results = (Array.isArray(out) ? out : [out]).filter(Boolean).map((r) => ({
          check: c.name,
          ok: !!r.ok,
          message: String(r.message || ""),
          evidence: Number.isInteger(r.evidence) ? r.evidence : undefined,
        }));
      } catch (e) {
        results = [{ check: c.name, ok: false, message: `The check crashed: ${e.message}`, crashed: true }];
      }
      pick.checks = (pick.checks || []).concat(results);
      flagged += results.filter((r) => !r.ok).length;
    }
    report.push({ check: c.name, flagged });
  }
  return report;
}

module.exports = { loadIndex, evidenceLookup, loadChecks, runChecks };
