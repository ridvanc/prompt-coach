# Changelog

## 1.5.1

### Fixed

- High-risk requests could go ahead after a note that named the missing fact ("I'll check the code first", "I'll assume…"). The stop is now decided as the note is written: a note that asks the user for a critical fact stops, and a guess never settles one. Changes to stored data and bulk changes count as high-risk in the per-prompt rule. On a project and prompts not used while tuning, high-risk requests were stopped and rewritten before any file change in 10 of 12 runs (1.5.0: 7 of 12).
- Clear simple requests got a note that said only "Nothing material is missing". The note now names in a few words what made the request clear (no praise words, no optional tips).

### Changed

- The per-prompt reminder is about 800 characters (was about 650); the full guidance about 5,800 to 7,300 (was 5,500 to 7,000).

## 1.5.0

### Changed

- Depth follows the request. Simple requests (rename, explain, typo, one style or condition) get a short note and no questions; medium ones only the omissions that change the implementation; high-risk ones (money, schema or data migrations, permissions, destructive or bulk changes, multi-screen flows, background jobs) a closer look at edge states and side effects. Claude makes the call from the guidance; no keyword scoring, no extra model call.
- A checklist point counts as missing only when it applies, the request does not imply it, the project does not settle it, and a wrong guess would hurt correctness, security, usability, data integrity or scope.
- Project conventions come first: `CLAUDE.md`, team rules, the files the request touches and similar features settle points, and a team rule wins where it differs from the generic points.
- The coach stops when two or more points that matter are missing, or when its note names a missing fact in a high-risk request (before: two or more points, whatever the request).
- Notes: one specific observation, no generic advice, no praise, no repeating an earlier note; a few words when nothing that matters is missing. Rewrites keep the user's intent and scope, never invent business rules and mark every guess.
- The report keeps apart prompts judged, notes, rewrites, coach version taken, own version kept, edited and unanswered, and no longer calls the rewrite share the clearest sign of progress.
- Injected context: about 5,500 to 7,000 characters once per session (was 3,900 to 5,400) and about 650 per later prompt (was about 550).

### Added

- `PROMPT_COACH_LOG=stats`: counts only, no prompt or note text. `PROMPT_COACH_LOG=prompts` is the new name of `1`, which keeps working.
- `coach 👍` / `coach 👎` (`koç faydalı` / `koç faydasız`) rates the last note; stored with logging on, never judged as a request.
- `report.js --delete` (or "delete the coach log") removes the log. The report also applies `PROMPT_COACH_LOG_DAYS`.
- Masking for connection-string passwords and account keys, Basic auth, Stripe, GitLab, npm, Google OAuth and SendGrid keys, Slack and Discord webhook URLs, and quoted `"password": "…"` values.
- `evals/coach-eval.js`: checks the behavior with real Claude runs (not part of `node --test`).

### Fixed

- Retention never ran when the first log line was broken and longer than 200 characters.
- A negative `PROMPT_COACH_LOG_DAYS` is ignored instead of emptying the log.

## 1.4.0

### Fixed

- Long requests that start like a short reply ("go through every endpoint…", "no, the export should…", "Evet ama şunu da ekle…", "Tamam şimdi…") were skipped. Short replies are now skipped only when the whole prompt is short (up to 40 characters).
- Requests that only looked like approvals were skipped: "Onaylama ekranına…", "Add a suggested products widget to the category page", "Ürün önerileri bölümü ekle, kategoriye göre". Approval words and verbs are now matched as whole words, also for Turkish letters.
- "Direct users to the login page…" and "Direkt ödeme seçeneği ekle…" no longer switch off the question. `direct …` and `direkt …` work as before.
- Prompts in German or French no longer get the Turkish labels because they contain ö, ü or ç. Claude now picks the Turkish labels for Turkish prompts; `PROMPT_COACH_LANG` also accepts `tr-TR`.
- The report sample covered only the last days of a busy period, so the first and last week could not be compared. It is now spread over every week.
- Rules files are cut at a line end instead of mid-rule.

### Changed

- The full checklist goes into Claude's context once per session (and again after compaction, `/clear` or resume); later prompts get a short reminder of about 550 characters instead of about 4,000 plus the rules. Checked end to end with Claude Code: the note and the rewrite keep coming on later prompts.
- A `package.json` with Express, Fastify, Nest, Koa or Hono now means backend rules. Repositories with both sides (`web/` and `api/`, `apps/*`, …) get both rule sets.
- Short replies and approvals are no longer written to the log, and keys and passwords in a prompt are masked before it is logged.

### Added

- `PROMPT_COACH_MODE=off`, and `coach off` / `coach on` (`koç kapat` / `koç aç`) for the current session.
- In a run with no one to answer (`claude -p`, CI), Claude gives the note and proceeds with the user's version instead of waiting.
- `PROMPT_COACH_SIDE=both`.
- Settings (`mode`, `side`, `lang`, `commit`) in a front matter block of `.claude/prompt-coach.md`, and personal rules in `~/.claude/prompt-coach.md`.
- With `PROMPT_COACH_LOG=1`, a `Stop` hook records the coach's note, whether it rewrote the request and which option the user picked; the report shows the weekly share of rewritten prompts and the choices.
- `PROMPT_COACH_LOG_DAYS` to drop old log lines.
- GitHub Actions: `node --test` on Node 18, 20 and 22, on Linux, macOS and Windows.

## 1.3.0

The version this changelog starts from.
