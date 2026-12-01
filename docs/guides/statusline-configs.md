# Ready-made agy status bar configs

Eight agy-powerline configs for common ways of working with Antigravity CLI (`agy`), ready to copy. Each one is a complete `statusline.config.json`: save it to a file and import it, or paste the parts you want into your own config.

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

Save a config to a file, for example `my-bar.json`, then import it:

```bash
npx agy-powerline import my-bar.json
```

`import` shows what would change and previews the bar before asking, and keeps a backup of your current config ([Share or back up your config](../configuration.md#share-or-back-up-your-config)). agy shows the new bar on its next refresh. Add `--merge` to change only the settings the file has and keep the rest of yours.

To try a look without saving it, `npx agy-powerline render --demo --preset minimal --theme colorblind-dark` prints it with sample data.

## Minimal: one quiet row

The short model name and the git branch. The context window appears only once it's 70% used, and the quota only once it's down to 30%. This is the `minimal` preset, so `npx agy-powerline preset minimal` sets the same widgets.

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
