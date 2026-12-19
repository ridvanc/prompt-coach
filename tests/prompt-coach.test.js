const test = require("node:test");
const assert = require("node:assert");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const HOOK = path.join(__dirname, "..", "hooks", "prompt-coach.js");
const REPORT = path.join(__dirname, "..", "skills", "report", "report.js");
const CLEAN_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("PROMPT_COACH_")));

function run(prompt, cwd, env = {}) {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ prompt, cwd, session_id: "s" }),
    env: { ...CLEAN_ENV, ...env },
    encoding: "utf8"
  });
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : "";
}

function tempDir(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coach-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

const LONG = "add a status filter to the orders list please";

test("short replies, commands and approvals are skipped", () => {
  const dir = tempDir();
  assert.strictEqual(run("ok", dir), "");
  assert.strictEqual(run("/plugin list everything here", dir), "");
  assert.strictEqual(run("continue with that change now", dir), "");
  assert.strictEqual(run("go with the coach version please", dir), "");
});

test("backend files pick backend rules, package.json picks UI rules", () => {
  assert.match(run(LONG, tempDir({ "App.csproj": "" })), /new or changed endpoint/);
  assert.match(run(LONG, tempDir({ "package.json": "{}" })), /4b\. Screen details/);
});

test("PROMPT_COACH_MATCH limits the folders", () => {
  const dir = tempDir();
  assert.strictEqual(run(LONG, dir, { PROMPT_COACH_MATCH: "nothing-like-this" }), "");
  assert.notStrictEqual(run(LONG, dir, { PROMPT_COACH_MATCH: path.basename(dir) }), "");
});

test("Turkish labels follow the prompt or PROMPT_COACH_LANG", () => {
  const dir = tempDir();
  assert.match(run("sipariş listesine durum filtresi ekle şimdi", dir), /Coach notu/);
  assert.match(run(LONG, dir, { PROMPT_COACH_LANG: "Turkish" }), /Coach böyle yazardı/);
  assert.match(run(LONG, dir), /Coach note/);
});

test("project rules come from the nearest .claude/prompt-coach.md up to the git root", () => {
  const root = tempDir({ ".git/HEAD": "", ".claude/prompt-coach.md": "7. Every list has a CSV export." });
  const sub = path.join(root, "src", "app");
  fs.mkdirSync(sub, { recursive: true });
  const out = run(LONG, sub);
  assert.match(out, /Project rules from/);
  assert.match(out, /Every list has a CSV export/);
});

test("project rules above the git root are ignored", () => {
  const outer = tempDir({ ".claude/prompt-coach.md": "7. Outside rule." });
  const repo = path.join(outer, "repo");
  fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
  assert.doesNotMatch(run(LONG, repo), /Outside rule/);
});

test("long project rules are cut", () => {
  const dir = tempDir({ ".git/HEAD": "", ".claude/prompt-coach.md": "x".repeat(6000) });
  const out = run(LONG, dir);
  assert.ok(out.length < 4000 + 6000);
  assert.match(out, /x\n\.\.\./);
});

test("modes change when the note and the rewrite appear", () => {
  const dir = tempDir();
  assert.match(run(LONG, dir), /Always start your reply/);
  assert.match(run(LONG, dir), /If two or more points/);
  const quiet = run(LONG, dir, { PROMPT_COACH_MODE: "quiet" });
  assert.match(quiet, /only when two or more points/);
  assert.doesNotMatch(quiet, /Always start your reply/);
  assert.match(run(LONG, dir, { PROMPT_COACH_MODE: "strict" }), /Unless the prompt already covers every point/);
  assert.match(run(LONG, dir, { PROMPT_COACH_MODE: "bogus" }), /If two or more points/);
});

test("direct skips the question in every mode", () => {
  const dir = tempDir();
  for (const m of ["normal", "quiet", "strict"]) {
    const out = run("direct " + LONG, dir, { PROMPT_COACH_MODE: m });
    assert.match(out, /do the work without asking/);
    assert.doesNotMatch(out, /AskUserQuestion/);
  }
});

test("logging writes only when PROMPT_COACH_LOG=1", () => {
  const home = tempDir();
  const env = { HOME: home, USERPROFILE: home };
  run(LONG, home, env);
  assert.ok(!fs.existsSync(path.join(home, ".claude", "prompt-coach", "prompts.jsonl")));
  run(LONG, home, { ...env, PROMPT_COACH_LOG: "1" });
  assert.ok(fs.existsSync(path.join(home, ".claude", "prompt-coach", "prompts.jsonl")));
});

function report(home, args = []) {
  const r = spawnSync(process.execPath, [REPORT, ...args], { env: { ...CLEAN_ENV, HOME: home, USERPROFILE: home }, encoding: "utf8" });
  return JSON.parse(r.stdout);
}

test("report says no-log when logging never ran", () => {
  assert.strictEqual(report(tempDir()).error, "no-log");
});

test("report groups by week and filters days, folder and short prompts", () => {
  const home = tempDir();
  const dir = path.join(home, ".claude", "prompt-coach");
  fs.mkdirSync(dir, { recursive: true });
  const now = Date.now();
  const rows = [
    { t: new Date(now - 2 * 86400000).toISOString(), cwd: "/p/shop-ui", prompt: LONG },
    { t: new Date(now - 1 * 86400000).toISOString(), cwd: "/p/shop-api", prompt: LONG + " and the api" },
    { t: new Date(now - 1 * 86400000).toISOString(), cwd: "/p/shop-ui", prompt: "ok" },
    { t: new Date(now - 90 * 86400000).toISOString(), cwd: "/p/shop-ui", prompt: LONG }
  ];
  fs.writeFileSync(path.join(dir, "prompts.jsonl"), rows.map(r => JSON.stringify(r)).join("\n") + "\nnot json\n");
  const all = report(home);
  assert.strictEqual(all.total, 2);
  assert.strictEqual(all.weeks.reduce((s, w) => s + w.prompts, 0), 2);
  assert.strictEqual(report(home, ["--match", "api"]).total, 1);
  assert.strictEqual(report(home, ["--days", "120"]).total, 3);
  assert.strictEqual(report(home, ["--limit", "1"]).sample.length, 1);
});
