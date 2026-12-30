// Shared helpers for the networking scout tools. Node.js 18 or newer, no dependencies.
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const UA = "networking-scout-starter/1.0 (learning project)";
const p = (...parts) => path.join(ROOT, ...parts);

function args() {
  const out = {};
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith("--")) {
      const next = a[i + 1];
      if (next === undefined || next.startsWith("--")) out[a[i].slice(2)] = true;
      else { out[a[i].slice(2)] = next; i++; }
    }
  }
  return out;
}

function print(result) {
  console.log(JSON.stringify(result, null, 2));
}

function fail(message) {
  print({ ok: false, error: message });
  process.exit(1);
}

async function getJson(url, timeoutMs = 45000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": UA, Accept: "application/json" } });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      err.headers = res.headers;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

// The page in app/ reads plain scripts like `window.PLAN = {...};`, so it works when opened as a file.
function writeDataScript(file, name, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `window.${name} = ${JSON.stringify(data, null, 2)};\n`);
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·" };
function decodeEntities(s) {
  return String(s || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

// HTML to readable plain text: block tags become line breaks, list items become bullets.
function htmlToText(html) {
  let s = String(html || "");
  s = s.replace(/<\s*(script|style|head|noscript|svg)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, " ");
  s = s.replace(/<\s*li[^>]*>/gi, "\n• ");
  s = s.replace(/<\s*br\s*\/?>/gi, "\n");
  s = s.replace(/<\/\s*(p|div|h[1-6]|ul|ol|li|section|tr|a|button|nav|main|header|footer|article|aside|label)\s*>/gi, "\n");
  s = s.replace(/<[^>]+>/g, " ");
  s = decodeEntities(s);
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .filter((l, i, arr) => l || (arr[i - 1] && arr[i - 1].trim()))
    .join("\n")
    .trim();
}

const words = (q) => String(q || "").toLowerCase().split(/[\s,]+/).map((w) => w.trim()).filter(Boolean);

module.exports = { ROOT, p, args, print, fail, getJson, readJson, writeJson, writeDataScript, htmlToText, decodeEntities, words };
