<p align="center"><img src="assets/banner.svg" alt="prompt-coach" width="100%"></p>

<h3 align="center">Write requests Claude gets right the first time.</h3>

<p align="center"><a href="README.tr.md">Türkçe</a> · <a href="#install">Install</a> · <a href="#what-it-checks">What it checks</a></p>

Most rework with AI does not come from bad code. It comes from a request that never said who the user is, what happens when the list is empty, or whether the export should follow the new filter. prompt-coach is a Claude Code plugin that catches those gaps on every prompt, before any code is written.

## What it looks like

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

UI or backend rules are chosen from the working folder: a `.sln`, `.csproj`, `go.mod`, `pom.xml`, `pyproject.toml` or `Cargo.toml` means backend, otherwise a `package.json` means UI.

## Stays out of the way

- Commands starting with `/`, and prompts under 15 characters, are skipped.
- Short replies (`yes`, `ok`, `continue`, `push`, `devam`, `tamam`) are skipped.
- Approving the coach's rewrite ("go with the coach version") is not judged again.
- Start a prompt with `direct` (or `direkt`) to get the note and have Claude go straight to work.

## Install

```
/plugin marketplace add ridvanc/prompt-coach
/plugin install prompt-coach@prompt-coach
```

Requires Node.js 18 or later.

## Settings

Environment variables, all optional:

| Variable | Default | Effect |
|---|---|---|
| `PROMPT_COACH_MATCH` | empty (everywhere) | Run only when the working folder path contains this text, e.g. `myproject` |
| `PROMPT_COACH_SIDE` | auto | Force `ui` or `backend` rules |
| `PROMPT_COACH_LANG` | the prompt's language | Language of the note and the rewrite, e.g. `Turkish` |
| `PROMPT_COACH_COMMIT` | one-line commit describing user-visible behavior | Your team's commit style, used in "done means" |
| `PROMPT_COACH_MODE` | `normal` | `quiet`: a note only when two or more points are missing. `strict`: a rewrite and the question unless the prompt covers everything |
| `PROMPT_COACH_LOG` | off | `1` writes your prompts to `~/.claude/prompt-coach/prompts.jsonl` for `/prompt-coach:report` |

## Your team's rules

Put a `.claude/prompt-coach.md` in your repo and the coach checks every prompt against it too, after the built-in points. Commit it, and everyone on the team gets the same checks. The nearest file from the working folder up to the git root wins; the first 4000 characters are used.

```markdown
7. Every new public endpoint is added to the OpenAPI spec and the changelog.
8. Money is shown with the currency code, never a bare number.
9. A destructive action states what is lost and offers an undo or a confirmation.
```

## Your progress

With `PROMPT_COACH_LOG=1`, run `/prompt-coach:report`. Claude reads the last 30 days of your prompts and shows the three points you leave out most, with a real fragment and a stronger version of it, the weekly trend, and one habit to practise next week. Ask for another period or project: "coach report for the last 7 days, api only".

## How it works

One `UserPromptSubmit` hook ([hooks/prompt-coach.js](hooks/prompt-coach.js)) and one report skill ([skills/report](skills/report)), no dependencies. Tests: `node --test`. It adds the checklist to Claude's context for that prompt. Nothing leaves your machine, and nothing is written to disk unless you turn on `PROMPT_COACH_LOG`.

## License

[MIT](LICENSE)
