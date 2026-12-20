# Changelog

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
