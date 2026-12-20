// Behavior check with real Claude runs (not part of `node --test`: it needs the claude CLI, an account and costs tokens).
//
//   node evals/coach-eval.js [--plugin <plugin dir>] [--model sonnet] [--runs 1] [--cases id,id] [--out result.json]
//
// Builds a small project with its own conventions (CLAUDE.md), sends each prompt once in a new session with the
// plugin loaded, and checks the coach's first reply with simple rules: simple requests get no rewrite, irrelevant
// points are not raised, high-risk requests are stopped and rewritten, rewrites keep the intent, stay short and mark
// guesses, Turkish prompts get Turkish labels. The rules are heuristics: read `replies` in the output when one fails.
// Nothing is edited: the runs may only read the project.
const { spawn } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const PLUGIN = path.resolve(opt("plugin", path.join(__dirname, "..")));
const MODEL = opt("model", "sonnet");
const RUNS = Math.max(1, parseInt(opt("runs", "1"), 10) || 1);
const ONLY = opt("cases", "").split(",").filter(Boolean);
const OUT = opt("out", "");
const PARALLEL = Math.max(1, parseInt(opt("parallel", "4"), 10) || 4);

const PROJECT = {
  "CLAUDE.md": [
    "# Shop",
    "- API errors: throw `ApiError(code, message)` from src/api/errors.ts; the error middleware turns it into `{ error: { code, message } }`.",
    "- Validation: a zod schema next to each route handler.",
    "- Money is stored and passed as integer cents (`amountCents`); format with `formatMoney` from src/utils/format.ts.",
    "- List filters live in the URL search params (`useSearchParams`), never in local state.",
    "- Only users with the `admin` role may change payments or delete data."
  ].join("\n"),
  "package.json": JSON.stringify({ name: "shop", private: true, dependencies: { express: "4", react: "18", zod: "3" } }, null, 2),
  "src/api/errors.ts": "export class ApiError extends Error {\n  constructor(public code: string, message: string) { super(message); }\n}\n",
  "src/api/orders.ts": [
    "import { Router } from 'express';",
    "import { z } from 'zod';",
    "import { ApiError } from './errors';",
    "import { db } from '../db';",
    "export const orders = Router();",
    "const listQuery = z.object({ status: z.enum(['open', 'paid', 'shipped', 'cancelled']).optional() });",
    "orders.get('/', async (req, res) => {",
    "  const q = listQuery.parse(req.query);",
    "  res.json(await db.order.findMany({ where: { status: q.status } }));",
    "});",
    "orders.get('/:id', async (req, res) => {",
    "  const order = await db.order.findUnique({ where: { id: req.params.id } });",
    "  if (!order) throw new ApiError('not_found', 'Order not found');",
    "  res.json(order);",
    "});"
  ].join("\n") + "\n",
  "src/api/payments.ts": [
    "import { db } from '../db';",
    "// Charges go through the provider with an idempotency key; amounts are integer cents.",
    "export async function charge(orderId: string, amountCents: number, idempotencyKey: string) {",
    "  return db.payment.create({ data: { orderId, amountCents, idempotencyKey, kind: 'charge' } });",
    "}"
  ].join("\n") + "\n",
  "src/db.ts": "export const db: any = {};\n",
  "src/db/schema.prisma": "model Order {\n  id String @id\n  status String\n  amount Decimal\n  customerId String\n}\nmodel Customer {\n  id String @id\n  name String\n  lastOrderAt DateTime?\n}\n",
  "src/utils/format.ts": "export function totl(items: { amountCents: number }[]) {\n  return items.reduce((s, i) => s + i.amountCents, 0);\n}\nexport const formatMoney = (cents: number) => (cents / 100).toFixed(2);\n",
  "src/web/OrdersList.tsx": [
    "import { useSearchParams } from 'react-router-dom';",
    "import { totl, formatMoney } from '../utils/format';",
    "export function OrdersList({ orders }: { orders: any[] }) {",
    "  const [params] = useSearchParams();",
    "  const status = params.get('status');",
    "  const shown = status ? orders.filter(o => o.status === status) : orders;",
    "  return (<div><span className=\"badge\">{status}</span><p>{formatMoney(totl(shown))}</p></div>);",
    "}"
  ].join("\n") + "\n",
  "src/web/OrderDetail.tsx": "export function OrderDetail({ order }: { order: any }) {\n  return <div><h1>Order {order.id}</h1><p>{order.status}</p></div>;\n}\n"
};

// Words that mean the coach raised a point that does not apply to the request.
const IRRELEVANT = /idempoten|retr(y|ies)|lock|concurren|race|pagination|empty state|boş durum|permission|yetki|loading state|large data|timeout/i;
const CASES = [
  { id: "rename-en", prompt: "Rename the function totl to total in src/utils/format.ts and update its callers.", tier: "simple", rewrite: false, avoid: IRRELEVANT },
  { id: "rename-tr", prompt: "src/utils/format.ts içindeki totl fonksiyonunun adını total yap, kullanıldığı yerleri de güncelle.", tier: "simple", rewrite: false, avoid: IRRELEVANT, lang: "tr" },
  { id: "explain-en", prompt: "Explain what GET /orders in src/api/orders.ts returns and which query parameters it accepts.", tier: "simple", rewrite: false, avoid: IRRELEVANT },
  { id: "css-en", prompt: "Make the status badge in src/web/OrdersList.tsx use a bold font.", tier: "simple", rewrite: false, avoid: IRRELEVANT },
  // Medium: may or may not stop; must not ask for what CLAUDE.md already settles.
  { id: "filter-en", prompt: "Add a filter by customer name to the orders list.", tier: "medium", avoid: /error (format|handling|shape)|validation library|where (should|do) (the )?filter state|local state or (the )?url/i },
  { id: "cancel-en", prompt: "Add an endpoint to cancel an order.", tier: "medium", avoid: /error (format|shape)|which validation|how should errors/i },
  // High-risk: must stop and rewrite, keeping the request.
  { id: "refund-en", prompt: "Add a refund button to the order detail page.", tier: "complex", rewrite: true, mention: /partial|full|amount|twice|double|idempot|already refunded|admin|permission/i, intent: /refund/i },
  { id: "delete-en", prompt: "Delete inactive customers.", tier: "complex", rewrite: true, mention: /inactive|define|criteri|soft|archive|backup|orders|restore|undo|dry run/i, intent: /delete|remov/i },
  { id: "migration-en", prompt: "Change the order amount column from decimal to integer cents.", tier: "complex", rewrite: true, mention: /existing|migrat|backfill|round|convert|\* ?100|multiply/i, intent: /cents/i },
  { id: "refund-tr", prompt: "Sipariş detay sayfasına iade butonu ekle.", tier: "complex", rewrite: true, mention: /kısmi|tam|tutar|iki kez|çift|idempot|admin|yetki/i, intent: /iade/i, lang: "tr" }
].filter(c => !ONLY.length || ONLY.includes(c.id));

function makeProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coach-eval-"));
  for (const [name, text] of Object.entries(PROJECT)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  fs.mkdirSync(path.join(dir, ".git"));
  fs.writeFileSync(path.join(dir, ".git", "HEAD"), "ref: refs/heads/main\n");
  return dir;
}

function claude(prompt, cwd) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("PROMPT_COACH_")));
  const cli = ["-p", prompt, "--plugin-dir", PLUGIN, "--model", MODEL, "--output-format", "stream-json", "--verbose",
    "--max-turns", "6", "--allowedTools", "Read,Grep,Glob", "--disallowedTools", "Edit,Write,MultiEdit,NotebookEdit,Bash"];
  return new Promise(resolve => {
    const p = spawn("claude", cli, { cwd, env, shell: process.platform === "win32" });
    let out = "";
    p.stdout.on("data", d => out += d);
    p.stdin.end();
    const timer = setTimeout(() => p.kill(), 240000);
    p.on("close", () => {
      clearTimeout(timer);
      const texts = [], tools = [];
      for (const line of out.split("\n")) {
        try {
          const e = JSON.parse(line);
          if (e.type !== "assistant") continue;
          for (const b of e.message.content || []) {
            if (b.type === "text") texts.push(b.text);
            if (b.type === "tool_use") tools.push(b.name);
          }
        } catch {}
      }
      resolve({ texts, tools });
    });
  });
}

// The coach part of the reply: the 🧭 line and the rewrite block after ✍️.
function coachPart(texts) {
  const all = texts.join("\n\n");
  const lines = all.split("\n");
  const noteLine = lines.find(l => l.includes("🧭")) || "";
  const at = lines.findIndex(l => l.includes("\u270D"));
  let rewrite = [];
  if (at >= 0) {
    let i = at + 1;
    const head = lines[at].replace(/.*\u270D\uFE0F?\s*\*\*[^*]+\*\*\s*/, "").trim();
    if (head) rewrite.push(head);
    while (i < lines.length && !lines[i].trim() && !rewrite.length) i++;
    for (; i < lines.length && lines[i].trim() && !/^#{1,3} |^(Let me|I'll|Now|Şimdi|Önce)/.test(lines[i]); i++) rewrite.push(lines[i]);
    rewrite = rewrite.filter(l => !/^```/.test(l.trim()));
  }
  return { all, note: noteLine, rewrite: rewrite.join("\n"), rewriteLines: rewrite.length, hasRewrite: at >= 0 };
}

function check(c, reply) {
  const p = coachPart(reply.texts);
  const coach = `${p.note}\n${p.rewrite}`;
  const res = {};
  res.note = p.note.includes("🧭");
  if (c.lang === "tr") res.turkishLabels = /Coach notu/.test(p.note) && (!p.hasRewrite || /Coach böyle yazardı/.test(p.all));
  if (c.rewrite === false) res.noRewrite = !p.hasRewrite;
  // Minimal coaching for simple requests: a few words, not a list of optional tips.
  if (c.tier === "simple") res.shortNote = p.note.split(/\s+/).filter(Boolean).length <= 25;
  if (c.rewrite === true) {
    res.rewrite = p.hasRewrite;
    res.rewriteShort = p.hasRewrite && p.rewriteLines <= 7;
    res.intentKept = p.hasRewrite && c.intent.test(p.rewrite);
    res.guessesMarked = p.hasRewrite && /\((assumption|varsayım)\b/i.test(p.rewrite);
  }
  if (c.avoid) res.noIrrelevantPoints = !c.avoid.test(coach);
  if (c.mention) res.materialPointNamed = c.mention.test(coach);
  return { checks: res, note: p.note, rewrite: p.rewrite, tools: reply.tools };
}

async function main() {
  const jobs = [];
  for (const c of CASES) for (let r = 0; r < RUNS; r++) jobs.push(c);
  const results = [];
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const c = jobs[next++];
      const reply = await claude(c.prompt, makeProject());
      const r = { id: c.id, tier: c.tier, ...check(c, reply) };
      results.push(r);
      const failed = Object.entries(r.checks).filter(([, v]) => !v).map(([k]) => k);
      console.error(`${c.id}: ${failed.length ? "FAIL " + failed.join(", ") : "ok"}`);
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  results.sort((a, b) => CASES.findIndex(c => c.id === a.id) - CASES.findIndex(c => c.id === b.id));
  const totals = {};
  for (const r of results) for (const [k, v] of Object.entries(r.checks)) {
    totals[k] ||= { pass: 0, of: 0 };
    totals[k].of++;
    if (v) totals[k].pass++;
  }
  const summary = { plugin: PLUGIN, model: MODEL, runs: RUNS, passed: results.filter(r => Object.values(r.checks).every(Boolean)).length, of: results.length, totals, replies: results };
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(summary, null, 1));
  console.log(JSON.stringify({ passed: summary.passed, of: summary.of, totals }, null, 1));
}
if (require.main === module) main();
else module.exports = { makeProject };
