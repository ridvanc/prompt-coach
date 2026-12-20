---
name: report
description: Show how the user's prompts improved under prompt-coach - the points they most often leave out and the weekly trend, from the prompt log. Use for "coach report", "how are my prompts", "koç raporu", "promptlarım nasıl".
---

Run the report script that sits next to this file, in this skill's base directory:

```
node "<base directory>/report.js" --days 30 --limit 60
```

Pass `--days N` or `--match <folder text>` when the user names a period or a project.

If the output is `{"error":"no-log"}`, logging is off: tell the user to set `PROMPT_COACH_LOG=1` (in the `env` block of `~/.claude/settings.json`), that only prompts written after that are counted, and stop.

Otherwise judge each prompt in `sample` against the coach points: 1 behavior, 2 scope criterion, 3 edge states, 3b side effects, 3c scale, 3d words and numbers, 4 design first, 4b screen details, 5 done means, 6 context for questions and bugs. Count a point as missing only when it mattered for that prompt. The sample is spread over every week of the period; each entry has its `week`.

When the output has `coach`, it also holds what the coach itself said at the time: `coach.sample` has the 🧭 notes (each names the one point that mattered most for that prompt), `rewrites` counts the prompts where the coach stopped to rewrite, and `choices` counts what the user picked then (`coach` version, `mine`, `edit`, `other`). Use the notes as a second source for the missing points.

Reply in the user's language, short:

1. One line: how many prompts in how many days, from the script totals.
2. A table of the three most often missing points: point, how many prompts missed it out of those where it mattered, and one quoted fragment from a real prompt with how a stronger version would phrase it.
3. Trend: compare the first and the last week in `weeks` and in the sample (fewer missing points, longer or more specific prompts). When `weeks` has `rewrites`, the share of prompts the coach had to rewrite (`rewrites / prompts`) is the clearest sign: falling means the user writes the missing lines themselves. Say plainly if there is too little data.
4. When `choices` is present, one line on how often the user took the coach version and how often they kept their own.
5. One habit to practise next week.

Never quote whole prompts, and never send the log anywhere.
