const test = require("node:test");
const assert = require("node:assert");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const HOOK = path.join(__dirname, "..", "hooks", "prompt-coach.js");
const REPORT = path.join(__dirname, "..", "skills", "report", "report.js");
const CLEAN_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("PROMPT_COACH_")));

function tempDir(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coach-"));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

// Every hook run gets its own home and temp folder unless a test passes one, so nothing leaks between tests
// or from the machine's own ~/.claude/prompt-coach.md.
function sandbox(env = {}) {
  const home = env.HOME || tempDir();
  const tmp = env.TMPDIR || tempDir();
  return { ...CLEAN_ENV, HOME: home, USERPROFILE: home, TMPDIR: tmp, TEMP: tmp, TMP: tmp, ...env };
}

let sessions = 0;
function hook(input, env) {
  return spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), env, encoding: "utf8" });
}

function run(prompt, cwd, env = {}, session = `test-${process.pid}-${++sessions}`) {
  const r = hook({ hook_event_name: "UserPromptSubmit", prompt, cwd, session_id: session }, sandbox(env));
  assert.strictEqual(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : "";
}

const LONG = "add a status filter to the orders list please";

test("short replies, commands and approvals are skipped", () => {
  const dir = tempDir();
  for (const p of [
    "ok", "evet", "tamam devam", "/plugin list everything here", "continue with that change now",
    "go with the coach version please", "Aynen, öyle yap", "Önerdiğin gibi devam et", "Coach versiyonuyla devam",
    "use your version and continue", "Onaylıyorum, uygulayalım"
  ]) assert.strictEqual(run(p, dir), "", p);
});

test("long requests that start like a short reply or mention approval words are judged", () => {
  const dir = tempDir();
  for (const p of [
    "go through every endpoint in the orders service and add pagination with a page size from settings",
    "no, the export should also follow the new status filter and the count has to match the list",
    "ok so here is the plan: rebuild the invoice screen with a state table, empty state and permissions",
    "continue with the refactor but also handle the empty state and the no-permission case on the orders page",
    "Evet ama şunu da ekle: onay bekleyen siparişler listede ayrı bir sekmede görünsün ve sayaç doğru olsun",
    "Tamam şimdi fatura ekranına toplu silme ekle, silinen kayıtlar geri alınabilsin",
    "Onaylama ekranına iptal butonu ekle, iptal edilen talepler listede gri görünsün",
    "Add a suggested products widget to the category page",
    "Ana sayfaya ürün önerileri bölümü ekle, kategoriye göre"
  ]) assert.match(run(p, dir), /Prompt coach/, p);
});

test("direct skips the question in every mode, but not when 'direct' is the verb or the adjective", () => {
  const dir = tempDir();
  for (const m of ["normal", "quiet", "strict"]) {
    for (const p of ["direct " + LONG, "direkt sipariş listesine durum filtresi ekle", "direct: " + LONG]) {
      const out = run(p, dir, { PROMPT_COACH_MODE: m });
      assert.match(out, /do the work without asking/, p);
      assert.doesNotMatch(out, /do not start the work/, p);
    }
  }
  for (const p of ["Direct users to the login page when their session expires", "Direkt ödeme seçeneği ekle, kartla ödemenin yanına"]) {
    assert.doesNotMatch(run(p, dir), /do the work without asking/, p);
  }
});

test("backend files and packages pick backend rules, UI packages pick UI rules, both pick both", () => {
  const backend = /new or changed endpoint/, ui = /4b\. Screen details/;
  assert.match(run(LONG, tempDir({ "App.csproj": "" })), backend);
  assert.match(run(LONG, tempDir({ "package.json": "{}" })), ui);
  assert.match(run(LONG, tempDir({ "package.json": JSON.stringify({ dependencies: { react: "18" } }) })), ui);
  const express = run(LONG, tempDir({ "package.json": JSON.stringify({ dependencies: { express: "4" } }) }));
  assert.match(express, backend);
  assert.doesNotMatch(express, ui);
  const mono = run(LONG, tempDir({ "web/package.json": JSON.stringify({ dependencies: { vue: "3" } }), "api/go.mod": "module api" }));
  assert.match(mono, /both UI and backend code/);
  assert.match(mono, backend);
  assert.match(mono, ui);
  assert.doesNotMatch(run(LONG, tempDir({ "go.mod": "", "docs/package.json": JSON.stringify({ dependencies: { react: "18" } }) })), ui);
  assert.match(run(LONG, tempDir(), { PROMPT_COACH_SIDE: "both" }), /both UI and backend code/);
});

test("PROMPT_COACH_MATCH limits the folders", () => {
  const dir = tempDir();
  assert.strictEqual(run(LONG, dir, { PROMPT_COACH_MATCH: "nothing-like-this" }), "");
  assert.notStrictEqual(run(LONG, dir, { PROMPT_COACH_MATCH: path.basename(dir) }), "");
});

test("labels: Turkish for a Turkish prompt, chosen by Claude; PROMPT_COACH_LANG fixes them", () => {
  const dir = tempDir();
  const en = run(LONG, dir);
  assert.match(en, /Coach note/);
  assert.match(en, /For a prompt written in Turkish use the Turkish labels/);
  assert.match(en, /Coach notu/);
  // The checklist does not change with the prompt's language, so it is not sent again when the user switches.
  assert.strictEqual(run("sipariş listesine durum filtresi ekle şimdi", dir), en);
  assert.strictEqual(run("Füge dem Bestellformular ein Lieferdatum hinzu, bitte mit Prüfung", dir), en);
  for (const lang of ["Turkish", "tr-TR", "Türkçe"]) {
    const tr = run(LONG, dir, { PROMPT_COACH_LANG: lang });
    assert.match(tr, /Coach böyle yazardı/, lang);
    assert.doesNotMatch(tr, /The coach would write/, lang);
  }
  const de = run(LONG, dir, { PROMPT_COACH_LANG: "German" });
  assert.match(de, /Write the note and any rewrite in German/);
  assert.match(de, /The coach would write/);
});

test("the checklist is sent once per session, a short reminder after that", () => {
  const dir = tempDir({ ".git/HEAD": "", ".claude/prompt-coach.md": "7. Every list has a CSV export." });
  const env = sandbox();
  const first = run(LONG, dir, env, "same");
  const second = run(LONG + " and sort by date", dir, env, "same");
  assert.match(first, /1\. Behavior: who/);
  assert.match(first, /Every list has a CSV export/);
  assert.doesNotMatch(second, /1\. Behavior: who/);
  assert.doesNotMatch(second, /CSV export/);
  assert.match(second, /checklist given earlier in this session \(1 behavior.*then the project and personal rules\)/);
  assert.match(second, /Always start your reply/);
  assert.ok(second.length < 800, `reminder is ${second.length} chars`);
  // A changed rules file or a new side sends the full checklist again.
  fs.writeFileSync(path.join(dir, ".claude", "prompt-coach.md"), "7. Every list has an Excel export.");
  assert.match(run(LONG, dir, env, "same"), /Every list has an Excel export/);
  assert.doesNotMatch(run(LONG, dir, env, "same"), /Excel export/);
});

test("compaction, resume and /clear send the checklist again", () => {
  const dir = tempDir();
  const env = sandbox();
  run(LONG, dir, env, "s1");
  assert.doesNotMatch(run(LONG, dir, env, "s1"), /1\. Behavior: who/);
  for (const source of ["compact", "resume", "clear"]) {
    assert.strictEqual(hook({ hook_event_name: "SessionStart", source, session_id: "s1", cwd: dir }, env).stdout, "");
    assert.match(run(LONG, dir, env, "s1"), /1\. Behavior: who/, source);
  }
});

test("'coach off' and 'coach on' work for the session, and survive compaction", () => {
  const dir = tempDir();
  const env = sandbox();
  assert.match(run("coach off", dir, env, "t1"), /now off for this session/);
  assert.strictEqual(run(LONG, dir, env, "t1"), "");
  assert.notStrictEqual(run(LONG, dir, env, "t2"), "");
  hook({ hook_event_name: "SessionStart", source: "compact", session_id: "t1", cwd: dir }, env);
  assert.strictEqual(run(LONG, dir, env, "t1"), "");
  assert.match(run("koç aç", dir, env, "t1"), /on again/);
  assert.match(run(LONG, dir, env, "t1"), /1\. Behavior: who/);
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

test("personal rules come from ~/.claude/prompt-coach.md, once", () => {
  const home = tempDir({ ".claude/prompt-coach.md": "8. Money always shows its currency." });
  const inHome = path.join(home, "work", "shop");
  fs.mkdirSync(inHome, { recursive: true });
  const out = run(LONG, inHome, { HOME: home });
  assert.match(out, /Personal rules from/);
  assert.doesNotMatch(out, /Project rules from/);
  assert.strictEqual(out.split("Money always shows its currency").length, 2);
});

test("front matter in the rules file sets mode, side and language; the environment wins", () => {
  const dir = tempDir({ ".git/HEAD": "", ".claude/prompt-coach.md": "---\nmode: quiet\nside: backend\nlang: Turkish\n---\n7. Team rule." });
  const out = run(LONG, dir);
  assert.match(out, /only when two or more points/);
  assert.match(out, /new or changed endpoint/);
  assert.match(out, /Coach böyle yazardı/);
  assert.match(out, /7\. Team rule\./);
  assert.doesNotMatch(out, /mode: quiet/);
  assert.match(run(LONG, dir, { PROMPT_COACH_MODE: "strict" }), /Unless the prompt already covers every point/);
  assert.strictEqual(run(LONG, tempDir({ ".git/HEAD": "", ".claude/prompt-coach.md": "---\nmode: off\n---\n" })), "");
});

test("long project rules are cut at a line end", () => {
  const dir = tempDir({ ".git/HEAD": "", ".claude/prompt-coach.md": "x".repeat(6000) });
  const out = run(LONG, dir);
  assert.ok(out.length < 4000 + 6000);
  assert.match(out, /x\n\.\.\./);
  const lines = Array.from({ length: 200 }, (_, i) => `${i + 7}. Rule number ${i + 7} for the team.`).join("\n");
  const cutOut = run(LONG, tempDir({ ".git/HEAD": "", ".claude/prompt-coach.md": lines }));
  assert.match(cutOut, /for the team\.\n\.\.\./);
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
  assert.strictEqual(run(LONG, dir, { PROMPT_COACH_MODE: "off" }), "");
});

test("a run with no one to answer proceeds instead of waiting", () => {
  assert.match(run(LONG, tempDir()), /If AskUserQuestion is not available \(a non-interactive run\), do not wait/);
});

function readLog(home) {
  const file = path.join(home, ".claude", "prompt-coach", "prompts.jsonl");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)) : null;
}

test("logging writes only when PROMPT_COACH_LOG=1, and only prompts the coach judges", () => {
  const home = tempDir();
  run(LONG, home, { HOME: home });
  assert.strictEqual(readLog(home), null);
  run(LONG, home, { HOME: home, PROMPT_COACH_LOG: "1" });
  run("ok", home, { HOME: home, PROMPT_COACH_LOG: "1" });
  run("go with the coach version please", home, { HOME: home, PROMPT_COACH_LOG: "1" });
  run(LONG, home, { HOME: home, PROMPT_COACH_LOG: "1", PROMPT_COACH_MODE: "off" });
  assert.deepStrictEqual(readLog(home).map(r => r.prompt), [LONG]);
});

test("secrets are masked before a prompt is logged", () => {
  const home = tempDir();
  const secret = [
    "use sk-ant-api03-abcdefghijklmnopqrstuvwxyz and ghp_abcdefghijklmnopqrstuvwxyz123456",
    "AKIAABCDEFGHIJKLMNOP, password=hunter2hunter2, postgres://app:s3cr3tpass@db:5432/shop",
    "Authorization: Bearer abcdefghijklmnopqrstuvwxyz0123"
  ].join(" ");
  run(secret, home, { HOME: home, PROMPT_COACH_LOG: "1" });
  const logged = readLog(home)[0].prompt;
  for (const s of ["sk-ant-api03", "ghp_", "AKIAABCD", "hunter2", "s3cr3tpass", "abcdefghijklmnopqrstuvwxyz0123"]) assert.ok(!logged.includes(s), s);
  assert.match(logged, /password=\[redacted\]/);
  assert.match(logged, /postgres:\/\/app:\[redacted\]@db/);
});

test("PROMPT_COACH_LOG_DAYS drops old lines; without it nothing is dropped", () => {
  const home = tempDir();
  const dir = path.join(home, ".claude", "prompt-coach");
  fs.mkdirSync(dir, { recursive: true });
  const old = JSON.stringify({ t: new Date(Date.now() - 200 * 86400000).toISOString(), cwd: "/p", prompt: "old " + LONG });
  fs.writeFileSync(path.join(dir, "prompts.jsonl"), old + "\n");
  run(LONG, home, { HOME: home, PROMPT_COACH_LOG: "1" });
  assert.strictEqual(readLog(home).length, 2);
  run(LONG, home, { HOME: home, PROMPT_COACH_LOG: "1", PROMPT_COACH_LOG_DAYS: "90" });
  assert.deepStrictEqual(readLog(home).map(r => r.prompt), [LONG, LONG]);
});

function transcript(entries) {
  const file = path.join(tempDir(), "t.jsonl");
  fs.writeFileSync(file, entries.map(e => JSON.stringify(e)).join("\n") + "\n");
  return file;
}

const said = (text, extra = {}) => ({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text }] }, ...extra });

test("the Stop hook logs the coach note, the rewrite and the option the user picked", () => {
  const home = tempDir();
  const file = transcript([
    { type: "user", promptId: "p0", message: { role: "user", content: "an earlier prompt that is not this turn" } },
    said("🧭 **Coach note:** an older note"),
    { type: "user", promptId: "p1", message: { role: "user", content: LONG } },
    { type: "attachment", attachment: { type: "hook_additional_context" } },
    said("🧭 **Coach note:** Say who sees the filter and what an empty result shows.\n\n✍️ **The coach would write:**\nAdd a status filter..."),
    { type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", id: "q1", name: "AskUserQuestion", input: { questions: [{ question: "Which version?", options: [{ label: "Continue with the coach version" }, { label: "Continue with mine" }, { label: "I'll edit and resend" }] }] } }] } },
    { type: "user", promptId: "p1", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "q1", content: 'User has answered your questions: "Which version?"="Continue with the coach version".' }] } },
    said("Done.")
  ]);
  const env = sandbox({ HOME: home, PROMPT_COACH_LOG: "1" });
  hook({ hook_event_name: "Stop", session_id: "s", prompt_id: "p1", transcript_path: file, cwd: "/p/shop", stop_hook_active: false }, env);
  const [entry] = readLog(home);
  assert.strictEqual(entry.note, "Say who sees the filter and what an empty result shows.");
  assert.strictEqual(entry.rewrite, true);
  assert.strictEqual(entry.choice, "coach");

  const home2 = tempDir();
  const plain = transcript([{ type: "user", promptId: "p2", message: { role: "user", content: LONG } }, said("🧭 **Coach notu:** İyi bir istek: kim, ne görür belli."), said("Bitti.")]);
  hook({ hook_event_name: "Stop", session_id: "s", prompt_id: "p2", transcript_path: plain, cwd: "/p" }, sandbox({ HOME: home2, PROMPT_COACH_LOG: "1" }));
  assert.deepStrictEqual(readLog(home2).map(r => [r.note, r.rewrite, r.choice]), [["İyi bir istek: kim, ne görür belli.", false, undefined]]);

  // Without logging, or for a turn with no coach note, nothing is written.
  const home3 = tempDir();
  hook({ hook_event_name: "Stop", session_id: "s", prompt_id: "p1", transcript_path: file, cwd: "/p" }, sandbox({ HOME: home3 }));
  hook({ hook_event_name: "Stop", session_id: "s", prompt_id: "p3", transcript_path: transcript([{ type: "user", promptId: "p3", message: { role: "user", content: "ok" } }, said("Pushed.")]), cwd: "/p" }, sandbox({ HOME: home3, PROMPT_COACH_LOG: "1" }));
  assert.strictEqual(readLog(home3), null);
});

test("the picked option is read from the answer, not from the options the question lists", () => {
  const { summarize } = require("../hooks/track");
  const ask = (id, result) => [
    { type: "assistant", message: { content: [{ type: "tool_use", id, name: "AskUserQuestion", input: { questions: [{ options: [{ label: "Coach versiyonuyla devam" }, { label: "Benim yazdığımla devam" }, { label: "Düzenleyip yazacağım" }] }] } }] } },
    { type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, content: result }] } }
  ];
  assert.strictEqual(summarize(ask("a", 'Options: Coach versiyonuyla devam / Benim yazdığımla devam. "Hangisi?"="Benim yazdığımla devam"')).choice, "mine");
  assert.strictEqual(summarize(ask("b", [{ type: "text", text: "Düzenleyip yazacağım" }])).choice, "edit");
  assert.strictEqual(summarize(ask("c", '"Hangisi?"="Önce testleri yaz"')).choice, "other");
  // A question that does not offer the coach options is not the coach's question.
  const other = [
    { type: "assistant", message: { content: [{ type: "tool_use", id: "d", name: "AskUserQuestion", input: { questions: [{ options: [{ label: "Postgres" }, { label: "SQLite" }] }] } }] } },
    { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "d", content: '"DB?"="Postgres"' }] } }
  ];
  assert.strictEqual(summarize(other).choice, "");
});

function report(home, args = []) {
  const r = spawnSync(process.execPath, [REPORT, ...args], { env: { ...CLEAN_ENV, HOME: home, USERPROFILE: home }, encoding: "utf8" });
  assert.strictEqual(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

function writeLog(home, rows) {
  const dir = path.join(home, ".claude", "prompt-coach");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "prompts.jsonl"), rows.map(r => JSON.stringify(r)).join("\n") + "\nnot json\n");
}

test("report says no-log when logging never ran", () => {
  assert.strictEqual(report(tempDir()).error, "no-log");
});

test("report groups by week and filters days, folder, short prompts and approvals", () => {
  const home = tempDir();
  const now = Date.now();
  writeLog(home, [
    { t: new Date(now - 2 * 86400000).toISOString(), cwd: "/p/shop-ui", prompt: LONG },
    { t: new Date(now - 1 * 86400000).toISOString(), cwd: "/p/shop-api", prompt: LONG + " and the api" },
    { t: new Date(now - 1 * 86400000).toISOString(), cwd: "/p/shop-ui", prompt: "ok" },
    { t: new Date(now - 1 * 86400000).toISOString(), cwd: "/p/shop-ui", prompt: "go with the coach version please" },
    { t: new Date(now - 90 * 86400000).toISOString(), cwd: "/p/shop-ui", prompt: LONG }
  ]);
  const all = report(home);
  assert.strictEqual(all.total, 2);
  assert.strictEqual(all.weeks.reduce((s, w) => s + w.prompts, 0), 2);
  assert.strictEqual(all.coach, undefined);
  assert.strictEqual(report(home, ["--match", "api"]).total, 1);
  assert.strictEqual(report(home, ["--days", "120"]).total, 3);
  assert.strictEqual(report(home, ["--limit", "1"]).sample.length, 1);
});

test("report sample covers every week, not only the last days", () => {
  const home = tempDir();
  const rows = [];
  for (let d = 27; d >= 0; d--) for (let i = 0; i < 6; i++) rows.push({ t: new Date(Date.now() - d * 86400000 - i * 60000).toISOString(), cwd: "/p/x", prompt: `${LONG} number ${d}-${i}` });
  writeLog(home, rows);
  const out = report(home);
  assert.strictEqual(out.total, 168);
  assert.strictEqual(out.sample.length, 60);
  assert.deepStrictEqual([...new Set(out.sample.map(s => s.week))], out.weeks.map(w => w.week));
});

test("report adds the coach's own notes, rewrites and choices when the Stop hook logged them", () => {
  const home = tempDir();
  const t = days => new Date(Date.now() - days * 86400000).toISOString();
  writeLog(home, [
    { t: t(3), cwd: "/p", prompt: LONG },
    { t: t(3), cwd: "/p", session: "s", note: "Say what an empty list shows.", rewrite: true, choice: "coach" },
    { t: t(2), cwd: "/p", prompt: LONG + " with sk-ant-api03-abcdefghijklmnopqrstuvwxyz" },
    { t: t(2), cwd: "/p", session: "s", note: "Good: who and what are clear.", rewrite: false }
  ]);
  const out = report(home);
  assert.strictEqual(out.total, 2);
  assert.strictEqual(out.coach.notes, 2);
  assert.strictEqual(out.coach.rewrites, 1);
  assert.deepStrictEqual(out.coach.choices, { coach: 1 });
  assert.strictEqual(out.weeks.reduce((s, w) => s + w.rewrites, 0), 1);
  assert.ok(out.sample.every(s => !s.prompt.includes("sk-ant")));
});
