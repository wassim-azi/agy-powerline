# Ready-made agy status bar configs

Eight agy-powerline configs for common ways of working with Antigravity CLI (`agy`), ready to preview in the browser or apply in one command. Each one also includes its complete `statusline.config.json` if you prefer to save and import a file or copy parts into your own config.

- [Use one of these configs](#use-one-of-these-configs)
- [Minimal: one quiet row](#minimal-one-quiet-row)
- [Gemini quota watch](#gemini-quota-watch)
- [Claude and other third-party models](#claude-and-other-third-party-models)
- [Git-heavy work](#git-heavy-work)
- [Several agents at once](#several-agents-at-once)
- [Cost budget](#cost-budget)
- [Color-blind safe](#color-blind-safe)
- [No Nerd Font](#no-nerd-font)

## Use one of these configs

Each config below has an **Open in configurator** link (live preview in your browser) and a one-line import command:

```bash
npx agy-powerline import "https://agy-powerline.com/configure/#..."
```

Or save a JSON block to a file, for example `my-bar.json`, and run `npx agy-powerline import my-bar.json`. Links are decoded locally and never fetched.

`import` shows what would change and previews the bar before asking, and keeps a backup of your current config ([Share or back up your config](../configuration.md#share-or-back-up-your-config)). agy shows the new bar on its next refresh. Add `--merge` to change only the settings the link or file has and keep the rest of yours.

To share your own bar as a link, run `npx agy-powerline export --link`. To try a look without saving it, `npx agy-powerline render --demo --preset minimal --theme colorblind-dark` prints it with sample data.

## Minimal: one quiet row

The short model name and the git branch. The context window appears only once it's 70% used, and the quota only once it's down to 30%. This is the `minimal` preset, so `npx agy-powerline preset minimal` sets the same widgets.

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImdpdCJ9LHsiaWQiOiJjb250ZXh0UGN0Iiwic2hvd0Fib3ZlIjo3MH0seyJpZCI6InF1b3RhIiwic2hvd0JlbG93IjozMH1dfQ)

```bash
npx agy-powerline import "https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImdpdCJ9LHsiaWQiOiJjb250ZXh0UGN0Iiwic2hvd0Fib3ZlIjo3MH0seyJpZCI6InF1b3RhIiwic2hvd0JlbG93IjozMH1dfQ"
```

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "widgets": [
    { "id": "model", "short": true },
    { "id": "git" },
    { "id": "contextPct", "showAbove": 70 },
    { "id": "quota", "showBelow": 30 }
  ]
}
```

## Gemini quota watch

The 5-hour and 7-day Gemini quotas as percentages, each with its reset time, a [pace delta](../configuration.md#pace-delta) that says how far ahead or behind time you are, and a [run-out forecast](../configuration.md#run-out-forecast-forecast) that appears when a quota won't last until its reset.

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoibGluZUJyZWFrIn0seyJpZCI6ImZpdmVIb3VyUGN0IiwicGFjZURlbHRhIjp0cnVlLCJmb3JlY2FzdCI6ImNvdW50ZG93biJ9LHsiaWQiOiJmaXZlSG91clJlc2V0In0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJ3ZWVrbHlQY3QiLCJwYWNlRGVsdGEiOnRydWUsImZvcmVjYXN0IjoiY291bnRkb3duIn0seyJpZCI6IndlZWtseVJlc2V0In1dfQ)

```bash
npx agy-powerline import "https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoibGluZUJyZWFrIn0seyJpZCI6ImZpdmVIb3VyUGN0IiwicGFjZURlbHRhIjp0cnVlLCJmb3JlY2FzdCI6ImNvdW50ZG93biJ9LHsiaWQiOiJmaXZlSG91clJlc2V0In0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJ3ZWVrbHlQY3QiLCJwYWNlRGVsdGEiOnRydWUsImZvcmVjYXN0IjoiY291bnRkb3duIn0seyJpZCI6IndlZWtseVJlc2V0In1dfQ"
```

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "widgets": [
    { "id": "model", "short": true },
    { "id": "contextPct" },
    { "id": "lineBreak" },
    { "id": "fiveHourPct", "paceDelta": true, "forecast": "countdown" },
    { "id": "fiveHourReset" },
    { "id": "separator" },
    { "id": "weeklyPct", "paceDelta": true, "forecast": "countdown" },
    { "id": "weeklyReset" }
  ]
}
```

The [Antigravity quota guide](antigravity-quota.md) explains the meters, the pace markers and the forecasts.

## Claude and other third-party models

When you use Anthropic models in agy, they draw from their own 5-hour and 7-day quotas. This config puts those on the first row and the Gemini quotas on the second.

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoic2VwYXJhdG9yIn0seyJpZCI6InRoaXJkUGFydHlGaXZlSG91ciJ9LHsiaWQiOiJ0aGlyZFBhcnR5V2Vla2x5In0seyJpZCI6ImxpbmVCcmVhayJ9LHsiaWQiOiJmaXZlSG91ckJhciJ9LHsiaWQiOiJmaXZlSG91clJlc2V0In0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJ3ZWVrbHlCYXIifSx7ImlkIjoid2Vla2x5UmVzZXQifV19)

```bash
npx agy-powerline import "https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoic2VwYXJhdG9yIn0seyJpZCI6InRoaXJkUGFydHlGaXZlSG91ciJ9LHsiaWQiOiJ0aGlyZFBhcnR5V2Vla2x5In0seyJpZCI6ImxpbmVCcmVhayJ9LHsiaWQiOiJmaXZlSG91ckJhciJ9LHsiaWQiOiJmaXZlSG91clJlc2V0In0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJ3ZWVrbHlCYXIifSx7ImlkIjoid2Vla2x5UmVzZXQifV19"
```

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "widgets": [
    { "id": "model", "short": true },
    { "id": "contextPct" },
    { "id": "separator" },
    { "id": "thirdPartyFiveHour" },
    { "id": "thirdPartyWeekly" },
    { "id": "lineBreak" },
    { "id": "fiveHourBar" },
    { "id": "fiveHourReset" },
    { "id": "separator" },
    { "id": "weeklyBar" },
    { "id": "weeklyReset" }
  ]
}
```

## Git-heavy work

The project, branch, worktree and stash on the first row; changed files, added and removed lines and the commit on the second. This is the `git` preset.

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoicHJvamVjdCJ9LHsiaWQiOiJnaXQifSx7ImlkIjoiZ2l0V29ya3RyZWUifSx7ImlkIjoiZ2l0U3Rhc2gifSx7ImlkIjoic2VwYXJhdG9yIn0seyJpZCI6Im1vZGVsIiwic2hvcnQiOnRydWV9LHsiaWQiOiJsaW5lQnJlYWsifSx7ImlkIjoiZ2l0RmlsZXMifSx7ImlkIjoiZ2l0Q2hhbmdlcyJ9LHsiaWQiOiJnaXRTaGEifSx7ImlkIjoic2VwYXJhdG9yIn0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoicXVvdGEifV19)

```bash
npx agy-powerline import "https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoicHJvamVjdCJ9LHsiaWQiOiJnaXQifSx7ImlkIjoiZ2l0V29ya3RyZWUifSx7ImlkIjoiZ2l0U3Rhc2gifSx7ImlkIjoic2VwYXJhdG9yIn0seyJpZCI6Im1vZGVsIiwic2hvcnQiOnRydWV9LHsiaWQiOiJsaW5lQnJlYWsifSx7ImlkIjoiZ2l0RmlsZXMifSx7ImlkIjoiZ2l0Q2hhbmdlcyJ9LHsiaWQiOiJnaXRTaGEifSx7ImlkIjoic2VwYXJhdG9yIn0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoicXVvdGEifV19"
```

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "widgets": [
    { "id": "project" },
    { "id": "git" },
    { "id": "gitWorktree" },
    { "id": "gitStash" },
    { "id": "separator" },
    { "id": "model", "short": true },
    { "id": "lineBreak" },
    { "id": "gitFiles" },
    { "id": "gitChanges" },
    { "id": "gitSha" },
    { "id": "separator" },
    { "id": "contextPct" },
    { "id": "quota" }
  ]
}
```

## Several agents at once

What the agent is doing, the subagents and background tasks running (with `"names": true`, each subagent's name and what it's working on), the conversation title and the mode, then the model, context, artifacts and the tightest quota.

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoiYWdlbnRTdGF0ZSJ9LHsiaWQiOiJ0YXNrcyIsIm5hbWVzIjp0cnVlfSx7ImlkIjoidGl0bGUifSx7ImlkIjoic2VwYXJhdG9yIn0seyJpZCI6Im1vZGUifSx7ImlkIjoibGluZUJyZWFrIn0seyJpZCI6Im1vZGVsIiwic2hvcnQiOnRydWV9LHsiaWQiOiJjb250ZXh0UGN0In0seyJpZCI6ImFydGlmYWN0cyJ9LHsiaWQiOiJzZXBhcmF0b3IifSx7ImlkIjoicXVvdGEifV19)

```bash
npx agy-powerline import "https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoiYWdlbnRTdGF0ZSJ9LHsiaWQiOiJ0YXNrcyIsIm5hbWVzIjp0cnVlfSx7ImlkIjoidGl0bGUifSx7ImlkIjoic2VwYXJhdG9yIn0seyJpZCI6Im1vZGUifSx7ImlkIjoibGluZUJyZWFrIn0seyJpZCI6Im1vZGVsIiwic2hvcnQiOnRydWV9LHsiaWQiOiJjb250ZXh0UGN0In0seyJpZCI6ImFydGlmYWN0cyJ9LHsiaWQiOiJzZXBhcmF0b3IifSx7ImlkIjoicXVvdGEifV19"
```

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "widgets": [
    { "id": "agentState" },
    { "id": "tasks", "names": true },
    { "id": "title" },
    { "id": "separator" },
    { "id": "mode" },
    { "id": "lineBreak" },
    { "id": "model", "short": true },
    { "id": "contextPct" },
    { "id": "artifacts" },
    { "id": "separator" },
    { "id": "quota" }
  ]
}
```

## Cost budget

The session's estimated cost against a $5 budget, shown as what's left, then the estimated spend today and over 7 days across all your conversations. Costs are estimates at list prices, not what you're billed. `costToday` and `costWeek` need Node.js 22.13 or newer.

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoiY29zdCIsImJ1ZGdldCI6NSwiYnVkZ2V0TW9kZSI6InJlbWFpbmluZyJ9LHsiaWQiOiJsaW5lQnJlYWsifSx7ImlkIjoiY29zdFRvZGF5In0seyJpZCI6ImNvc3RXZWVrIn0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJxdW90YSJ9XX0)

```bash
npx agy-powerline import "https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoiY29zdCIsImJ1ZGdldCI6NSwiYnVkZ2V0TW9kZSI6InJlbWFpbmluZyJ9LHsiaWQiOiJsaW5lQnJlYWsifSx7ImlkIjoiY29zdFRvZGF5In0seyJpZCI6ImNvc3RXZWVrIn0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJxdW90YSJ9XX0"
```

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "widgets": [
    { "id": "model", "short": true },
    { "id": "contextPct" },
    { "id": "cost", "budget": 5, "budgetMode": "remaining" },
    { "id": "lineBreak" },
    { "id": "costToday" },
    { "id": "costWeek" },
    { "id": "separator" },
    { "id": "quota" }
  ]
}
```

## Color-blind safe

The default widgets with `colorblind-dark`, a theme whose ok, caution and danger colors stay apart for protanopia, deuteranopia and tritanopia. On a light terminal, use `colorblind-light`.

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sInRoZW1lIjoiY29sb3JibGluZC1kYXJrIn0)

```bash
npx agy-powerline import "https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sInRoZW1lIjoiY29sb3JibGluZC1kYXJrIn0"
```

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "theme": "colorblind-dark",
  "widgets": [
    { "id": "model" },
    { "id": "separator" },
    { "id": "context" },
    { "id": "separator" },
    { "id": "git" },
    { "id": "lineBreak" },
    { "id": "fiveHourBar" },
    { "id": "fiveHourReset" },
    { "id": "separator" },
    { "id": "weeklyBar" },
    { "id": "weeklyReset" }
  ]
}
```

## No Nerd Font

Plain colored text in the Lines layout, with ASCII instead of powerline symbols and emojis, for terminals without a [Nerd Font](nerd-font-symbols.md).

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sImFzY2lpIjp0cnVlLCJsYXlvdXQiOiJsaW5lcyIsIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoiZ2l0In0seyJpZCI6ImxpbmVCcmVhayJ9LHsiaWQiOiJmaXZlSG91clBjdCJ9LHsiaWQiOiJmaXZlSG91clJlc2V0In0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJ3ZWVrbHlQY3QifSx7ImlkIjoid2Vla2x5UmVzZXQifV19)

```bash
npx agy-powerline import "https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjIuMS4yIn0sImFzY2lpIjp0cnVlLCJsYXlvdXQiOiJsaW5lcyIsIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImNvbnRleHRQY3QifSx7ImlkIjoiZ2l0In0seyJpZCI6ImxpbmVCcmVhayJ9LHsiaWQiOiJmaXZlSG91clBjdCJ9LHsiaWQiOiJmaXZlSG91clJlc2V0In0seyJpZCI6InNlcGFyYXRvciJ9LHsiaWQiOiJ3ZWVrbHlQY3QifSx7ImlkIjoid2Vla2x5UmVzZXQifV19"
```

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "layout": "lines",
  "ascii": true,
  "widgets": [
    { "id": "model", "short": true },
    { "id": "contextPct" },
    { "id": "git" },
    { "id": "lineBreak" },
    { "id": "fiveHourPct" },
    { "id": "fiveHourReset" },
    { "id": "separator" },
    { "id": "weeklyPct" },
    { "id": "weeklyReset" }
  ]
}
```

Build your own from these in the [browser configurator](https://agy-powerline.com/configure/), or see every widget and its options in the [widget list](https://agy-powerline.com/widgets/) and [Configuration](../configuration.md).
