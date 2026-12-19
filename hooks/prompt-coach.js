const fs = require("fs"), path = require("path"), os = require("os");

const SHORT_REPLY = /^(push|pushla|pusla|commit|tekrar dene|devam|evet|hay[ıi]r|tamam|ok|okay|yes|no|go|continue|retry|thanks|te[sş]ekk[üu]rler)\b/i;
const APPROVAL_START = /^(aynen|olur|onayl|[öo]yle yap|[öo]nerdi[gğ]in|dedi[gğ]in|coach|go with|use the coach|use your version|sounds good)/i;
const APPROVAL_WORD = /(coach|[öo]neri|dedi[gğ]i gibi|dedi[gğ]in gibi|[öo]yle yap|your version|as you said|suggested)/i;
const APPROVAL_VERB = /(yap|devam|onay|uygula|go|continue|apply|proceed)/i;
const DIRECT = /^(direkt|direct)\b/i;
const BACKEND_FILES = [/\.sln$/i, /\.csproj$/i, /^go\.mod$/, /^pom\.xml$/, /^build\.gradle(\.kts)?$/, /^pyproject\.toml$/, /^Cargo\.toml$/, /^composer\.json$/, /^Gemfile$/];

function detectSide(cwd) {
  const forced = String(process.env.PROMPT_COACH_SIDE || "").toLowerCase();
  if (forced === "ui" || forced === "backend") return forced;
  let names = [];
  try { names = fs.readdirSync(cwd); } catch {}
  if (names.some(n => BACKEND_FILES.some(r => r.test(n)))) return "backend";
  if (names.includes("package.json")) return "ui";
  return /(api|backend|server|service)s?\b/i.test(path.basename(cwd)) ? "backend" : "ui";
}

const RULES_LIMIT = 4000;

function projectRules(cwd) {
  let dir = cwd;
  for (let i = 0; dir && i < 12; i++) {
    const file = path.join(dir, ".claude", "prompt-coach.md");
    try {
      const text = fs.readFileSync(file, "utf8").trim();
      if (text) return { file, text: text.length > RULES_LIMIT ? text.slice(0, RULES_LIMIT) + "\n..." : text };
    } catch {}
    if (fs.existsSync(path.join(dir, ".git"))) return null;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}

function mode() {
  const m = String(process.env.PROMPT_COACH_MODE || "").toLowerCase();
  return m === "quiet" || m === "strict" ? m : "normal";
}

function labels(lang) {
  return /^(tr|turkish|türkçe|turkce)$/i.test(lang)
    ? { note: "Coach notu", rewrite: "Coach böyle yazardı:", guess: "(varsayım)", options: ["Coach versiyonuyla devam", "Benim yazdığımla devam", "Düzenleyip yazacağım"] }
    : { note: "Coach note", rewrite: "The coach would write:", guess: "(assumption)", options: ["Continue with the coach version", "Continue with mine", "I'll edit and resend"] };
}

let raw = "";
process.stdin.on("data", c => raw += c).on("end", () => {
  let input;
  try { input = JSON.parse(raw); } catch { return; }
  const prompt = String(input.prompt || "").trim();
  const cwd = String(input.cwd || "");
  const match = String(process.env.PROMPT_COACH_MATCH || "").toLowerCase();
  if ((match && !cwd.toLowerCase().includes(match)) || !prompt || prompt.startsWith("/")) return;
  if (process.env.PROMPT_COACH_LOG === "1") try {
    const dir = path.join(os.homedir(), ".claude", "prompt-coach");
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, "prompts.jsonl"), JSON.stringify({ t: new Date().toISOString(), cwd, session: input.session_id, prompt }) + "\n");
  } catch {}
  if (prompt.length < 15 || SHORT_REPLY.test(prompt)) return;
  if (APPROVAL_START.test(prompt) || (prompt.length < 120 && APPROVAL_WORD.test(prompt) && APPROVAL_VERB.test(prompt))) return;

  const backend = detectSide(cwd) === "backend";
  const direct = DIRECT.test(prompt);
  const lang = String(process.env.PROMPT_COACH_LANG || "").trim();
  const langRule = lang ? `Write the note and any rewrite in ${lang}.` : "Write the note and any rewrite in the language the prompt is written in.";
  const l = labels(lang || (/[çğıöşüÇĞİÖŞÜ]/.test(prompt) ? "tr" : "en"));
  const commit = process.env.PROMPT_COACH_COMMIT || "a one-line commit message describing the user-visible behavior";
  const rules = projectRules(cwd);
  const m = mode();
  const noteRule = m === "quiet"
    ? `Write the line '🧭 **${l.note}:** ...' (the compass emoji and the bold label exactly like that) only when two or more points that matter for this request are missing; otherwise say nothing about the prompt and just do the work. When you write it, it names the single most useful improvement and how a stronger request would phrase that part.`
    : `Always start your reply with one line '🧭 **${l.note}:** ...' (the compass emoji and the bold label exactly like that) naming the single most useful improvement to this prompt and how a stronger request would phrase that part.`;
  const rewriteRule = `write '✍️ **${l.rewrite}**' with the rewritten prompt (at most 6 lines), filling gaps with your best guess from the code marked '${l.guess}', then call AskUserQuestion with the options '${l.options[0]}', '${l.options[1]}' and '${l.options[2]}', and proceed with the chosen version.`;
  const gate = direct
    ? "The prompt starts with 'direct' or 'direkt': give the note, then do the work without asking."
    : m === "strict"
      ? `Unless the prompt already covers every point that matters for this request, do not start the work: after the note, ${rewriteRule}`
      : `If two or more points that matter for this request are missing, do not start the work: after the note, ${rewriteRule} Otherwise proceed after the note.`;

  const context = [
    "Prompt coach (the user installed this to learn to write better requests; it runs on every prompt). Judge the prompt against:",
    "1. Behavior: who, in which state, sees what, can or cannot do what and why (not only the code change).",
    "2. Scope criterion: for 'look at the others too' or sweep requests, the rule that decides what is in and out, and how it stays enforced (a guard test with a justified exception list).",
    "3. Edge states: no permission, a user restricted to part of the data, empty data, waiting for approval, large data, errors, closed or disabled item (deactivate instead of delete, and what happens when it is reopened), someone else changed the record meanwhile (version conflict), two users creating the first record at once, double click or retry (nothing duplicated or written twice), parent selection changed or a slow answer arrives late.",
    "3b. Side effects: what else the step sends, loses, merges or recounts (other records, outputs, counts, folders), who is notified or mailed (only people allowed to open it; a timed-out run vs one the user stopped), and what the confirmation tells the user before it runs.",
    "3c. Scale: where search, filter and count run (at the source, before any cap or limit, so list, count, paging, export and scheduled report agree), the time budget of the request, and what moves to a background job (pending state, progress, result, failed items, refresh when done).",
    "3d. Words and numbers: system texts in the user's language while content values stay untranslated; limits, thresholds and day counts come from settings, never typed into text or code.",
    ...(backend ? [
      "4. Design first: for a new or changed endpoint, the contract (request, response, status codes, permission, audit) and the screens that consume it are agreed before code; long work names its lock, retry and timeout.",
      `5. Done means: every item of the design or spec checked off (nothing 'left over from the design'), test for pure logic, tests isolated (no cache or mock shared between tests), query plan or index for a new list query, endpoint called for real with the result checked, migration and audit covered, ${commit}.`,
      "6. For questions and bug reports: the context Claude needs (endpoint or screen, record id, request, what happened, what was expected, log or error)."
    ] : [
      "4. Design first: for new visible UI, a state table or the list of affected screens is approved before code, including URL state (filters and tabs survive reload; a deep link is applied once and removed; on a tab change, searches, sort and columns that the new view lacks drop out; required filters survive Clear) and the unsaved-changes rule (prefilled values are not changes).",
      "4b. Screen details: while new data loads, old counts are not shown, and after an error they are cleared; values the current view hides are not sent; a total row equals the report total, not the sum of split rows; page sizes never exceed what the server returns; percentages round down (never 100% before complete), singular/plural and thousands separators; no raw id before options load; an action hidden by condition or permission keeps row alignment and leaves no empty slot; status columns stay pinned; long names are not cut without a tooltip.",
      `5. Done means: every item of the design checked off (nothing 'left over from the design'), test for pure logic, screen opened and critiqued from a screenshot, generated files (registries, API types) regenerated and committed, ${commit}.`,
      "6. For questions and bug reports: the context Claude needs (screen, record, what happened, what was expected)."
    ]),
    ...(rules ? [`Project rules from ${rules.file} (the team's own checks; judge the prompt against them too, after the points above):`, rules.text] : []),
    `${noteRule} ${langRule}${m === "quiet" ? "" : " If the prompt is already good, say what made it good in a few words."} For a reply to your own question, only note it when it changed scope or a decision. If the prompt approves an earlier coach suggestion or rewrite, that approved version is the request: do not judge the short approval and do not ask for more detail.`,
    gate
  ].join("\n");
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: context } }));
});
