const fs = require("fs"), path = require("path");
const { skipReason, maskSecrets, logFile, pruneLog, deleteLog, logDays } = require("../../hooks/shared");

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const days = Math.max(1, parseInt(opt("days", "30"), 10) || 30);
const limit = Math.max(1, parseInt(opt("limit", "60"), 10) || 60);
const match = String(opt("match", "")).toLowerCase();
const file = logFile();

// --delete removes the whole log (and only that file); nothing else is read or sent.
if (args.includes("--delete")) {
  console.log(JSON.stringify({ deleted: deleteLog(), file }));
  process.exit(0);
}
// Retention also applies when only the report runs (no new prompt since the limit passed).
if (logDays()) try { pruneLog(logDays()); } catch {}

let lines = [];
try { lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean); } catch {
  console.log(JSON.stringify({ error: "no-log", file }));
  process.exit(0);
}

const since = Date.now() - days * 86400000;
// Three kinds of lines, old and new: prompts ({prompt} or, with PROMPT_COACH_LOG=stats, {chars} only),
// what the coach said for a prompt ({note} or {noted}, with rewrite and choice; Stop hook), and ratings ({feedback}).
const rows = [], notes = [], ratings = { up: 0, down: 0 };
for (const line of lines) {
  try {
    const r = JSON.parse(line);
    const t = Date.parse(r.t);
    if (!t || t < since) continue;
    if (match && !String(r.cwd || "").toLowerCase().includes(match)) continue;
    if (r.feedback === "up" || r.feedback === "down") { ratings[r.feedback]++; continue; }
    if (typeof r.note === "string" || "rewrite" in r || "noted" in r) {
      notes.push({ t: new Date(t), note: String(r.note || ""), rewrite: Boolean(r.rewrite), choice: String(r.choice || "") });
      continue;
    }
    if (typeof r.prompt === "string") {
      const prompt = r.prompt.trim();
      if (skipReason(prompt)) continue; // short replies and approvals logged by older versions
      rows.push({ t: new Date(t), cwd: String(r.cwd || ""), prompt, chars: prompt.length });
    } else if (Number.isFinite(r.chars) && r.chars > 0) {
      rows.push({ t: new Date(t), cwd: String(r.cwd || ""), prompt: "", chars: r.chars });
    }
  } catch {}
}
rows.sort((a, b) => a.t - b.t);
notes.sort((a, b) => a.t - b.t);

const weekOf = d => {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
};

// n items spread evenly over a list, keeping its first and last.
const evenly = (list, n) => n <= 0 ? [] : n >= list.length ? list
  : Array.from({ length: n }, (_, i) => list[n === 1 ? list.length - 1 : Math.round(i * (list.length - 1) / (n - 1))]);

// A sample that covers every week of the period, so the first and the last week can be compared.
function sampleByWeek(list, max) {
  if (list.length <= max) return list;
  const groups = new Map();
  for (const r of list) {
    const w = weekOf(r.t);
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w).push(r);
  }
  const weeks = [...groups.keys()].sort();
  const quota = new Map(weeks.map(w => [w, 0]));
  let left = max;
  while (left > 0) {
    let moved = false;
    for (const w of [...weeks].reverse()) {
      if (left > 0 && quota.get(w) < groups.get(w).length) { quota.set(w, quota.get(w) + 1); left--; moved = true; }
    }
    if (!moved) break;
  }
  return weeks.flatMap(w => evenly(groups.get(w), quota.get(w)));
}

const weeks = {};
const week = key => weeks[key] ||= { prompts: 0, chars: 0, notes: 0, rewrites: 0 };
for (const r of rows) {
  const w = week(weekOf(r.t));
  w.prompts++;
  w.chars += r.chars;
}
for (const n of notes) {
  const w = week(weekOf(n.t));
  w.notes++;
  if (n.rewrite) w.rewrites++;
}
const folders = {};
for (const r of rows) folders[path.basename(r.cwd) || "?"] = (folders[path.basename(r.cwd) || "?"] || 0) + 1;

const choices = {};
for (const n of notes) if (n.choice) choices[n.choice] = (choices[n.choice] || 0) + 1;
const rewrites = notes.filter(n => n.rewrite).length;
const texts = rows.filter(r => r.prompt);

console.log(JSON.stringify({
  file,
  days,
  total: rows.length,
  // Prompts logged without their text (PROMPT_COACH_LOG=stats): counted, never sampled.
  ...(texts.length < rows.length ? { withoutText: rows.length - texts.length } : {}),
  weeks: Object.keys(weeks).sort().map(key => {
    const w = weeks[key];
    return {
      week: key,
      prompts: w.prompts,
      avgChars: w.prompts ? Math.round(w.chars / w.prompts) : 0,
      ...(notes.length ? { coachNotes: w.notes, rewrites: w.rewrites } : {})
    };
  }),
  folders,
  ...(notes.length ? {
    coach: {
      notes: notes.length,
      rewrites,
      choices,
      // What happened after the coach stopped to rewrite. Taking the coach version says the user agreed with it,
      // not that the result was better.
      funnel: {
        judged: rows.length,
        notes: notes.length,
        rewritten: rewrites,
        acceptedCoach: choices.coach || 0,
        keptOwn: choices.mine || 0,
        editing: choices.edit || 0,
        otherAnswer: choices.other || 0,
        noAnswer: Math.max(0, rewrites - Object.values(choices).reduce((a, b) => a + b, 0))
      },
      sample: sampleByWeek(notes.filter(n => n.note), 40).map(n => ({ t: n.t.toISOString().slice(0, 16), week: weekOf(n.t), note: maskSecrets(n.note), rewrite: n.rewrite, ...(n.choice ? { choice: n.choice } : {}) }))
    }
  } : {}),
  ...(ratings.up || ratings.down ? { feedback: ratings } : {}),
  sample: sampleByWeek(texts, limit).map(r => {
    const prompt = maskSecrets(r.prompt);
    return { t: r.t.toISOString().slice(0, 16), week: weekOf(r.t), folder: path.basename(r.cwd), prompt: prompt.length > 500 ? prompt.slice(0, 500) + "..." : prompt };
  })
}, null, 1));
