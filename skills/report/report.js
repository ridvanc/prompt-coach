const fs = require("fs"), path = require("path"), os = require("os");

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const days = Math.max(1, parseInt(opt("days", "30"), 10) || 30);
const limit = Math.max(1, parseInt(opt("limit", "60"), 10) || 60);
const match = String(opt("match", "")).toLowerCase();
const file = path.join(os.homedir(), ".claude", "prompt-coach", "prompts.jsonl");

let lines = [];
try { lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean); } catch {
  console.log(JSON.stringify({ error: "no-log", file }));
  process.exit(0);
}

const since = Date.now() - days * 86400000;
const rows = [];
for (const line of lines) {
  try {
    const r = JSON.parse(line);
    const t = Date.parse(r.t);
    const prompt = String(r.prompt || "").trim();
    if (!t || t < since || prompt.length < 15 || prompt.startsWith("/")) continue;
    if (match && !String(r.cwd || "").toLowerCase().includes(match)) continue;
    rows.push({ t: new Date(t), cwd: String(r.cwd || ""), prompt });
  } catch {}
}

const weekOf = d => {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
};
const weeks = {};
for (const r of rows) {
  const w = weeks[weekOf(r.t)] ||= { prompts: 0, chars: 0 };
  w.prompts++;
  w.chars += r.prompt.length;
}
const folders = {};
for (const r of rows) folders[path.basename(r.cwd) || "?"] = (folders[path.basename(r.cwd) || "?"] || 0) + 1;

console.log(JSON.stringify({
  file,
  days,
  total: rows.length,
  weeks: Object.entries(weeks).sort().map(([week, w]) => ({ week, prompts: w.prompts, avgChars: Math.round(w.chars / w.prompts) })),
  folders,
  sample: rows.slice(-limit).map(r => ({ t: r.t.toISOString().slice(0, 16), folder: path.basename(r.cwd), prompt: r.prompt.length > 500 ? r.prompt.slice(0, 500) + "..." : r.prompt }))
}, null, 1));
