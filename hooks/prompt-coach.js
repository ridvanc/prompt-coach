const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { skipReason, isDirect, toggle, maskSecrets, appendLog, LABELS } = require("./shared");

// ---------- settings: environment, then the project's .claude/prompt-coach.md, then ~/.claude/prompt-coach.md ----------

const RULES_LIMIT = 4000;
const SETTING_KEYS = ["mode", "side", "lang", "commit"];

function cut(text) {
  if (text.length <= RULES_LIMIT) return text;
  const head = text.slice(0, RULES_LIMIT);
  const lineEnd = head.lastIndexOf("\n");
  return (lineEnd > RULES_LIMIT / 2 ? head.slice(0, lineEnd) : head) + "\n...";
}

// A rules file may start with front matter holding settings, e.g. "---\nmode: quiet\nside: backend\n---".
function readRules(file) {
  let text;
  try { text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""); } catch { return null; }
  const settings = {};
  const fm = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (fm) {
    for (const line of fm[1].split(/\r?\n/)) {
      const m = /^\s*([A-Za-z]+)\s*:\s*(.*?)\s*$/.exec(line);
      if (m && SETTING_KEYS.includes(m[1].toLowerCase())) settings[m[1].toLowerCase()] = m[2].replace(/^(["'])(.*)\1$/, "$2");
    }
    text = text.slice(fm[0].length);
  }
  text = text.trim();
  return { file, settings, text: text ? cut(text) : "" };
}

function personalRules() {
  return readRules(path.join(os.homedir(), ".claude", "prompt-coach.md"));
}

// The nearest .claude/prompt-coach.md from the working folder up to the git root (never the home folder: that one is personal).
function projectRules(cwd) {
  const home = path.resolve(os.homedir());
  let dir = cwd ? path.resolve(cwd) : "";
  for (let i = 0; dir && i < 12; i++) {
    if (dir === home) return null;
    const rules = readRules(path.join(dir, ".claude", "prompt-coach.md"));
    if (rules && (rules.text || Object.keys(rules.settings).length)) return rules;
    if (fs.existsSync(path.join(dir, ".git"))) return null;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

function settings(project, personal) {
  const pick = key => String(process.env[`PROMPT_COACH_${key.toUpperCase()}`] || (project && project.settings[key]) || (personal && personal.settings[key]) || "").trim();
  const mode = pick("mode").toLowerCase();
  const side = pick("side").toLowerCase();
  return {
    mode: ["quiet", "strict", "off"].includes(mode) ? mode : "normal",
    side: ["ui", "backend", "both"].includes(side) ? side : "",
    lang: pick("lang"),
    commit: pick("commit") || "a one-line commit message describing the user-visible behavior"
  };
}

// ---------- UI or backend ----------

const BACKEND_FILES = [/\.sln$/i, /\.csproj$/i, /^go\.mod$/, /^pom\.xml$/, /^build\.gradle(\.kts)?$/, /^pyproject\.toml$/, /^Cargo\.toml$/, /^composer\.json$/, /^Gemfile$/, /^requirements\.txt$/, /^mix\.exs$/];
const UI_PACKAGES = ["react", "react-dom", "vue", "svelte", "@sveltejs/kit", "@angular/core", "next", "nuxt", "solid-js", "preact", "astro", "@remix-run/react", "react-native", "expo", "lit", "ember-source", "@ionic/core", "jquery"];
const BACKEND_PACKAGES = ["express", "fastify", "koa", "@nestjs/core", "@hapi/hapi", "hapi", "hono", "@adonisjs/core", "restify", "@feathersjs/feathers", "sails", "@trpc/server", "@apollo/server", "apollo-server", "mongoose", "sequelize", "typeorm", "@prisma/client", "prisma", "knex", "pg", "mysql2"];
// Sub-folders a repository with both sides usually has; docs/ and examples/ are left out on purpose.
const SIDE_FOLDERS = ["frontend", "client", "web", "webapp", "ui", "app", "admin", "dashboard", "portal", "mobile", "backend", "server", "api", "worker"];
const GROUP_FOLDERS = ["apps", "packages", "services"];

function scan(dir) {
  const found = { ui: false, backend: false, pkg: false };
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return found; }
  if (names.some(n => BACKEND_FILES.some(r => r.test(n)))) found.backend = true;
  if (names.includes("package.json")) {
    found.pkg = true;
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
      const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies });
      if (deps.some(d => UI_PACKAGES.includes(d))) found.ui = true;
      if (deps.some(d => BACKEND_PACKAGES.includes(d))) found.backend = true;
    } catch {}
  }
  return found;
}

function subFolders(cwd) {
  const list = [];
  const dirs = parent => { try { return fs.readdirSync(parent, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch { return []; } };
  for (const name of dirs(cwd)) {
    if (SIDE_FOLDERS.includes(name.toLowerCase())) list.push(path.join(cwd, name));
    else if (GROUP_FOLDERS.includes(name.toLowerCase())) for (const child of dirs(path.join(cwd, name)).slice(0, 30)) list.push(path.join(cwd, name, child));
  }
  return list.slice(0, 40);
}

function detectSide(cwd, forced) {
  if (forced) return forced;
  const root = scan(cwd);
  let ui = root.ui, backend = root.backend;
  for (const dir of subFolders(cwd)) {
    const s = scan(dir);
    ui = ui || s.ui;
    backend = backend || s.backend;
  }
  if (ui && backend) return "both";
  if (ui) return "ui";
  if (backend) return "backend";
  if (root.pkg) return "ui";
  return /(api|backend|server|service)s?\b/i.test(path.basename(cwd)) ? "backend" : "ui";
}

// ---------- the checklist, sent once per session ----------

const COMMON = [
  "1. Behavior: who, in which state, sees what, can or cannot do what and why (not only the code change).",
  "2. Scope criterion: for 'look at the others too' or sweep requests, the rule that decides what is in and out, and how it stays enforced (a guard test with a justified exception list).",
  "3. Edge states: no permission, a user restricted to part of the data, empty data, waiting for approval, large data, errors, closed or disabled item (deactivate instead of delete, and what happens when it is reopened), someone else changed the record meanwhile (version conflict), two users creating the first record at once, double click or retry (nothing duplicated or written twice), parent selection changed or a slow answer arrives late.",
  "3b. Side effects: what else the step sends, loses, merges or recounts (other records, outputs, counts, folders), who is notified or mailed (only people allowed to open it; a timed-out run vs one the user stopped), and what the confirmation tells the user before it runs.",
  "3c. Scale: where search, filter and count run (at the source, before any cap or limit, so list, count, paging, export and scheduled report agree), the time budget of the request, and what moves to a background job (pending state, progress, result, failed items, refresh when done).",
  "3d. Words and numbers: system texts in the user's language while content values stay untranslated; limits, thresholds and day counts come from settings, never typed into text or code."
];

const backendPoints = commit => [
  "4. Design first: for a new or changed endpoint, the contract (request, response, status codes, permission, audit) and the screens that consume it are agreed before code; long work names its lock, retry and timeout.",
  `5. Done means: every item of the design or spec checked off (nothing 'left over from the design'), test for pure logic, tests isolated (no cache or mock shared between tests), query plan or index for a new list query, endpoint called for real with the result checked, migration and audit covered, ${commit}.`,
  "6. For questions and bug reports: the context Claude needs (endpoint or screen, record id, request, what happened, what was expected, log or error)."
];

const uiPoints = commit => [
  "4. Design first: for new visible UI, a state table or the list of affected screens is approved before code, including URL state (filters and tabs survive reload; a deep link is applied once and removed; on a tab change, searches, sort and columns that the new view lacks drop out; required filters survive Clear) and the unsaved-changes rule (prefilled values are not changes).",
  "4b. Screen details: while new data loads, old counts are not shown, and after an error they are cleared; values the current view hides are not sent; a total row equals the report total, not the sum of split rows; page sizes never exceed what the server returns; percentages round down (never 100% before complete), singular/plural and thousands separators; no raw id before options load; an action hidden by condition or permission keeps row alignment and leaves no empty slot; status columns stay pinned; long names are not cut without a tooltip.",
  `5. Done means: every item of the design checked off (nothing 'left over from the design'), test for pure logic, screen opened and critiqued from a screenshot, generated files (registries, API types) regenerated and committed, ${commit}.`,
  "6. For questions and bug reports: the context Claude needs (screen, record, what happened, what was expected)."
];

const isTurkish = lang => /^(tr|tr[-_]tr|turkish|türkçe|turkce)$/i.test(lang);
const quote = list => list.map(o => `'${o}'`).join(", ");

function labelRules(lang) {
  const l = lang && isTurkish(lang) ? LABELS.tr : LABELS.en;
  const rules = [
    `Coach note: one line '🧭 **${l.note}:** ...' (the compass emoji and the bold label exactly like that) naming the single most useful improvement to the prompt and how a stronger request would phrase that part.`,
    `Coach rewrite: '✍️ **${l.rewrite}**' and the rewritten prompt (at most 6 lines), filling gaps with your best guess from the code marked '${l.guess}', then AskUserQuestion with the options ${quote(l.options)}; proceed with the chosen version. If AskUserQuestion is not available (a non-interactive run), do not wait: proceed with the user's own version.`
  ];
  if (!lang) rules.push(`For a prompt written in Turkish use the Turkish labels exactly: '🧭 **${LABELS.tr.note}:**', '✍️ **${LABELS.tr.rewrite}**', '${LABELS.tr.guess}' and the options ${quote(LABELS.tr.options)}.`);
  rules.push(lang ? `Write the note and any rewrite in ${lang}.` : "Write the note and any rewrite in the language the prompt is written in.");
  return rules;
}

function checklist(side, cfg, project, personal) {
  const points = side === "backend" ? backendPoints(cfg.commit)
    : side === "ui" ? uiPoints(cfg.commit)
    : ["This repository has both UI and backend code: use the UI points for screen work and the backend points for API, data and job work.", "For UI work:", ...uiPoints(cfg.commit), "For backend and API work:", ...backendPoints(cfg.commit)];
  return [
    "Prompt coach (the user installed this to learn to write better requests). This checklist holds for the whole session; later prompts refer back to it.",
    ...COMMON,
    ...points,
    ...(project && project.text ? [`Project rules from ${project.file} (the team's own checks; judge prompts against them too, after the points above):`, project.text] : []),
    ...(personal && personal.text ? [`Personal rules from ${personal.file} (the user's own checks; judge prompts against them too):`, personal.text] : []),
    ...labelRules(cfg.lang),
    "Count a point as missing only when it matters for that request. For a reply to your own question, only note it when it changed scope or a decision. If a prompt approves an earlier coach suggestion or rewrite, that approved version is the request: do not judge the short approval and do not ask for more detail."
  ].join("\n");
}

// ---------- the part sent with every prompt ----------

function pointList(side) {
  const ui = "4 design first, 4b screen details, 5 done means, 6 context for questions and bugs";
  const be = "4 design first, 5 done means, 6 context for questions and bugs";
  return `1 behavior, 2 scope criterion, 3 edge states, 3b side effects, 3c scale, 3d words and numbers, ${side === "backend" ? be : ui}`;
}

function perPrompt(prompt, cfg, side, hasRules, fresh) {
  const intro = fresh
    ? "Prompt coach: judge this prompt against the checklist above."
    : `Prompt coach: judge this prompt against the coach checklist given earlier in this session (${pointList(side)}${hasRules ? ", then the project and personal rules" : ""}).`;
  const note = cfg.mode === "quiet"
    ? "Write the 🧭 coach note only when two or more points that matter for this request are missing; otherwise say nothing about the prompt and just do the work."
    : "Always start your reply with the 🧭 coach note. If the prompt is already good, say what made it good in a few words.";
  const gate = isDirect(prompt)
    ? "The prompt starts with 'direct' or 'direkt': do the work without asking (no rewrite, no question)."
    : cfg.mode === "strict"
      ? "Unless the prompt already covers every point that matters for this request, do not start the work: after the note, give the coach rewrite and ask."
      : cfg.mode === "quiet"
        ? "When you write the note, do not start the work: after it, give the coach rewrite and ask."
        : "If two or more points that matter for this request are missing, do not start the work: after the note, give the coach rewrite and ask. Otherwise proceed after the note.";
  return [intro, note, gate].join(" ");
}

// ---------- per-session state: which checklist this session has seen, and "coach off" ----------

const stateDir = () => path.join(os.tmpdir(), "prompt-coach");
function statePath(sessionId) {
  const id = String(sessionId || "").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100);
  return id ? path.join(stateDir(), `${id}.json`) : "";
}
function readState(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")) || {}; } catch { return {}; }
}
function writeState(file, state) {
  if (!file) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state));
  } catch {}
}

// After start, resume, /clear or compaction the checklist is no longer (fully) in context: send it again with the next prompt.
function sessionStart(input) {
  const file = statePath(input.session_id);
  if (file) {
    const state = readState(file);
    if (state.off) writeState(file, { off: true });
    else try { fs.unlinkSync(file); } catch {}
  }
  const dir = stateDir();
  try {
    for (const name of fs.readdirSync(dir)) {
      const f = path.join(dir, name);
      if (Date.now() - fs.statSync(f).mtimeMs > 7 * 86400000) fs.unlinkSync(f);
    }
  } catch {}
}

function userPrompt(input) {
  const prompt = String(input.prompt || "").trim();
  const cwd = String(input.cwd || process.cwd());
  const match = String(process.env.PROMPT_COACH_MATCH || "").toLowerCase();
  if ((match && !cwd.toLowerCase().includes(match)) || !prompt || prompt.startsWith("/")) return "";

  const project = projectRules(cwd);
  const personal = personalRules();
  const cfg = settings(project, personal);
  if (cfg.mode === "off") return "";

  const file = statePath(input.session_id);
  const state = file ? readState(file) : {};
  const t = file ? toggle(prompt) : "";
  if (t) {
    writeState(file, { ...state, off: t === "off" });
    return t === "off"
      ? "The user typed 'coach off': prompt-coach is now off for this session ('coach on' turns it back on). Confirm that in one short line in the prompt's language and do nothing else."
      : "The user typed 'coach on': prompt-coach is on again for this session. Confirm that in one short line in the prompt's language and do nothing else.";
  }
  if (state.off || skipReason(prompt)) return "";

  if (process.env.PROMPT_COACH_LOG === "1") {
    try { appendLog({ cwd, session: input.session_id, prompt: maskSecrets(prompt) }); } catch {}
  }

  const side = detectSide(cwd, cfg.side);
  const full = checklist(side, cfg, project, personal);
  const hash = crypto.createHash("sha1").update(full).digest("hex").slice(0, 16);
  const fresh = state.sent !== hash;
  if (fresh) writeState(file, { ...state, sent: hash });
  const hasRules = Boolean((project && project.text) || (personal && personal.text));
  return (fresh ? full + "\n" : "") + perPrompt(prompt, cfg, side, hasRules, fresh);
}

let raw = "";
process.stdin.on("data", c => raw += c).on("end", () => {
  let input;
  try { input = JSON.parse(raw); } catch { return; }
  const event = input.hook_event_name || "UserPromptSubmit";
  if (event === "SessionStart") return sessionStart(input);
  if (event === "Stop") return require("./track").stop(input);
  const context = userPrompt(input);
  if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: context } }));
});
