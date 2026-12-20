// Stop hook, only with PROMPT_COACH_LOG set: records what the coach said for the prompt that just finished
// (the 🧭 note, whether it stopped to rewrite, and which option the user picked), so the report can show
// real progress instead of guessing it.
const fs = require("fs");
const { appendLog, maskSecrets, logMode, LABELS, CHOICES } = require("./shared");

const TAIL_BYTES = 1024 * 1024;

function readTail(file) {
  const fd = fs.openSync(file, "r");
  try {
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - TAIL_BYTES);
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    const text = buf.toString("utf8");
    return start > 0 ? text.slice(text.indexOf("\n") + 1) : text;
  } finally { fs.closeSync(fd); }
}

const textOf = content => typeof content === "string" ? content
  : Array.isArray(content) ? content.map(b => !b ? "" : b.type === "text" ? b.text : b.type === "tool_result" ? textOf(b.content) : "").join("\n")
  : "";

// A prompt the user typed, as opposed to a tool result or a message the app added.
const isPrompt = e => e.type === "user" && !e.isMeta && !e.isSidechain && e.message &&
  (typeof e.message.content === "string" || (Array.isArray(e.message.content) && !e.message.content.some(b => b && b.type === "tool_result")));

// The answer is read from '"question"="answer"' pairs when the result has them, else from the whole text.
function choiceIn(text) {
  const answers = [...text.matchAll(/=\s*"([^"]*)"/g)].map(m => m[1]);
  const pool = answers.length ? answers.join("\n") : text;
  const found = new Set();
  for (const set of Object.values(LABELS)) set.options.forEach((label, i) => { if (pool.includes(label)) found.add(CHOICES[i]); });
  return found.size === 1 ? [...found][0] : "other";
}

const offersCoachOptions = input => {
  const json = JSON.stringify(input || {});
  return Object.values(LABELS).some(set => set.options.some(label => json.includes(label)));
};

function turn(entries, promptId) {
  let start = -1;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (!isPrompt(entries[i])) continue;
    if (!promptId || entries[i].promptId === promptId) start = i;
    if (start >= 0 && (!promptId || entries[i].promptId !== promptId)) break;
  }
  return start < 0 ? [] : entries.slice(start + 1);
}

function summarize(entries) {
  let note = "", rewrite = false, choice = "";
  const asked = new Set();
  for (const e of entries) {
    if (e.isSidechain || !e.message || !Array.isArray(e.message.content)) continue;
    for (const b of e.message.content) {
      if (!b) continue;
      if (e.type === "assistant" && b.type === "text") {
        if (!note) {
          const line = b.text.split("\n").find(l => l.includes("🧭"));
          if (line) note = line.replace(/^.*?🧭\s*/, "").replace(/^\*\*[^*]+\*\*\s*/, "").trim();
        }
        if (b.text.includes("\u270D")) rewrite = true;
      } else if (e.type === "assistant" && b.type === "tool_use" && b.name === "AskUserQuestion" && offersCoachOptions(b.input)) {
        asked.add(b.id);
      } else if (e.type === "user" && b.type === "tool_result" && asked.has(b.tool_use_id)) {
        choice = choiceIn(textOf(b.content));
      }
    }
  }
  return { note, rewrite, choice };
}

function stop(input) {
  const log = logMode();
  if (!log || input.stop_hook_active || !input.transcript_path) return;
  let entries;
  try {
    entries = readTail(input.transcript_path).split("\n").filter(Boolean).map(line => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
  } catch { return; }
  // Fall back to the last prompt if this Claude Code version does not tag entries with the prompt id.
  const lastTurn = turn(entries, input.prompt_id);
  const { note, rewrite, choice } = summarize(lastTurn.length || !input.prompt_id ? lastTurn : turn(entries, ""));
  if (!note && !rewrite) return;
  try {
    // "stats" keeps that there was a note, never its text (a note can quote the prompt).
    const said = log === "prompts" ? { note: maskSecrets(note).slice(0, 300) } : { noted: Boolean(note) };
    appendLog({ cwd: String(input.cwd || ""), session: input.session_id, ...said, rewrite, ...(choice ? { choice } : {}) });
  } catch {}
}

module.exports = { stop, summarize, turn };
