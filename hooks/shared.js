// Shared by the hook (prompt-coach.js, track.js) and the report (skills/report/report.js).
const fs = require("fs"), path = require("path"), os = require("os");

// "Whole word" without \b, which only knows ASCII letters and misses ç, ğ, ı, ö, ş, ü.
const NOT_WORD = "[\\p{L}\\p{N}_]";
const wholeWord = src => new RegExp(`(?<!${NOT_WORD})(?:${src})(?!${NOT_WORD})`, "iu");

const MIN_LENGTH = 15;
const SHORT_REPLY_MAX = 40;
const APPROVAL_MAX = 120;

// A short reply only when the whole prompt is short: "no, the export must follow the filter too..." is a request.
const SHORT_REPLY = new RegExp(`^(push|pushla|pusla|commit|tekrar dene|devam|evet|hay[ıi]r|tamam|ok|okay|yes|no|go|continue|retry|thanks|te[sş]ekk[üu]rler)(?!${NOT_WORD})`, "iu");
// Approval openers. Bare "onay"/"onayl..." is left out: "Onaylama ekranına..." is a feature request.
const APPROVAL_START = new RegExp(`^(aynen|olur|onayl[ıi]yorum|onaylad[ıi]m|[öo]yle yap|[öo]nerdi[gğ]in|dedi[gğ]in gibi|coach|go with (it|that|this|the coach|the rewrite|your)|use the coach|use your version|use the rewrite|sounds good)(?!${NOT_WORD})`, "iu");
// A reference to the coach's suggestion... ("ürün önerileri" and "suggested products" are not)
const APPROVAL_WORD = wholeWord("coach|[öo]neri(n|ni|ne|nle|yi|yle)|[öo]nerdi[gğ]in|dedi[gğ]i gibi|dedi[gğ]in gibi|[öo]yle yap|your version|your suggestion|as you said|as you suggested|the suggested (version|rewrite|one)|the rewrite");
// ...together with a go-ahead verb, as a whole word ("go" inside "category" or "kategori" is not one).
const APPROVAL_VERB = wholeWord("yap|yapal[ıi]m|devam|devam et|onay|onayl[ıi]yorum|uygula|uygulayal[ıi]m|ilerle|go|go ahead|continue|apply|proceed");

// "direct ..." / "direkt ..." skips the question, unless the word is the verb or the adjective:
// "Direct users to the login page", "Direkt ödeme seçeneği ekle".
const DIRECT = /^(direct|direkt)(?=[\s:,!.-]|$)[\s:,!.-]*(\S*)/i;
const DIRECT_NOT_MARKER = /^(the|a|an|all|any|each|every|this|that|these|those|them|him|her|it|users?|people|customers?|visitors?|clients?|members?|admins?|readers?|traffic|requests?|calls?|messages?|messaging|mail|e-?mails?|links?|payments?|deposits?|debits?|transfers?|access|dependency|dependencies|uploads?|downloads?|routes?|url|urls|ödeme\S*|link\S*|bağlant\S*|mesaj\S*|satış\S*|erişim\S*|transfer\S*|yönlendirme\S*|rota\S*|indirme\S*|yükleme\S*|debit\S*)$/i;

function isDirect(prompt) {
  const m = DIRECT.exec(prompt);
  if (!m) return false;
  const punctuated = /^(direct|direkt)[:,!.-]/i.test(prompt);
  return punctuated || !DIRECT_NOT_MARKER.test(m[2].replace(/[.,;:!?]+$/, ""));
}

// "coach off" / "koç kapat" and back on, for the current session.
const TOGGLE = /^(coach|ko[çc])\s+(off|on|kapat|kapa|a[çc])[\s.!]*$/iu;
function toggle(prompt) {
  const m = TOGGLE.exec(prompt);
  return m ? (/^(off|kapat|kapa)$/i.test(m[2]) ? "off" : "on") : "";
}

// "coach 👍" / "koç faydasız": a rating of the coach's last note, kept for the report. Never judged as a request.
const FEEDBACK = /^(coach|ko[çc])\s+(👍|👎|\+1|-1|useful|not useful|helpful|unhelpful|faydal[ıi]|faydas[ıi]z|yararl[ıi]|yarars[ıi]z)[\s.!]*$/iu;
function feedback(prompt) {
  const m = FEEDBACK.exec(prompt);
  return m ? (/^(👎|-1|not useful|unhelpful|faydas[ıi]z|yarars[ıi]z)$/iu.test(m[2]) ? "down" : "up") : "";
}

function isShortReply(prompt) {
  return prompt.length <= SHORT_REPLY_MAX && SHORT_REPLY.test(prompt);
}

function isApproval(prompt) {
  return prompt.length < APPROVAL_MAX && (APPROVAL_START.test(prompt) || (APPROVAL_WORD.test(prompt) && APPROVAL_VERB.test(prompt)));
}

// Why a prompt is not judged, or "" when it is.
function skipReason(prompt) {
  if (!prompt) return "empty";
  if (prompt.startsWith("/")) return "command";
  if (prompt.length < MIN_LENGTH) return "short";
  if (isShortReply(prompt)) return "short-reply";
  if (isApproval(prompt)) return "approval";
  return "";
}

// Keys and passwords pasted into a prompt never reach the log.
const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\bsk-[A-Za-z0-9_-]{16,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\bAIza[0-9A-Za-z_-]{35}/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/g,
  /\bBasic\s+[A-Za-z0-9+/]{16,}={0,2}/g,
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g,
  /\bwhsec_[A-Za-z0-9]{16,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,
  /\bnpm_[A-Za-z0-9]{36}\b/g,
  /\bya29\.[A-Za-z0-9_-]{20,}/g,
  /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g,
  /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/]+/g,
  /https:\/\/discord(?:app)?\.com\/api\/webhooks\/[A-Za-z0-9/_-]+/g
];
// key=value and key: value, also inside connection strings (Password=...;) and .env lines (DB_PASS=...).
const SECRET_ASSIGNMENT = /((?:password|passwd|pass|pwd|passphrase|secret|token|api[_-]?key|access[_-]?key|account[_-]?key|shared[_-]?access[_-]?key|private[_-]?key|client[_-]?secret|credentials?|şifre|parola)["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s;,&]+)/giu;
const URL_PASSWORD = /(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)[^\s@/]+@/gi;

function maskSecrets(text) {
  let out = String(text);
  for (const re of SECRET_PATTERNS) out = out.replace(re, "[redacted]");
  return out.replace(SECRET_ASSIGNMENT, "$1[redacted]").replace(URL_PASSWORD, "$1[redacted]@");
}

const logDir = () => path.join(os.homedir(), ".claude", "prompt-coach");
const logFile = () => path.join(logDir(), "prompts.jsonl");

// PROMPT_COACH_LOG: "prompts" (or "1", as before 1.5) keeps the text of judged prompts and the coach's notes;
// "stats" keeps only counts and lengths; anything else logs nothing.
function logMode() {
  const v = String(process.env.PROMPT_COACH_LOG || "").trim().toLowerCase();
  return v === "1" || v === "prompts" ? "prompts" : v === "stats" ? "stats" : "";
}
const logDays = () => Math.max(0, parseInt(process.env.PROMPT_COACH_LOG_DAYS || "", 10) || 0);

function appendLog(entry) {
  const dir = logDir();
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(logFile(), JSON.stringify({ t: new Date().toISOString(), ...entry }) + "\n");
  if (logDays() > 0) pruneLog(logDays());
}

// Drops entries older than `days`. Reads only the first line unless something is due, so it is cheap on every write.
function pruneLog(days) {
  const file = logFile();
  const cutoff = Date.now() - days * 86400000;
  let head = "";
  try {
    const fd = fs.openSync(file, "r");
    try {
      const buf = Buffer.alloc(200);
      head = buf.toString("utf8", 0, fs.readSync(fd, buf, 0, 200, 0));
    } finally { fs.closeSync(fd); }
  } catch { return; }
  // Due when the oldest line is past the cutoff, or when it cannot be read (a cut-off line would block retention forever).
  const first = Date.parse((/"t":"([^"]+)"/.exec(head) || [])[1]);
  if (first >= cutoff) return;
  const kept = fs.readFileSync(file, "utf8").split("\n").filter(line => {
    try { return Date.parse(JSON.parse(line).t) >= cutoff; } catch { return false; }
  });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, kept.length ? kept.join("\n") + "\n" : "");
  fs.renameSync(tmp, file);
}

function deleteLog() {
  const file = logFile();
  try { fs.unlinkSync(file); return true; } catch { return false; }
}

// The labels Claude writes and offers; also used to read back which option the user picked.
const LABELS = {
  en: { note: "Coach note", rewrite: "The coach would write:", guess: "(assumption)", options: ["Continue with the coach version", "Continue with mine", "I'll edit and resend"] },
  tr: { note: "Coach notu", rewrite: "Coach böyle yazardı:", guess: "(varsayım)", options: ["Coach versiyonuyla devam", "Benim yazdığımla devam", "Düzenleyip yazacağım"] }
};
const CHOICES = ["coach", "mine", "edit"];

module.exports = { skipReason, isDirect, toggle, feedback, maskSecrets, appendLog, pruneLog, deleteLog, logFile, logMode, logDays, LABELS, CHOICES, MIN_LENGTH };
