// fetch_github: saves a public GitHub profile into me/github/ as text your scout can search.
// Usage: node tools/fetch-github.js --user <username> [--repos 15]
// Public data only, no token. GitHub allows about 60 requests an hour without one, so this reads
// the most recently updated repos (15 by default) and skips forks.
const fs = require("fs");
const { p, args, print, fail, getJson } = require("./lib/common");

const a = args();
const user = a.user && String(a.user).trim().replace(/^@/, "");
if (!user || !/^[A-Za-z0-9-]{1,39}$/.test(user)) fail("Give your GitHub username, for example --user octocat.");
const max = Math.min(parseInt(a.repos, 10) || 15, 25);
const API = "https://api.github.com";

async function get(url) {
  try {
    return await getJson(url);
  } catch (e) {
    if (e.status === 403 || e.status === 429) {
      const reset = e.headers && e.headers.get("x-ratelimit-reset");
      const when = reset ? new Date(+reset * 1000).toLocaleTimeString() : "in about an hour";
      fail(`GitHub's limit for requests without a token is used up. Try again after ${when}. What was saved so far is in me/github/.`);
    }
    if (e.status === 404) return null;
    throw e;
  }
}

async function readme(repo) {
  const r = await get(`${API}/repos/${user}/${repo}/readme`);
  if (!r || !r.content) return "";
  return Buffer.from(r.content, "base64").toString("utf8");
}

(async () => {
  const profile = await get(`${API}/users/${user}`);
  if (!profile) fail(`No GitHub user called ${user}.`);
  const repos = (await get(`${API}/users/${user}/repos?per_page=100&sort=pushed`)) || [];
  const own = repos.filter((r) => !r.fork).slice(0, max);

  const dir = p("me", "github");
  fs.mkdirSync(dir, { recursive: true });
  const lines = [
    `# GitHub: ${profile.login}`,
    "",
    profile.name ? `Name: ${profile.name}` : null,
    profile.bio ? `Bio: ${profile.bio}` : null,
    `Public repos: ${profile.public_repos}`,
    `Profile: ${profile.html_url}`,
    "",
    "## Repos",
  ].filter((l) => l !== null);

  const saved = [];
  for (const r of own) {
    const langs = (await get(`${API}/repos/${user}/${r.name}/languages`)) || {};
    const total = Object.values(langs).reduce((s, n) => s + n, 0) || 1;
    const langLine = Object.entries(langs).map(([k, n]) => `${k} ${Math.round((n / total) * 100)}%`).join(", ");
    const text = await readme(r.name);
    const file = `${r.name}.md`;
    fs.writeFileSync(
      `${dir}/${file}`,
      [
        `# ${r.name}`,
        "",
        `Repo: ${r.html_url}`,
        r.description ? `Description: ${r.description}` : null,
        langLine ? `Languages: ${langLine}` : null,
        r.topics && r.topics.length ? `Topics: ${r.topics.join(", ")}` : null,
        `Created: ${String(r.created_at).slice(0, 10)}. Last pushed: ${String(r.pushed_at).slice(0, 10)}. Stars: ${r.stargazers_count}.`,
        "",
        "## README",
        "",
        text.trim() || "(This repo has no README.)",
        "",
      ].filter((l) => l !== null).join("\n")
    );
    lines.push(`- ${r.name}: ${r.description || "no description"} (${langLine || "no languages detected"}) → github/${file}`);
    saved.push({ repo: r.name, languages: langLine, readme: !!text.trim() });
  }
  fs.writeFileSync(`${dir}/profile.md`, lines.join("\n") + "\n");
  print({
    ok: true,
    user: profile.login,
    savedRepos: saved.length,
    skippedForks: repos.filter((r) => r.fork).length,
    repos: saved,
    savedTo: "me/github/",
    next: "Read a few of these files. A repo with no README tells your scout almost nothing, so you may want to add a line about what you built.",
  });
})().catch((e) => fail(`Couldn't reach GitHub (${e.message}).`));
