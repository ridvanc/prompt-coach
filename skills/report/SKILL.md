---
name: report
description: Show how the user's prompts improved under prompt-coach - the points they most often leave out and the weekly trend, from the prompt log. Use for "coach report", "how are my prompts", "koç raporu", "promptlarım nasıl". Also deletes the log on request ("delete the coach log", "koç logunu sil").
---

Run the report script that sits next to this file, in this skill's base directory:

```
node "<base directory>/report.js" --days 30 --limit 60
```

Pass `--days N` or `--match <folder text>` when the user names a period or a project.

When the user asks to delete the log, run it with `--delete` instead, say whether a file was deleted (`deleted`, `file`) and stop.

If the output is `{"error":"no-log"}`, logging is off: tell the user to set `PROMPT_COACH_LOG=stats` (counts only, no prompt text) or `PROMPT_COACH_LOG=prompts` (prompt text, masked, needed for the missing-points table) in the `env` block of `~/.claude/settings.json`, that only prompts written after that are counted, and stop.

Otherwise judge each prompt in `sample` against the coach points: 1 behavior, 2 scope criterion, 3 edge states, 3b side effects, 3c scale, 3d words and numbers, 4 design first, 4b screen details, 5 done means, 6 context for questions and bugs. Count a point as missing only when it mattered for that prompt and the project did not already settle it. The sample is spread over every week of the period; each entry has its `week`. `withoutText` counts prompts logged without their text (stats mode): they are in the totals and weeks, never in the sample.

When the output has `coach`, it also holds what the coach itself did at the time: `coach.funnel` has prompts judged, notes written, prompts rewritten, and what the user did then (`acceptedCoach`, `keptOwn`, `editing`, `otherAnswer`, `noAnswer`); `coach.sample` has the 🧭 notes when their text was logged. Use the notes as a second source for the missing points. `feedback` counts the user's own ratings (`coach 👍` / `coach 👎`).

Reply in the user's language, short:

1. One line: how many prompts in how many days, from the script totals.
2. When `sample` has prompts: a table of the three most often missing points: point, how many prompts missed it out of those where it mattered, and one quoted fragment from a real prompt with how a stronger version would phrase it. With an empty sample, say the log holds counts only and skip the table.
3. Trend: compare the first and the last week in `weeks` (prompt length, and with `rewrites` the share of prompts the coach stopped to rewrite) and in the sample. Say plainly if there is too little data.
4. When `funnel` is present, one line: rewritten, then accepted / kept own / edited / no answer. Accepting the coach version shows the user agreed with it, not that the result was better; never claim saved time, less rework or better code from these numbers.
5. When `feedback` is present, one line with the useful / not useful counts.
6. One habit to practise next week.

Never quote whole prompts, and never send the log anywhere.
