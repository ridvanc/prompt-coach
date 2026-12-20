<p align="center"><img src="assets/banner.svg" alt="prompt-coach" width="100%"></p>

<h3 align="center">Write requests Claude gets right the first time.</h3>

<p align="center"><a href="README.tr.md">Türkçe</a> · <a href="#install">Install</a> · <a href="#what-it-checks">What it checks</a></p>

Most rework with AI does not come from bad code. It comes from a request that never said who the user is, what happens when the list is empty, or whether the export should follow the new filter. prompt-coach is a Claude Code plugin that catches those gaps on every prompt, before any code is written.

## What it looks like

<p align="center"><a href="assets/demo-en.mp4"><img src="assets/demo-en.gif" alt="Demo: a vague request gets a coach note, a rewritten request and three choices; a complete request goes straight to work; the progress report shows fewer rewrites week by week" width="360"></a></p>

<p align="center"><a href="assets/demo-en.mp4">▶ Vertical video, 47 seconds (MP4, 1080×1920)</a> · <a href="assets/demo-tr.mp4">Türkçe</a></p>

<p align="center"><img src="assets/demo-en.svg" alt="Claude replies with a Coach note, a rewritten request and three choices" width="720"></p>

Every reply starts with a **🧭 Coach note**: the one thing that would make your request stronger. When two or more points that matter are missing, Claude stops before touching code, shows **✍️ The coach would write:** with a stronger version (guesses marked *(assumption)*), and lets you pick: **Continue with the coach version**, **Continue with mine**, or **I'll edit and resend**.

Each note teaches you one thing about a request. After a few days you start writing those lines yourself.

## What it checks

| # | Point | The question behind it |
|---|---|---|
| 1 | Behavior | Who, in which state, sees what, can or cannot do what, and why? |
| 2 | Scope | For "fix the others too": what is in, what is out, and what keeps it that way? |
| 3 | Edge states | No permission, partial access, empty, pending approval, large data, errors, disabled items, version conflicts, double clicks, late answers |
| 3b | Side effects | What else gets sent, lost, merged, recounted or mailed, and what the confirmation says first |
| 3c | Scale | Do search, filter and count run before the cap so list, count, export and report agree? What moves to a background job? |
| 3d | Words and numbers | System text in the user's language; limits from settings, not hardcoded |
| 4 | Design first | UI: state table, URL state, unsaved-changes rule. Backend: contract, lock, retry, timeout |
| 4b | Screen details (UI) | No stale counts while loading, totals match the KPI, no raw ids, aligned actions, pinned status columns |
| 5 | Done means | Every design item checked, tests, screenshot review or a real endpoint call, generated files committed |
| 6 | Questions and bugs | Screen or endpoint, record, what happened, what was expected |

UI or backend rules are chosen from the working folder: a `.sln`, `.csproj`, `go.mod`, `pom.xml`, `pyproject.toml` or `Cargo.toml` means backend, and so does a `package.json` with Express, Fastify, Nest, Koa or Hono; a `package.json` with React, Vue, Svelte, Angular or Next means UI, and so does a `package.json` with no sign of either. Folders such as `web/`, `client/`, `api/`, `server/` and those under `apps/`, `packages/` or `services/` are checked too. When both sides are found, both sets of rules are used and Claude applies the one that fits the request.

## Stays out of the way

- Commands starting with `/`, and prompts under 15 characters, are skipped.
- Short replies (`yes`, `ok`, `continue`, `push`, `devam`, `tamam`) are skipped. Only short ones: "no, the export should follow the new filter too" is a request and gets judged.
- Approving the coach's rewrite ("go with the coach version") is not judged again.
- Start a prompt with `direct` (or `direkt`) to get the note and have Claude go straight to work. "Direct users to the login page…" and "Direkt ödeme seçeneği ekle…" are read as normal requests.
- Type `coach off` (or `koç kapat`) to switch the coach off for the current session, and `coach on` (or `koç aç`) to bring it back.
- When no one can answer the question (`claude -p`, CI), Claude gives the note and goes on with your version instead of waiting. Where even the note is in the way, set `PROMPT_COACH_MODE=off`.

## Install

```
/plugin marketplace add ridvanc/prompt-coach
/plugin install prompt-coach@prompt-coach
```

Requires Node.js 18 or later.

## Settings

Environment variables, all optional. `MODE`, `SIDE`, `LANG` and `COMMIT` can also be set in a rules file (see below); an environment variable wins.

| Variable | Default | Effect |
|---|---|---|
| `PROMPT_COACH_MATCH` | empty (everywhere) | Run only when the working folder path contains this text, e.g. `myproject` |
| `PROMPT_COACH_SIDE` | auto | Force `ui`, `backend` or `both` rules |
| `PROMPT_COACH_LANG` | the prompt's language | Language of the note and the rewrite, e.g. `Turkish` |
| `PROMPT_COACH_COMMIT` | one-line commit describing user-visible behavior | Your team's commit style, used in "done means" |
| `PROMPT_COACH_MODE` | `normal` | `quiet`: a note only when two or more points are missing. `strict`: a rewrite and the question unless the prompt covers everything. `off`: the coach does nothing |
| `PROMPT_COACH_LOG` | off | `1` writes the prompts the coach judges (keys and passwords masked) and the coach's notes to `~/.claude/prompt-coach/prompts.jsonl` for `/prompt-coach:report` |
| `PROMPT_COACH_LOG_DAYS` | empty (keep everything) | With logging on, drop log lines older than this many days, e.g. `90` |

## Your team's rules

Put a `.claude/prompt-coach.md` in your repo and the coach checks every prompt against it too, after the built-in points. Commit it, and everyone on the team gets the same checks. The nearest file from the working folder up to the git root wins; the first 4000 characters are used, cut at a line end.

```markdown
---
mode: strict
side: backend
---
7. Every new public endpoint is added to the OpenAPI spec and the changelog.
8. Money is shown with the currency code, never a bare number.
9. A destructive action states what is lost and offers an undo or a confirmation.
```

The block between the `---` lines is optional and sets `mode`, `side`, `lang` and `commit` for everyone in the repo.

Rules of your own, for every project, go in `~/.claude/prompt-coach.md` in the same format. They are checked after the team's, and its settings apply where the repo sets none.

## Your progress

With `PROMPT_COACH_LOG=1`, run `/prompt-coach:report`. Claude reads the last 30 days of your prompts and shows the three points you leave out most, with a real fragment and a stronger version of it, the weekly trend, and one habit to practise next week. Ask for another period or project: "coach report for the last 7 days, api only".

The log also keeps what the coach said at the time: its note, whether it stopped to rewrite your request, and whether you took the coach version or kept yours. The share of prompts the coach had to rewrite, week by week, is the clearest sign of progress.

## How it works

One script ([hooks/prompt-coach.js](hooks/prompt-coach.js)) on three hooks, and one report skill ([skills/report](skills/report)), no dependencies. Tests: `node --test`. The demo video is drawn by [assets/video/demo.html](assets/video/demo.html); `node assets/video/render.js en` (or `tr`) records it again, with Playwright and ffmpeg.

- `UserPromptSubmit` adds the checklist to Claude's context. The full list (about 4,000 characters, plus your rules) goes in once per session, with the first prompt the coach judges; later prompts get a short reminder of about 550 characters. In a long session this saves tens of thousands of tokens.
- `SessionStart` sends the full list again after compaction, `/clear` or a resume, when it may no longer be in context.
- `Stop` records the coach's note for the report, only with `PROMPT_COACH_LOG=1`.

Nothing leaves your machine. Without `PROMPT_COACH_LOG`, the only thing written to disk is a small marker per session in your temp folder: which version of the list the session has seen, and whether you switched the coach off.

## License

[MIT](LICENSE)
