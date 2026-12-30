# Configuration

Everything about `statusline.config.json`, the file `npx agy-powerline` edits. It lives in the install folder (`~/.agy-powerline/`, or `AGY_POWERLINE_HOME`). The bar reads it on every refresh, so a running `agy` session picks up changes without a restart.

Most people never edit it by hand: running `npx agy-powerline` opens the interactive editor, covering widgets, order, presets, themes, layout and powerline glyphs. You can also [build your bar in the browser](https://agy-powerline.com/configure/) with live previews, then download or import it. This page is for everything else.

Editors that read JSON Schema, such as VS Code and JetBrains IDEs, complete setting names, widget ids and theme ids and flag typos when the file starts with this line:

```json
"$schema": "https://agy-powerline.com/schema/v1.json",
```

`init` writes it in a new config, and `export` and the browser configurator put it in the files they write. The bar ignores it; add it by hand to a config made before.

- [Configurator keys](#configurator-keys)
- [Widgets](#widgets)
- [Widget options: colors, labels, minimalist mode](#widget-options)
- [Quota pace marker](#quota-pace-marker)
- [Meter styles](#meter-styles)
- [Reset times and clock](#reset-times-and-clock)
- [Language](#language)
- [Alerts and thresholds](#alerts-and-thresholds)
- [Shell command widget (`exec`)](#shell-command-widget-exec)
- [Pills: powerline styles, glyphs and row gaps](#pills-powerline-styles-glyphs-and-row-gaps)
- [Custom theme](#custom-theme)
- [Terminals: ASCII mode, colors, narrow windows](#terminals-ascii-mode-colors-narrow-windows)

## Configurator keys

Tabs at the top lead to Widgets (`w`), Presets (`o`), Themes (`t`), Layout (`l`), Powerline (`p`), Settings (`i`) and Usage (`u`); a tab's letter opens it from any other tab, and `←` `→` or Tab / Shift+Tab move between them. Each screen shows its list, a live preview of your bar (or the read-only local usage dashboard on Usage), and its keys at the bottom. In ASCII mode it uses plain `+-|` boxes, and without color it stays readable.

The editor fits your window. It fills the full width, so the preview has the room your bar gets in agy. From 80 columns the descriptions line up in a column; from 108 columns the list and a details panel share the width evenly, and the details show the selected item: a widget drawn on its own with its options and presets, a preset's rows, a theme's colors, or what a Powerline setting or global setting does. The top brand and tab chrome stays pinned when switching screens; in a short window the preview prompt cue, breathing line and notes make way first, then long lists scroll inside their panel with a slim scrollbar thumb on the right border and the rows out of view counted in the border (`↑ 4 more`, `↓ 12 more`). Resizing the window redraws it.

Enter on a widget opens its options: color, label (shown or value only), and what that widget takes, such as the short model name, the reset timers' format, the custom badge's text, the caution and danger levels, blink, the pace marker, the pace delta and the meter style. `↑` `↓` pick an option, `←` `→`, Space or Enter change it, `x` sets it back to its default, and Esc returns to the list. Each change is saved right away and shows in the preview (press `z` or Ctrl+Z to undo). A Shell Command's `cmd` is shown but edited only in the config file. The preview title says when it shows a theme, preset or layout you haven't applied yet, and the preset that matches your widgets is marked `current`.

| Key                    | Action                                                                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ↑↓ / Mouse wheel       | Move cursor or scroll Usage (with circular wrap-around in lists; theme, preset and layout previews update live)                                                                        |
| Mouse click            | Click tabs, `? Help`, `⭐ Star on GitHub`, list items (selects, or activates on a second click), or Live preview `Scenario` / `Width` controls                                         |
| ←→, Tab, Shift+Tab     | Switch tab (Widgets, Presets, Themes, Layout, Powerline, Settings, Usage)                                                                                                              |
| `w`                    | Widgets (your widget list)                                                                                                                                                             |
| Shift+↑↓ or `[` / `]`  | Reorder widgets                                                                                                                                                                        |
| Enter / Space          | Edit the selected widget's options, toggle/cycle a setting (Edit, Powerline, Settings), or cycle window (`7d` / `14d` / `30d` / `90d`) in Usage                                        |
| `a`                    | Add widget (includes live type-to-filter search across catalog)                                                                                                                        |
| `s`                    | Insert Flex Separator after the current item                                                                                                                                           |
| `n`                    | Insert New Line (next widgets go on the next row)                                                                                                                                      |
| `x`, Delete, Backspace | Remove widget, or reset option/setting to default (in Edit / Settings)                                                                                                                 |
| `o`                    | Presets (`default`, `compact`, `minimal`, `agent`, `git`, `tokens`, `quotas`, `full`)                                                                                                  |
| `t`                    | Themes (select `Custom` or press `c`/`e` to open in-TUI color editor)                                                                                                                  |
| `/`                    | Filter Themes or Presets with live match count (Esc clears)                                                                                                                            |
| `l`                    | Layout (Pills, Lines or Classic)                                                                                                                                                       |
| `p`                    | Powerline (joins, style, separators, start and end caps)                                                                                                                               |
| `i`                    | Settings (language, clock format, reset format, gradient, meter style, emojis, minimalist, pace, sensitivity, blink, gaps, max width, alignment, quota mode, 5h zero, overflow, ASCII) |
| `u`                    | Usage (read-only local dashboard with a 155-day heatmap: Enter cycles 7/14/30/90 days, `r` rescans local DBs)                                                                          |
| `d`                    | Reset configuration to defaults (on Widgets), or cycle window days (`7d`/`14d`/`30d`/`90d`, on Usage)                                                                                  |
| `z` or Ctrl+Z          | Undo last saved change (up to 20 steps in the current session)                                                                                                                         |
| `,` / `.`              | Cycle live preview scenario (`Normal`, `Near limits`, `Agent & modes`)                                                                                                                 |
| `-` / `+` (`=`)        | Step simulated live preview bar width (`60`, `80`, `100`, `120` columns, or full panel width)                                                                                          |
| `?`                    | Toggle keyboard & mouse shortcuts overlay                                                                                                                                              |
| `g`                    | Open GitHub repository in browser (⭐ Star on GitHub)                                                                                                                                  |
| Esc                    | Back to previous list / widget list, or clear active filter                                                                                                                            |
| `q` or Ctrl-C          | Save and quit (`q` doesn't quit while typing in search, filter, text input or a code point)                                                                                            |

## Widgets

Most values come from the JSON Antigravity pipes on stdin; `host`, `os` and `ram` read from the machine agy runs on, and token totals across conversations read from agy's local database. A widget with nothing to show hides itself: a model, quota, reset time, context window or token usage that is missing from the payload (or unusable) is left out, not shown as `Unknown`, `0%` or `now`.

- Local clock (`clock` e.g. `🕒 2:05pm`: the current time, in the format set under [`"clock"`](#reset-times-and-clock); `Clock: 2:05pm` in ASCII mode)
- Model (`model.display_name`; `"short": true` shows `4 Hydrogen·High` instead of `Gemini 4 Hydrogen (High)`)
- Tightest quota (`quota` e.g. `⏳ 7d 28.6% rem · 11hr 35m`: of the quota buckets for the model in use, the one closest to running out; the `gemini-*` buckets for Gemini models and for Orchestrator, whose executor is a Gemini model (Hydrogen, or Helium where the plan allows); `3p-*` for Claude models; every bucket while the model is missing, unknown or ambiguous: [how the model is matched](payload.md#which-buckets-count-for-the-model))
- 5h / 7d remaining quota meters (`fiveHourBar`, `weeklyBar`) with consumption-based fill direction, a [pace marker](#quota-pace-marker), and separate reset timers that show a countdown or the [exact reset time](#reset-times-and-clock) (`fiveHourReset`, `weeklyReset`)
- 3P 5h / 7d remaining quota (5h hidden while `disabled` unless `"showDisabled": true` on `thirdPartyFiveHour`)
- Context bar, %, tokens (`used_percentage`, `context_window_size`, `total_input_tokens`; the tokens are the used share of the size agy measures against, so they always match the %: the window, or the lower point where agy auto-compacts, such as 512K for Gemini 4 Neon ([context limits](payload.md#context-limits)). Without a window size, `current_usage` input plus cached tokens)
- Working directory (`cwd`, `~` for home), project folder (`workspace.project_dir`)
- VCS branch with dirty marker and remote sync indicators (`git` — `vcs.branch` `*`, `⇡2 ⇣1` ahead/behind; reads `.git` directly, including packed refs and linked worktrees, and runs `git rev-list` only when the branch tracks an upstream and points at a different commit; with `gitFiles` on the bar, uncommitted files mark it dirty too, not only an unfinished merge or rebase)
  - An unfinished rebase, `git am`, merge, cherry-pick, revert or bisect shows after the branch: `🌿 ● feature|REBASE 2/5 ⇡1` in Pills, `(feature* REBASE 2/5 ⇡1)` in Lines. The labels are `REBASE 2/5` (step and total), `AM 1/3`, `MERGING`, `CHERRY-PICKING`, `REVERTING` and `BISECTING`, the same in ASCII mode and kept in raw mode. During a rebase the widget names the branch being rebased instead of a commit ID. Read from files in `.git` (a linked worktree's own state), no process. `"operation": false` hides the label.
- Git details, each opt-in and hidden when there's nothing to show:
  - `gitChanges` (`📝 Lines: +128 −34`): lines added and removed since the last commit, staged or not, from `git diff --shortstat HEAD`. New files count once they're staged.
  - `gitFiles` (`📄 Files: +2 ●3 ?1 ≠1`): staged, modified, untracked and conflicted files, from `git status`; `S2 M3 ?1 !1` in ASCII mode. The pill takes the dirty color while there's a conflict.
  - `gitSha` (`📌 Commit: a1b2c3d`), `gitStash` (`💼 Stash: 2`), `gitWorktree` (`🌳 Worktree: feature-x`, only in a linked worktree): read from `.git`, no process.
  - `git status` and `git diff` run only for the widgets that need them, with a 300 ms timeout, at most once every 5 seconds per repository and commit (`.git-status-cache.json` in the install folder). They never take the index lock or look into submodules. A repository whose own `.git/config` sets `fsmonitor`, a `filter`, a `diff` driver or an `include` gets neither, since git would run the programs those name: `gitFiles` and `gitChanges` stay hidden there.
- Session tokens (`totalTokens` e.g. `🪙 149.3K`: input + output tokens of the session; `"split": true` shows `123.1K↑ 355.0K↓`)
- Estimated session spend (`cost` e.g. `💵 $0.42`: `cost.total_usd`, prefixed with `~` when `cost.estimated` is `true`, showing `<$0.0001` for sub-0.01¢ spend; `"split": true` adds subagent spend when `cost.subagent_usd > 0`, e.g. `$0.42 · subagents $0.13`; `"budget": 5` adds the percentage used and alerts at `warn` / `crit` like the token usage widgets; `"budgetMode": "remaining"` shows the remaining balance (`$1.50 left (30%)`), or net overage (`+$1.20 over`) once spend exceeds `budget`; add `"overage": 2` (**Overage buffer** in the editor) for a soft-target buffer where crossing `budget` warns (`+$1.20 / $2.00 over` in remaining mode) and reaching `budget + overage` triggers danger/blink; hidden until reported)
- Tokens over all your conversations, each opt-in: `tokensToday` (`📈 Today: 1.2M`, the current calendar day, in `clock.timeZone` when set), `tokensWeek` (`📊 7d: 8.4M`, the last 7 rolling days, today included), `tokensCycle` (`🔁 Cycle: 5.2M`, the active 7-day quota cycle), and `tokensMonth` (`🗓️ 30d: 24.5M`, the last 30 days, today included). They need Node 22.13 or newer (`node:sqlite`); on older Node they stay hidden and `doctor` says so.
  - Input plus output tokens, the same meaning as `totalTokens`; `"split": true` shows `1.0M↑ 245.3K↓`.
  - `"budget": 2000000` adds the share used (`Today: 1.2M (60%)`) and turns to the caution and danger colors at `warn` / `crit` percent used (70 and 90 by default, from `thresholds.contextWarn` / `contextCrit`), with `blink` like the context widgets. Add `"budgetMode": "remaining"` (**Budget display** in the editor) to show remaining tokens (`800.0K left (40%)`), or net overage (`+150.0K over`) once usage exceeds `budget`. Add `"overage": 500000` (**Overage buffer**) to treat `budget` as a soft target (caution past `budget`, `+150.0K / 500.0K over` in remaining mode) and `budget + overage` as the hard danger cap.
  - Read from agy's own conversation databases (`~/.gemini/antigravity-cli/conversations/*.db`), read-only: only the token counts, model identifiers, response IDs (so a response counted twice—including responses copied into a forked conversation—is counted once) and timestamps, never a message or a name. Per-request counts, timestamps, and a truncated SHA-256 hash of each response ID (never the raw ID)—storing model names once per conversation and keeping requests only back to the horizon the enabled widgets or `usage` command need—are cached per database in `.usage-cache.json` in the install folder, so a database is read again only when it changes or when a wider window needs older history, at most about 100 ms of reading per refresh, and changing `clock.timeZone` no longer triggers a re-read. Until every conversation covering a window has been read, the day, 7-day and 30-day widgets stay hidden rather than show a total that is too low. Conversations deleted with `agy conversations clean` drop out of the totals with their usage; `agy conversations compact` keeps every count, and its backups (in `conversations_precompact`) aren't counted. Previews (the interactive editor, `render --demo`) only use that cache, so the widgets show there once the bar has run in agy.
  - Run `npx agy-powerline usage` for an on-demand terminal dashboard, the same one the interactive editor's read-only `Usage` (`u`) tab shows, plus a Quotas card the tab doesn't have (see below): Today, 7-day and 30-day KPI cards with token totals, estimated USD spend and cache-hit share, a breakdown in 7 or 8 rows, one day each over 7 days and equal spans of 2, 4 or 12 days ending today over 14, 30 or 90 days (each labeled with the dates it covers, empty ones faded; `--weekly` and `--monthly` group by calendar week or month instead) beside the per-model card, then a Highlights card beside the heatmap (the `budget` set on `tokensToday`, `tokensWeek`, `tokensMonth`, `costToday`, `costWeek` or `costMonth` with its share used in the bar's caution and danger colors, or a hint on where to set one, then the daily average, cost per 1M tokens, busiest day and active days over the chosen window), a GitHub-style weekday activity heatmap over the last 155 days with streaks and the busiest weekday, and a per-model card with each model's share and cost that lists the same models in every window (those agy offers plus any the scanned history used, except Gemini 4 Argon and the Gemini Flash models, which Google retired; their tokens still count in the totals), the ones the window didn't use faded, with a total row. A conversation it can't read (locked, busy or not agy's format) is counted as skipped and left out of the totals. Pass `7d`, `14d`, `30d` or `90d` for the window (default `90d`; no other value is accepted). Options: `--weekly`, `--monthly`, `--heatmap`, `--refresh` to force rescanning local databases, `--json` for machine-readable JSON, `--csv` for CSV period export, and `--no-quota` to skip the live quotas. The command (not the editor's tab) also runs your installed `agy usage --json` (agy 1.5.22+, signed in, 5 s timeout) for a Quotas card: each 5-hour and weekly quota with a meter, the share left (or used), the pace marker and the time to reset (one faded line for a quota that doesn't apply or whose window hasn't started), in your theme's colors and `thresholds.quotaWarn` / `thresholds.quotaCrit`, then **This cycle**, the tokens and estimated cost since the weekly quota cycle started (the `tokensCycle` / `costCycle` totals). With the cycle known, Highlights also shows a `budget` set on `tokensCycle` or `costCycle`. When agy is missing, too old, slow or fails, the card says so in one line; `--json` gains `quota` (`fetchedAt`, `buckets`, `cycle`, or `error`), and `--csv` never asks agy. A walkthrough: [Track your Antigravity token usage and cost](guides/antigravity-usage-and-cost.md).
- Estimated multi-day USD spend across all your conversations, each opt-in: `costToday` (`💵 Today: ~$4.20`), `costWeek` (`💰 7d: ~$18.40`), `costCycle` (`🔁 Cycle: ~$12.40`), and `costMonth` (`💳 30d: ~$62.10`). Needs Node 22.13+ (`node:sqlite`) and reads the same local `.usage-cache.json` completely offline (zero network calls).
  - Always prefixed with `~` because local pricing is an estimate (using per-model input, cache-write, cached-read, and output/thinking rates). Built-in rates cover the models agy offers: Gemini Helium, Gemini 4 Hydrogen, Neon and Carbon, and Claude Opus and Sonnet 5.5, at their Gemini API Standard and Claude API list prices from December 2026 (Carbon uses its introductory $2/$10/$0.10 rates for days before December 1, 2026; Claude cache writes use the default 5-minute rate of 1.25× input, which is a lower bound if agy uses 1-hour caching; starting January 12, 2027, Gemini 4 Hydrogen, Neon and Carbon cache writes use 1.25× input while days before keep the input rate, and Gemini Helium keeps no cache-write fee because its pricing lists implicit caching only and no official page places it under "Gemini 4 models"; Batch jobs are excluded upstream, and agy can't tell Batch from Standard, so estimates use Standard). Any other model uses a fallback rate of $0.75 input, $3.75 output and $0.075 cached per 1M tokens; set your own with `"pricing"` below.
  - Supports USD `"budget"`, `"overage"`, `"budgetMode": "remaining"`, `"showAbove"`, and `warn` / `crit` / `blink` just like `cost`.
  - Override rates per model (USD per 1M tokens) in `~/.agy-powerline/statusline.config.json` with a top-level `"pricing"` map (never read from CWD): `{ "pricing": { "gemini-4-neon": { "input": 3, "output": 15, "cached": 0.15 } } }` (optional `"cacheWrite"` defaults to `"input"`). Invalid entries are ignored and reported by `doctor`.
  - None of the built-in models has a long-context tier. For an override that does, `inputGt` / `outputGt` / `cachedGt` / `cacheWriteGt` apply per request. If a request's own prompt (input + cached + cache-creation tokens) is more than 200,000 tokens, the whole request, output included, is billed at those rates. Usage added up across a conversation or a day never switches to the higher tier. The 200K cutoff can't be changed (`doctor` reports a `threshold` key). If `cachedGt` or `cacheWriteGt` is left out, each scales with the input tier (`rate × inputGt / input`).
- `tokensCycle` and `costCycle` use the exact active 7-day quota window, from `reset_time - 7 days` through the current time. This is different from `tokensWeek` / `costWeek`, which remain rolling 7-day totals.
  - `"bucket": "auto"` (default) follows the active model, [matched the same way as `quota`](payload.md#which-buckets-count-for-the-model), and chooses its tightest valid weekly quota. It never uses the other family's reset: a Claude model without a valid `3p-weekly` reset hides the cycle widget. You can pin it to `"gemini-weekly"` or `"3p-weekly"`.
  - A valid, future ISO `reset_time` is required. If the selected weekly bucket has no usable reset time, the cycle widget hides rather than falling back to a rolling total.
  - Request timestamps are kept as UTC timestamps, so resets at arbitrary minutes (for example 14:30 UTC) are counted exactly. Changing `clock.timeZone` does not change the quota-cycle boundary.
  - Both cycle widgets support `split`, `budget`, `overage`, `budgetMode`, `showAbove`, and `warn` / `crit` / `blink`; `costCycle` uses the same local model pricing as `costWeek`.
- Prompt cache hit rate (`cacheHit` e.g. `⚡ 85%`: share of the latest prompt read from cache). With `"coldWarn": true`, a large prompt (>= 80,000 tokens by default) with a low cache hit rate (< 25% by default) shows a caution alert and a short `cold` indicator (e.g. `⚡ 8% cold`), so a cold-cache resume stands out. Optional overrides: `"coldBelow"` (percent, default 25) and `"coldMinTokens"` (default 80000). Off by default; when unset, output is unchanged.
- Custom shell command (`exec`, see [below](#shell-command-widget-exec))
- Environment variable (`env`, e.g. `{"id": "env", "var": "AWS_PROFILE", "label": "AWS"}` shows `🔧 AWS: dev`; zero subprocesses, hidden when unset or secret-named)
- Custom text badge (`customText`, e.g. `{"id": "customText", "text": "Production"}` shows `🏷️ Production`; hidden without `text`)
- Active non-default agent (`agent` e.g. `🧩 reviewer`: hidden when using the default agent), plan tier, agent state (`agentState`, including pending tool confirmation when `tool_confirmation_pending` is `true`; `"fixedWidth": true` (**Fixed width** in the editor) keeps its state text 10 columns wide so later widgets don't move, showing a confirmation as `confirm` alone), CLI version
- Artifact count
- Running subagents and background tasks (`tasks` e.g. `👥 2 subagents, 1 task`: subagents whose `status` is `running`, and `task_count`; a lone running subagent shows its name and what it's doing, `👥 research: List the files…`, cut to fit and back to `1 subagent` on a narrow terminal; `"names": true` (**Subagent names** in the editor) names subagents running in parallel too, `👥 research: List the files · review: Check the tests` (up to three, each role cut to 20 columns, then `+N` for the rest), keeping just their names (`research · review`), then the count, on a narrower terminal; hidden when nothing runs), and queued user messages (`queue` e.g. `📨 Queue: 2`: `pending_input_count`, hidden when `0`)
- Approval and Vim mode (`mode` e.g. `🧭 accept-edits, NORMAL`: `cycle_mode` and `vim.mode`; `accept-edits` and `plan` show in the caution color, `auto`, agy's default mode since agy 1.5.7, in the neutral color; hidden in agy's Default mode with Vim editing off)
- Conversation title (`title` e.g. `💬 Fix the config loader`: `conversation_title` on one line, cut to 30 columns; hidden until the conversation has a title; among the first widgets dropped when a row doesn't fit)
- Session ID (`sessionId` e.g. `🧵 Session ID: a1b2c3d4`): current session ID from `conversation_id` (falling back to `session_id`), shortened to 8 columns (8 characters for a UUID) by default. Set `"full": true` (**Full ID** in the editor) to display the full ID (shortens back to 8 columns when fitting a narrow terminal before dropping). Pass the short ID to `/resume` to jump to that conversation when the prefix is unique, for example `/resume a1b2c3d4`. Opt-in only: read in memory only when configured and never written to debug dumps, logs, caches, or `exec` payloads; hidden when missing.
- Session time (`sessionTime` e.g. `⏱️ Session: 25m`): elapsed time since the most recently modified conversation file was created. It reads only the creation and modification times of `.db` and `.db-wal` files in `~/.gemini/antigravity-cli/conversations`; it never reads their contents. Shows `25m`, then `2hr 5m`, then `1d 3h`; hidden for the first minute. With two agy windows, the most recently modified conversation wins. The folder is listed at most once a minute (`.session-cache.json` keeps three timestamps, no file names). It hides when the latest file has been idle for more than 30 minutes, its creation time is missing or invalid (some Linux filesystems don't record one), or there are more than 2,000 conversation files. Previews don't read this folder.
- Operating system (`os` e.g. `🍎 macOS`: Windows, macOS, Linux or WSL, read from the machine agy runs on, not the payload)
- Cache read / create
- Current user and short host name (`host` e.g. `👤 alex@devbox`: reads the user from OS account info (falling back to `USER` / `USERNAME`) and the hostname up to the first dot)
- RAM usage of your machine (`ram`, read from the OS; caution color from 80%, danger from 90%)
- Sandbox with network security state (`sandbox (net)` vs `sandbox (isolated)`)
- Flex Separator (grows to fill `terminal_width`)
- New Line (starts another statusline row)

## Widget options

Any widget accepts these options:

```json
{ "id": "git", "color": "#ff8800", "textColor": "#1a1a1a", "bold": false, "raw": true }
```

- **`color`**: a theme color slot (`model`, `git`, `meta`, `caution`...), a basic name (`blue`, `green`, `orange`, `cyan`, `red`, `yellow`, `magenta`, `white`), or hex / `rgb(r, g, b)`. It's the pill color in Pills and the text color in Lines. Caution and danger colors still take over when a quota or the context runs low, so alerts never blend in.
- **`textColor`**: the text color (on the pill in Pills; the plain text parts in Lines).
- **`warnColor`**, **`critColor`**, **`warnTextColor`**, **`critTextColor`** (quota, context and reset widgets; `warnColor` and `warnTextColor` also on `cacheHit`): their own caution and danger colors. See [Alerts and thresholds](#alerts-and-thresholds).
- **`bold`**: `false` drops bold in Pills (on by default); `true` makes a Lines widget bold.
- **`raw`**: `true` shows only the value, without icon or label: `72.0% rem` instead of `⏳ 5h: 72.0% rem`.
- **`label`**: your own name before the value, up to 20 columns (a longer one is cut with `…`): `{ "id": "fiveHourPct", "label": "Quota" }` shows `⏳ Quota: 72.0% rem`. `""` removes the name. Widgets that show only their icon (`model`, the meters, `context`...) show a label you set. `raw`, minimalist mode and fitting a row to a narrow terminal still hide it. `exec` and `customText` keep their own options (see below). In the editor: **Label text**.
- **`icon`**: your own icon, one emoji or up to two characters: `{ "id": "fiveHourPct", "icon": "🔋" }` shows `🔋 5h: 72.0% rem`. `""` removes the icon; a wider one is ignored. It also replaces icons that change with the state (idle agent, sandbox with network, the `os` widget's system). ASCII mode draws no icons, so it's ignored there. In the editor: **Icon**.
- **`depth`** (`cwd` only): an integer from 1 to 10 keeps the root and last N folders, replacing the middle with `…` (`...` in ASCII mode). `/` and `\` paths are supported; invalid values are ignored. The editor offers 1 to 4; set a higher depth in the config file.
- **`fish`** (`cwd` and `git`): `true` abbreviates parent folders to their first character (or dot plus first character for hidden folders like `.gemini` → `.g`, keeping the last `depth` folders or 1 by default in full) on `cwd`, and slash-separated branch prefixes (`feature/auth/oauth-login` → `f/a/oauth-login`) on `git`. Can combine with `depth` and `maxWidth`. In the editor: **Fish style**.
- **`link`** (`cwd`, `project`, `git`, `gitSha`): opt-in OSC 8 clickable terminal hyperlinks (in the editor: **Hyperlink**). On `cwd` and `project`, `"file"` (or `true`) links to `file://...` and `"vscode"`, `"cursor"`, or `"zed"` links directly into your editor (`vscode://file/...`, etc.). On `git` and `gitSha`, `true` reads `[remote "origin"]` directly from `.git/config` (zero subprocess spawns, embedded credentials stripped) and links the branch (`/tree/<branch>`) or commit (`/commit/<sha>`), skipping detached HEADs on `git`. Bitbucket Cloud links use `/src/<branch>` and `/commits/<sha>`, Azure DevOps links use `?version=GB<branch>` and `/commit/<sha>`, and Azure DevOps SSH remotes link to the repository's `dev.azure.com` page. Visible clipping (`depth`, `fish`, `maxWidth`) keeps the full target URL while clipping only the displayed text. Automatically suppressed in ASCII mode (`ascii: true`) and when color is off (`NO_COLOR` / `--color none`).
- **`full`** (`sessionId` only): `true` displays the full session ID instead of the default 8-column prefix (shortens back to 8 columns when fitting a narrow terminal before dropping). In the editor: **Full ID**.
- **`maxWidth`**: an integer from 4 to 200 clips only the value, with `…` (`...` in ASCII mode). It applies to `cwd`, `project`, `git` (branch only), `title`, `sessionId`, `model`, `agent`, `customText`, `exec`, `env` and `gitWorktree`; invalid values are ignored. On `title`, it replaces the built-in 30-column limit; on `sessionId`, it clips after default 8-column shortening, so widths above 8 require `"full": true`. The icon, label, dirty marker, git operation and ahead/behind counts are not included in the limit, and on `exec` the `[cmd]` preview placeholder is never cut. The editor steps from 10 to 80 columns by 5; set other widths in the config file.

| Option        | Configuration                     | Example                                                                |
| ------------- | --------------------------------- | ---------------------------------------------------------------------- |
| Folder depth  | `{ "id": "cwd", "depth": 2 }`     | `~/Documents/repos/app/src` → `~/…/app/src`                            |
| Fish style    | `{ "id": "cwd", "fish": true }`   | `~/Documents/repos/app/src` → `~/D/r/a/src`                            |
| Maximum width | `{ "id": "git", "maxWidth": 10 }` | `feature-with-a-long-name` → `feature-w…` (`feature...` in ASCII mode) |

**Minimalist mode** turns `raw` on for every widget, which makes the bar much narrower on small terminals. Set `"minimalist": true` or toggle **Minimalist mode** in the Settings tab (`i`) in the editor. A widget with `"raw": false` keeps its label even then.

## Quota pace marker

Every 5h, 7d and third-party quota meter carries a marker, a larger dot `●` in the default Pills meter and `┃` in the others (`|` in ASCII mode), at the point the quota window has reached. The bar fills from the left as quota is used (the light dots are the fill), so you can read it at a glance:

```
⏳ •••••●••••••  72.0% rem    fill behind the marker: you're using quota slower than time passes
📅 •••••••••●••  21.0% rem    fill past the marker: at this rate the quota runs out before it resets
```

The marker needs no extra data: it comes from the reset time Antigravity already sends and the fixed 5-hour and 7-day window lengths. It's hidden when the reset is further away than the window itself. Turn it off with `"pacing": false` (or **Quota pace marker** in the Settings tab (`i`) in the editor), or per widget with `"pace": false`.

### Pace delta

The percentage widgets (`fiveHourPct`, `weeklyPct` and `quota`) have no meter, so they have no marker. They can show the same thing as a number instead, the share used minus the share of the window gone, in whole points:

```
⏳ 5h: 72.0% rem ⇣16%    16 points of headroom: you're using quota slower than time passes
📅 7d: 21.0% rem ⇡3%     3 points faster than sustainable: at this rate the quota runs out before it resets
```

It's off by default. Turn it on per widget with `"paceDelta": true`, or with **Pace delta** in the widget's options in the editor:

```json
{
  "widgets": [
    { "id": "fiveHourPct", "paceDelta": true },
    { "id": "weeklyPct", "paceDelta": true }
  ]
}
```

- The arrows are `^` and `v` in ASCII mode, the ones the git widget uses for ahead and behind.
- Nothing is added when you're on pace (less than half a point either way), or when the window length is unknown (a reset further away than the window, or a quota the `quota` widget doesn't know the window of).
- The delta keeps the widget's color, which follows the share left (`warn`, `crit`); it doesn't turn to the danger color on its own.
- It's independent of `"pacing"` and `"pace"`, which only set the meters' marker.
- On a terminal too narrow for the row, the delta goes before any widget is dropped.

### Run-out forecast (`forecast`)

The same percentage widgets (`fiveHourPct`, `weeklyPct`, and `quota`) can also estimate when quota runs out at your current burn rate across the current window, or show the average burn rate itself:

```
⏳ 5h: 21.0% rem · ~1hr 12m     countdown until exhaustion
⏳ 5h: 21.0% rem · ~15:40       exact run-out time ("forecast": "time")
⏳ 5h: 72.0% rem · 13%/h        average burn so far ("forecast": "rate")
📅 7d: 21.0% rem · 15%/d        7-day window uses %/d (localized unit)
```

Set `"forecast": "countdown"`, `"forecast": "time"`, `"forecast": "rate"`, or `"forecast": true` (follows `resetFormat`), or cycle **Run-out forecast** in the editor:

- Computed statelessly from elapsed window time and quota remaining (zero disk writes).
- `"rate"` shows the measured average since the window started (no `~` prefix): `%/h` on 5-hour windows and `%/d` on 7-day windows (using the bar language's day/hour units), `<0.1` below 0.1, one decimal below 10 (e.g. `4.0%/h`), whole numbers from 10 up (e.g. `38%/h`), and `>999` above 999.
- `"countdown"`, `"time"`, and `"rate"` all hide during the first 10 minutes of a fresh window, when the window length or reset time is missing/expired, when nothing has been used (`100%` left), or when the quota is empty (`0%` left). `"countdown"` and `"time"` also hide when usage is at or under an even pace (the quota will last until the reset); `"rate"` stays shown.
- Drops before any widget when fitting a row to a narrow terminal (`compact`).

### Quota perspective (`quotaMode`)

By default (`"quotaMode": "remaining"`), quota widgets (`quota`, `fiveHourBar`, `fiveHourPct`, `weeklyBar`, `weeklyPct`, `thirdPartyFiveHour`, `thirdPartyWeekly`) show the percentage remaining (`72.0% rem`). Set `"quotaMode": "used"` — or cycle **Quota display** in the Settings tab (`i`) in the editor — to display quota consumed instead (`28.0% used`), localized in every supported bar language. Meters continue filling left-to-right by usage consumed alongside the pace marker, and warning/danger thresholds continue triggering at the same usage levels.

### Zero 5h when 7d is 0% (`zeroFiveHourWhenWeeklyEmpty`)

When a 7-day quota reaches `0%` remaining, Antigravity can still report its paired 5-hour bucket at `100%` (for example `3p-5h` with `"disabled": true`). Set `"zeroFiveHourWhenWeeklyEmpty": true` — or toggle **Zero 5h when 7d is 0%** in the Settings tab (`i`) in the editor — to show `0.0% rem` (`100.0% used` when `quotaMode` is `"used"`) on all 5-hour quota widgets (`fiveHourBar`, `fiveHourPct`, `thirdPartyFiveHour`) whenever the matching 7-day quota is at `0%`, even when `3p-5h` is marked `disabled`.

## Meter styles

Pills draw meters as small dots, Lines as larger ones and Classic as blocks. `"meterStyle"` picks another look for every meter, and `"meter"` on a meter widget (`fiveHourBar`, `weeklyBar`, `thirdPartyFiveHour`, `thirdPartyWeekly`, `context`) for that one; the widget's value wins. The editor sets the per-widget one (Enter on a meter widget, then **Meter**).

```json
{ "meterStyle": "squares", "widgets": [{ "id": "fiveHourBar", "meter": "blocks" }] }
```

| Id                  | Filled                       | Empty                  | Example (50%)           |
| ------------------- | ---------------------------- | ---------------------- | ----------------------- |
| `pips` (Pills' own) | `•` in the pill's text color | `•` in a fainter color | the default Pills meter |
| `cells`             | background color             | darker background      | solid colored blocks    |
| `dots` (Lines' own) | `●`                          | `●` in a track color   | the default Lines meter |
| `blocks`            | `█`                          | `░`                    | `█████░░░░░`            |
| `shade`             | `▓`                          | `░`                    | `▓▓▓▓▓░░░░░`            |
| `squares`           | `■`                          | `□`                    | `■■■■■□□□□□`            |
| `braille`           | `⣿`                          | `⣀`                    | `⣿⣿⣿⣿⣿⣀⣀⣀⣀⣀`            |
| `rings`             | `●`                          | `○`, faded             | `●●●●●○○○○○`            |
| `ramp`              | `█`, ok to caution to danger | `░` in the track color | `█████░░░░░`            |

- `cells` exists only in Pills; Lines draws `dots` and Classic `blocks` instead. ASCII mode draws `pips` as `cells`. An unknown id is ignored and each layout draws its own.
- `pips` marks the pace with a larger dot `●` instead of `┃`. In Pills it draws on the pill's color: filled dots in the pill's text color, empty ones in the pill's color moved toward it until they reach a 3:1 contrast, so both show on bright and deep pills alike.
- `ramp` shades each filled cell by its place along the meter, from the theme's ok color through caution to danger, so a fuller meter ends in a warmer color; `rings` keeps the fill's color and fades the empty rings toward the track. Both show their colors in Lines and Classic.
- In Pills the other glyph styles draw on the pill's color: filled glyphs in the pill's text color, empty ones dimmed. In Lines the filled part keeps its ok, caution or danger color and the empty part the track color.
- In Classic every style draws its empty part in the same color as the fill, with a heavy `┃` (or `●` for `pips`) as the pace marker.
- Meters keep their width (12 columns in Pills, 25 in Lines and Classic, 12 when fitted to a narrow terminal) and the pace marker stays where it is.
- ASCII mode always draws `#` and `-` (and `|` for the pace marker), whatever the style.

## Reset times and clock

`fiveHourReset` and `weeklyReset` can show when the quota resets instead of how long until it does:

```json
{ "id": "fiveHourReset", "format": "time" }
```

- **`format`**: `"countdown"` (`2hr 47m`, the default), `"time"` (`6:33pm`; weekly adds the date, `oct 10, 2:50pm`) or `"both"` (`6:33pm (2hr 47m)`).
- **`resetFormat`** _(top-level default)_: sets the default format (`"countdown"`, `"time"`, or `"both"`) for all reset timer widgets (`fiveHourReset`, `weeklyReset`), or cycle **Reset format** in the Settings tab (`i`) in the editor. A widget's own `"format"` still overrides it.

How times look is set once for every widget under `"clock"`:

```json
{ "clock": { "hour12": false, "timeZone": "Europe/Paris", "locale": "fr-FR" } }
```

- **`hour12`**: `true` for `6:33pm`, `false` for `18:33`. Left out: 12-hour in the built-in style, or the locale's own habit when `locale` is set. Cycle **Clock format** (`auto (locale)`, `24h`, `12h`) in the Settings tab (`i`) in the editor.
- **`timeZone`**: any IANA zone (`America/New_York`, `Asia/Tokyo`). Default: the machine's local time.
- **`locale`**: a language tag (`de-DE`, `ja-JP`) for localized month names and time formats (`10. Okt., 14:50`). Default: the compact built-in English style.

Unknown zones and locales are ignored. Everything comes from Node's built-in `Intl`; nothing is downloaded.

## Language

The bar's own words follow `"language"`: widget labels (`Reset`, `Context`), `rem` after a quota, the units in `2hr 47m`, `1 subagent`, `[cmd]`.

```json
{ "language": "en" }
```

- **Codes:** `en` (English, the default), `fr` (French), `es` (Spanish), `ja` (Japanese), `zh-CN` (Simplified Chinese), `ko` (Korean) and `de` (German).
- **Fallback:** a region code uses its language (`en-GB` gives `en`). A code without messages shows English, and `doctor` says so.
- **What stays as it is:** model names, branches, folders and everything else agy sends, git operation names (`REBASE`), and numbers (`72.0%`). Dates and times follow `clock.locale` (above). A widget's own `label` is shown as you wrote it. The [usage dashboard](guides/antigravity-usage-and-cost.md) (`npx agy-powerline usage` and the editor's `Usage` tab) follows `"language"` too, with its own month and weekday names; its `--json` and `--csv` output stays the same in every language. The rest of the CLI, the interactive editor and `doctor` stay in English.
- **Setting it:** `init --language <code>`, or `render --language <code>` to [try one without saving it](#try-a-look-without-saving-it). In the editor, open the Settings tab (`i`) and cycle **Bar language**.

## Alerts and thresholds

Quota and context widgets change color as they get low or full: the theme's ok color, then caution, then danger. Critical ones can also blink.

```json
{
  "thresholds": {
    "quotaWarn": 20,
    "quotaCrit": 10,
    "contextWarn": 70,
    "contextCrit": 85,
    "blink": true
  }
}
```

- **`quotaWarn`** _(default: `30`%)_: remaining quota at which the 5h/7d widgets turn to the caution color.
- **`quotaCrit`** _(default: `10`%)_: remaining quota at which they turn to the danger color.
- **`contextWarn`** _(default: `70`%)_: used context at which the context widgets turn to the caution color.
- **`contextCrit`** _(default: `90`%)_: used context at which they turn to the danger color. Antigravity's `exceeds_200k_tokens` also triggers it.
- **`blink`** _(default: `false`)_: `true` makes danger-level widgets blink; `"warn"` makes caution-level ones blink too. ASCII mode never blinks. Toggle **Alert blink** in the Settings tab (`i`) in the editor, or cycle **Warning sensitivity** (`default`: 30/10% quota and 70/90% context, `early`: 40/20% and 60/80%, `relaxed`: 20/5% and 80/95%; hand-edited values stay `custom` until cycled or reset).
- **Per widget**: any quota or context widget takes its own `warn`, `crit` and `blink` (e.g. `{"id": "fiveHourBar", "warn": 20, "crit": 10, "blink": true}`).
- **Reset timers**: `fiveHourReset` and `weeklyReset` turn to the caution or danger color with their quota (using their own `warn` / `crit`, or `thresholds`), but never blink.
- **Alert style (`alerts.style`)**: in Pills, `"background"` (the default) colors the whole pill; `"foreground"` turns the pill neutral and colors its text and meter fill instead. The neutral pill is the widget's text color (dark on dark themes, white on light ones), where every theme's caution and danger colors read well, or the widget's own `color` if it sets one. Lines and Classic always color the text, so they ignore it. A color a widget sets itself is used as is. Cycle **Alert style** in the Settings tab (`i`) in the editor.

```json
{
  "alerts": { "style": "foreground" }
}
```

- **Alert colors per widget**: quota, context and reset widgets take `warnColor` and `critColor`, their own caution and danger colors (the pill in `"background"` style; the text in `"foreground"` style and in Lines and Classic). `cacheHit` also takes `warnColor` for its cold-cache alert (it has no danger level). In Pills with `"background"` style, `warnTextColor` and `critTextColor` set the text on that caution or danger pill (`warnTextColor` also on `cacheHit`). Each takes the same values as [`color`](#widget-options). The theme's `caution` and `warn` colors still apply everywhere else. `doctor` reports a value it can't read, an alert color on a widget that doesn't alert, and a caution or danger pair you set with a contrast below 3:1. In the editor: **Caution color** and **Danger color**.

```json
{
  "alerts": { "style": "foreground" },
  "widgets": [
    { "id": "quota", "color": "#2b2f3a", "warnColor": "#f5a623", "critColor": "#ff6b6b" },
    { "id": "contextPct", "critColor": "#9b3b3b", "critTextColor": "#ffffff" }
  ]
}
```

- **Visibility per widget**: quota widgets (`quota`, `fiveHourBar`, `fiveHourPct`, `weeklyBar`, `weeklyPct`, `thirdPartyFiveHour`, `thirdPartyWeekly`) and their reset widgets (`fiveHourReset`, `weeklyReset`) take `showBelow`, a remaining-quota percentage from 0 to 100. The widget hides while more remains and appears at or below the threshold. A reset widget uses its own quota window. Context widgets (`context`, `contextPct`, `contextTokens`) take `showAbove`, a used-context percentage from 0 to 100; they hide below the threshold and appear at or above it, or as soon as Antigravity reports `exceeds_200k_tokens` (the danger color). Budget-backed widgets (`cost`, `costToday`, `costWeek`, `costCycle`, `costMonth`, `tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`) also take `showAbove` when a positive `budget` is set, hiding while less than that percentage of the budget is used (ignored when `budget` is unset). Both options are unset by default (`always` in the editor); values that aren't numbers from 0 to 100 are ignored.

```json
{
  "widgets": [
    { "id": "weeklyBar", "showBelow": 50 },
    { "id": "contextPct", "showAbove": 60 },
    { "id": "cost", "budget": 5, "showAbove": 50 }
  ]
}
```

- **Context compaction ceiling (`compactionLimit`)**: models with a `1.0M` (`1048576`) context window often trigger Antigravity auto-compaction earlier (e.g. at `256000` or `512000` tokens). Adding `"compactionLimit"` to `context`, `contextPct` or `contextTokens` measures the percentage, meter, token denominator, `warn`/`crit`/`blink` thresholds and `showAbove` against that ceiling (clamped at `100.0%` once used tokens pass it), and supersedes Antigravity's fixed `exceeds_200k_tokens` danger flag so caution thresholds work smoothly. Figures measured against the ceiling are estimates and carry a `~`, like estimated costs: `150.0K/~256.0K (~58.6%)`. Without `compactionLimit` the widgets show Antigravity's own `used_percentage` and window, unmarked. agy doesn't send or publish its compaction thresholds, so agy-powerline never guesses one. The value must be a whole number of tokens from `1024` to `100000000`, and below the context window: anything else is ignored, and `doctor` reports values outside that range. [How the limits are resolved](payload.md#context-limits). Cycle presets (`off`, `200.0K`, `256.0K`, `512.0K`) under **Compaction limit** in the editor, or set any token count in `statusline.config.json`:

```json
{
  "widgets": [{ "id": "context", "compactionLimit": 256000 }]
}
```

## Shell command widget (`exec`)

Runs a shell command of your choice and shows the first line of its output:

```json
{
  "id": "exec",
  "cmd": "git stash list | wc -l",
  "label": "Stash",
  "icon": "📦",
  "interval": 10,
  "timeout": 500,
  "color": "git"
}
```

- **`cmd`** _(required)_: Shell command to execute. The first non-empty line of stdout is trimmed and rendered.
- **`interval`** _(optional, default: `10`s)_: how long the output is reused. Refreshes within the interval read it from a cache file (`.exec-cache.json`) shared by all agy windows, without running the command again; the command runs at most once per refresh.
- **`timeout`** _(optional, default: `500`ms, capped at `5000`ms)_: a command that takes longer is stopped; the widget keeps showing its last output, or hides if there is none.
- **`label`** _(optional)_: Text label prefix (e.g. `Stash: 3` in lines layout, `📦 Stash: 3` in pills layout).
- **`icon`** _(optional, default: `⚡`)_: Custom emoji/symbol. Set to `""` to hide the icon.
- **`color`** _(optional)_: a theme color slot or color name (e.g. `git`, `model`, `warn`, `blue`, `green`, `orange`, `cyan`).
- **`payload`** _(optional, default: `false`)_: `true` sends the session JSON Antigravity passed to the bar (model, folders, quotas, context, `terminal_width`...) to the command on stdin, as one line. Your account email, session and conversation IDs, and transcript path are removed first, and control characters are stripped from its text. The output is still cached for `interval` seconds, so a command that follows the session may lag that much; use `"interval": 0` to run it on every refresh. Without `payload`, the command's stdin is empty.
- **`colors`** _(optional, default: `false`)_: `true` keeps the colors and styles the command prints (SGR sequences such as `\x1b[31m`). Every other escape sequence is still removed, and after a reset in the output the widget gets its own colors back. With `NO_COLOR` or `--color none` the command's colors are dropped too.
- **Several at once**: unlike most widgets, `exec` can appear more than once (e.g. one for Git stashes, another for the Kubernetes context). The editor (Enter on the widget) toggles **Session JSON** and **Keep colors**.

**Safety rules for `exec`:**

- The command runs on every refresh (subject to `interval`), in the session's working directory, with your user's permissions. Only add commands you would run in any repo.
- Commands only run from a config you own: the global install (`~/.agy-powerline`) or `AGY_POWERLINE_HOME`. A copy of the scripts anywhere else (for example committed inside a repo) shows `[blocked]`.
- CLI previews (`npx agy-powerline`, `theme`, `gradient`, `layout`, `preset`, `caps`, `render --demo` and the preview in `doctor`) never run commands; they show `[cmd]` instead. `doctor`'s live check runs your configured statusline once, as Antigravity does, so `exec` widgets run there.
- Output is stripped of escape sequences and control characters (all but colors with `"colors": true`) and capped at 80 visible characters.

### Recipes

Each one is a widget to add to `widgets`. `node -e` commands work the same in Windows `cmd` and macOS/Linux shells; the others say when they differ.

**A field of the session.** Any value in the session JSON, here the model id:

```json
{
  "id": "exec",
  "cmd": "node -e \"console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).model.id)\"",
  "payload": true,
  "interval": 0,
  "label": "Model id"
}
```

**Git stash count.** macOS/Linux: `"cmd": "git stash list | wc -l"`. Windows: `"cmd": "git stash list | find /c /v \"\""`.

**Node version.**

```json
{ "id": "exec", "cmd": "node -v", "label": "Node", "interval": 300 }
```

**Kubernetes context.** `kubectl` can be slow to start, so it gets a longer timeout and interval:

```json
{
  "id": "exec",
  "cmd": "kubectl config current-context",
  "icon": "☸️",
  "timeout": 2000,
  "interval": 30
}
```

**AWS profile.** The environment agy was started with (reads the environment directly with zero subprocesses, and automatically blocks secret-named variables like `*TOKEN*` or `*KEY*`):

```json
{ "id": "env", "var": "AWS_PROFILE", "label": "AWS" }
```

**Days left until a date.**

```json
{
  "id": "exec",
  "cmd": "node -e \"console.log(Math.ceil((new Date('2026-12-31') - Date.now()) / 864e5) + ' days')\"",
  "icon": "📆",
  "interval": 3600
}
```

**Today's agy tokens (ccusage).** [ccusage](https://github.com/ccusage/ccusage) reads agy's local conversation data too; `ccusage antigravity daily` prints the tokens per day. This shows today's total, formatted like the bar (`📈 agy: 1.2M today`), and hides when there's none:

```json
{
  "id": "exec",
  "cmd": "ccusage antigravity daily --last 1 --json --offline | node -e \"let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{let n=0;try{n=Number(JSON.parse(s).totals.totalTokens)||0}catch{}if(n)console.log((n>=1e6?(n/1e6).toFixed(1)+'M':n>=1e3?(n/1e3).toFixed(1)+'K':n)+' today')})\"",
  "icon": "📈",
  "label": "agy",
  "interval": 300,
  "timeout": 5000
}
```

- This runs ccusage, a separate tool, every 5 minutes. Install it once with `npm i -g ccusage`: through `npx` it would check the npm registry on each run, which is slower and needs the network. `--offline` keeps ccusage from downloading model prices. agy-powerline itself still makes no network calls.
- ccusage's total counts cached tokens too, so it can be higher than the bar's own [`tokensToday`](#widgets) widget, which counts input and output tokens without ccusage.
- The refresh that runs ccusage waits for it, up to `timeout` (5000 ms at most). If ccusage takes longer, the widget keeps its last value (hidden before the first one) and the problem log notes `EXEC_TIMEOUT`.

**Budget watch with subagents, quota forecast, and an optional external balance.** Combine remaining-budget `cost` (with subagent split), parallel `tasks`, and `quota` (`forecast`) for local spend and quota awareness; because agy's payload does not include external billing or credit balances and agy-powerline makes no network calls, an opt-in `exec` widget can read a locally cached balance file or your own CLI script:

```json
{
  "widgets": [
    { "id": "cost", "budget": 5, "budgetMode": "remaining", "split": true },
    { "id": "tasks", "names": true },
    { "id": "quota", "forecast": "countdown" },
    {
      "id": "exec",
      "cmd": "node -e \"const fs=require('fs'),p=require('path').join(require('os').homedir(),'.credits.json');try{const b=JSON.parse(fs.readFileSync(p,'utf8')).remaining;if(typeof b==='number')console.log('$'+b.toFixed(2)+' credits')}catch{}\"",
      "icon": "💳",
      "label": "Balance",
      "interval": 300
    }
  ]
}
```

**Another statusline script.** Any script that reads the session JSON on stdin and prints one line, colors included:

```json
{
  "id": "exec",
  "cmd": "node /path/to/my-statusline.js",
  "payload": true,
  "colors": true,
  "interval": 0,
  "timeout": 1000
}
```

## Pills: powerline styles, glyphs and row gaps

### Powerline styles

A style sets start caps, end caps and separators in one go. Switch with `npx agy-powerline caps <style>` or cycle **Style** in the TUI (`p`):

| Style             | Caps | Join | Look                                   |
| ----------------- | ---- | ---- | -------------------------------------- |
| `round` (default) | `/`  | ``   | Rounded capsules with rounded joins    |
| `angled`          | `/`  | ``   | Traditional Powerline arrows           |
| `slanted`         | `/`  | ``   | Diagonal cuts at both ends and between |
| `flat`            | none | none | Flush rectangular blocks               |

### Custom caps and separators

Every glyph is configurable under `"powerline"`, written as a hex code point:

```json
"powerline": {
  "enabled": true,
  "separators": ["E0B0", "E0B4"],
  "separatorInvert": [false, false],
  "startCaps": ["E0B6"],
  "endCaps": ["E0B4"]
}
```

- `enabled`: join adjacent widgets into one pill. `false` gives every widget its own pill, one space from the next; Flex Separators still decide where the row opens up.
- `separators`, `startCaps`, `endCaps`: lists of code points (`"E0B0"`, `"U+E0B0"` and `"0xE0B0"` all work). With several glyphs, separators cycle per join and caps cycle per pill, left to right. An empty list turns that slot off.
- `separatorInvert`: one flag per separator. Left-pointing glyphs (`E0B2`, `E0B6`) need `true` so they take the next widget's color on the previous widget's background.
- Two neighboring widgets of the same color are divided by a thin line in the text color: the glyph's thin twin (`E0B1` for `E0B0`), or `│` for round joins. Without color (`NO_COLOR`, `"color": "none"`), caps are left out and every join is drawn that way.
- A separator between two widgets of the same color is drawn in the text color, so it never disappears.
- Each entry must be one printable character (Nerd Font glyphs, box drawing, emoji...). Control and invisible characters are dropped, so a config file can't inject terminal escape sequences.

In the TUI, press `p`, then Enter on **Separators**, **Start caps** or **End caps**: `←` `→` cycle presets (triangle, round, diagonal), `a`/`i` add or insert, `x` removes, `c` clears, `h` types any code point, and `v` toggles invert on a separator.

### Space between rows

Pills fill the whole height of a terminal line, so stacked rows touch. `"rowGap": true` puts a blank line between rows, in every layout (in Lines and Classic it gives the text more air); it's off by default because the bar then takes more lines (three rows become five). Toggle **Space between rows** in the Settings tab (`i`) in the editor.

### Row alignment

By default (`"alignment": "left"`), rows without `separator` items stay left-aligned, while rows with `separator` items stretch flex gaps across the terminal width. Set `"alignment"` — or cycle **Row alignment** in the Settings tab (`i`) in the editor — to control all rows globally:

- **`"left"`** _(default)_: left-aligns unseparated rows and stretches only at manual `separator` items.
- **`"center"`**: keeps each row compact (joining any groups with a single space) and centers it inside `terminal_width` (capped by `maxWidth`).
- **`"spread"`**: evenly distributes spaces across unseparated rows without requiring manual `separator` items between every widget (rows that already define `separator` groups keep those groups).

Narrow terminals still shrink and truncate normally via `fit` before centering or spreading so lines stay within `terminal_width`.

## Custom theme

Set `"theme": "custom"` (or run `npx agy-powerline theme custom`), and define a `customTheme` object with Hex (`#RRGGBB` or `#RGB`), RGB array `[r, g, b]`, or `"rgb(r, g, b)"`. The editor also has a color editor (`t`, then `Custom`).

```json
{
  "theme": "custom",
  "customTheme": {
    "name": "Cyberpunk",
    "base": "dark-ocean",
    "colors": {
      "model": "#ff007f",
      "context": "#00ffff",
      "fiveHour": [80, 250, 123],
      "weekly": "rgb(189, 147, 249)",
      "git": "#ffb86c",
      "meta": "#f8f8f2",
      "caution": "#f1fa8c",
      "warn": "#ff5555"
    }
  }
}
```

- Any colors omitted automatically inherit from `"base"` (defaults to `"dark-aurora"`). Pick a `light-*` base for a light terminal.
- Color roles: `text` (text on pills), `fiveHour` (healthy status), `caution` (getting low), `warn` (critical), `gitDirty` (uncommitted changes), `track` (empty dots in the lines layout), plus widget colors `model`, `weekly`, `thirdParty`, `context`, `git` and `meta`.
- Pill caps use the terminal's own background. Set `terminal` to pin a cap background color instead.

Every built-in theme is tested to keep text at WCAG AA contrast (4.5:1) on pills and on its terminal background, and to keep the three status colors (ok, caution, danger) clearly different. The color-blind themes also keep the status colors apart under simulated protanopia, deuteranopia and tritanopia.

## Gradients

A gradient gives each row one color sweep from left to right, on top of any theme:

```json
{ "gradient": "sunset" }
{ "gradient": "#ff5f6d-#ffc371" }
```

Or from the command line: `npx agy-powerline gradient sunset`, `npx agy-powerline gradient "#ff5f6d-#ffc371"`, `npx agy-powerline gradient off`. `npx agy-powerline gradient --list` shows every preset in its colors. You can also cycle **Bar gradient** (`off` and built-in presets, keeping any custom hex gradient in the cycle until reset) in the Settings tab (`i`) in the editor.

- **Value:** a preset (`aurora`, `sunset`, `ocean`, `forest`, `neon`, `candy`, `rainbow`, `mono`) or 2 to 6 hex colors joined by `-` (`#` optional, 3 or 6 digits). Anything else is ignored and the bar keeps the theme's colors.
- **Spacing:** the first widget of each row takes the first color, the last widget the last color, and the ones between evenly spaced colors, mixed in the OKLab color space so the steps look even. Widgets hidden for lack of data, or dropped to fit the terminal, don't count.
- **Pills** take the colors; the text on each pill switches to near-black or white when the theme's text color wouldn't reach 4.5:1 contrast on it. **Lines** color the text, darkened or lightened just enough to reach 4.5:1 on the theme's terminal background, so the same gradient works on dark and light terminals.
- **What stays:** caution and danger colors, the dirty-branch color, and a widget's own `color` or `textColor` ([widget options](#widget-options)) keep their colors.
- Gradients follow the [color depth](#terminals-ascii-mode-colors-narrow-windows): exact colors in truecolor, the nearest ones in 256-color mode, none with `NO_COLOR`.

## Share or back up your config

`export` writes your config to a file or builds a shareable configurator link, and `import` loads either one — on another machine, after an experiment, from a link someone posted, or from the eight [ready-made configs](guides/statusline-configs.md):

```sh
npx agy-powerline export my-bar.json     # or: npx agy-powerline export > my-bar.json
npx agy-powerline export --link          # prints https://agy-powerline.com/configure/#...
npx agy-powerline import my-bar.json
npx agy-powerline import "https://agy-powerline.com/configure/#..."
```

- **`export [file]`** writes the config the bar uses, with the agy-powerline version that wrote it. Without a file it prints JSON to stdout, so the output can go into a gist or an issue. It never replaces an existing file unless you pass `--force`. When the config has `exec` widgets, it says so on stderr: their commands are in the file, so check them before you share it.
- **`export --link`** prints `https://agy-powerline.com/configure/#<config>` (and nothing else on stdout, so `npx agy-powerline export --link | pbcopy` works). It builds the link locally without sending anything anywhere, and encodes only the settings that differ from the defaults (plus the agy-powerline version) so links stay short. If the link exceeds 2000 characters, it still prints it and warns on stderr to use `export <file>` instead, since some chat apps and browsers cut long links. When the config has `exec` widgets, it prints their commands on stderr so you can review them before sharing (recipients will still be asked before they run); if `clock.timeZone` is set, it notes that on stderr too.
- **`import <file|link>`** accepts a JSON file, a `https://agy-powerline.com/configure/#...` link, or a `#...` fragment. Always quote links and `#...` fragments in your shell (`npx agy-powerline import "https://..."` or `npx agy-powerline import "#..."`), since `#` starts a comment in most shells. Links are decoded locally and never fetched; links to other hosts are refused. It shows what would change (theme, layout, style, gradient, settings, thresholds, alerts, clock, pricing, and the widgets row by row), lists the settings it leaves out because this version can't use them (an unknown widget id, theme or layout), and previews the bar, before asking to apply it (default No). `--yes` applies without asking.
- **Replace or merge:** by default the file or link replaces your whole config, with defaults for whatever it leaves out. `--merge` changes only the settings the file or link has (merging nested setting objects like `thresholds`, `clock`, `alerts` and `powerline` key by key); `widgets` is replaced as a whole when present.
- **Shell commands:** every `exec` command the file or link would add is printed in full first, and needs its own yes (default No). `--yes` alone doesn't accept them; `--allow-exec` does. Without a terminal to ask in, an import that adds commands is refused unless you pass `--allow-exec`.
- **Undo:** before writing, your config is copied to `statusline.config.json.bak` next to it; `npx agy-powerline import ~/.agy-powerline/statusline.config.json.bak` brings it back. The bar shows the imported config on its next refresh.
- `import` refuses files or decoded links over 256 KB, inputs that aren't a JSON object, links to other hosts, and configs exported by a newer major version of agy-powerline. Like the interactive editor, `export` and `import` refuse to work over a config that has a JSON error.

## Terminals: ASCII mode, colors, narrow windows

**No Nerd Font?** Enable ASCII mode: caps and separators become plain text (`[` `]`, `<` `>`, `/`; joins default to `>`), dot meters become `#`/`-`, markers become `*`, and emojis turn off. Toggle **ASCII mode** in the Settings tab (`i`) in the editor, set `"ascii": true`, install with `init --ascii`, pass `render --ascii`, or export `AGY_POWERLINE_ASCII=1`. To hide the bar for one agy session, see [Hide the bar for one session](#hide-the-bar-for-one-session).

**Narrow terminals**: the bar never runs past the `terminal_width` Antigravity reports. By default (`"overflow": "fit"`), a row that is too wide first shortens its quota meters (12 dots instead of 25 in Lines and Classic), then drops icons and labels (values only, as in [minimalist mode](#widget-options)), then shortens the model name (`4 Hydrogen·High`), a full `sessionId` (back to 8 columns), and the other Lines meters, then hides its least important widgets one by one (custom text, version and cache counters first; the model and the 5h quota last), and as a last resort is cut with `…`. Set `"overflow": "wrap"` — or cycle **Row overflow** (`fit`, `wrap`) in the Settings tab (`i`) in the editor — to keep every widget with its full label and wrap overflowing widgets onto continuation rows instead (still cutting any single widget wider than the terminal on its own). Widths count wide emojis and East Asian characters as two columns.

**Compact formatting**: these options keep every widget and its values, and only drop characters around them. They're all off by default.

- `"suffix": false` on a quota widget (`quota`, `fiveHourBar`, `fiveHourPct`, `weeklyBar`, `weeklyPct`, `thirdPartyFiveHour`, `thirdPartyWeekly`) drops the `rem` / `used` word: `72.0%` instead of `72.0% rem`. [`quotaMode`](#quota-perspective-quotamode) still picks the share shown, so set it when the word would be the only hint. In the editor: **Rem/used word**.
- `"badge": false` on `context` or `contextPct` hides the `>200k` badge. The widget still turns to the danger color when Antigravity reports `exceeds_200k_tokens`. In the editor: **>200k badge**.
- `"compactLabels": true` separates every label from its value with a space instead of a colon: `⏳ 5h 72.0% rem` instead of `⏳ 5h: 72.0% rem`. Toggle **Compact labels** in the Settings tab (`i`) in the editor.
- `"tightPills": true` drops the space at each end of a pill's text in Pills, two columns per widget. Lines and Classic have no such padding and are unchanged. Toggle **Tight pills** in the Settings tab (`i`) in the editor.

```json
{
  "compactLabels": true,
  "tightPills": true,
  "widgets": [
    { "id": "fiveHourPct", "suffix": false },
    { "id": "weeklyPct", "suffix": false },
    { "id": "contextPct", "badge": false }
  ]
}
```

**Wide terminals**: set `"maxWidth"` to a positive integer (e.g. `120`) — or cycle **Max bar width** (`full`, `100`, `120`, `140`, `160`) in the Settings tab (`i`) in the editor — to cap the bar's effective width at `Math.min(terminal_width, maxWidth)` instead of stretching flex spaces across an ultrawide window. `"full"` or `null` (default) leaves the bar uncapped.

A three-row Pills bar in a 74-column window, with the default `fit`: rows that don't fit drop their labels and keep the values:

<p align="center">
  <img src="../assets/screenshots/narrow.png" alt="agy-powerline's three-row Pills bar in a 74-column window: model, context and git branch; Gemini 5h quota and reset, session time and Anthropic (Claude/Sonnet) 5h quota, values only; Gemini 7d quota and reset and Anthropic (Claude/Sonnet) 7d quota, with their labels" width="640" height="135">
</p>

**Limited color support?** Color depth resolves per refresh, strongest hint first: `render --color <truecolor|256|none>`, then `NO_COLOR` (disables color), then `AGY_POWERLINE_COLOR`, then `"color"` in the config (`"auto"` default), then terminal heuristics (`COLORTERM=truecolor`/`24bit` → truecolor, `*256color*` `TERM` → 256-color `38;5`/`48;5` codes, `dumb` → no color). Bold/dim are kept; only fg/bg color is dropped in `none` mode, and Pills meters draw their fill with `█`/`░` (`#`/`-` in ASCII mode) instead of color.

## Try a look without saving it

`render` can override the saved preset, layout, theme, pill caps, gradient and language for one preview. The preset is applied first (it sets the widgets), then layout, theme, caps, gradient and language. These flags never write to `statusline.config.json`:

```sh
cat payload.json | npx agy-powerline render --preset compact --layout lines --theme light-paper --caps flat --gradient sunset
npx agy-powerline render --demo --theme light --layout pills --caps angled --gradient off
```

The same flags can follow the installed script in `statusLine.command`, so agy uses that look on each refresh without changing the saved config:

```sh
'/home/you/.agy-powerline/statusline.sh' --theme light-paper --layout lines
```

On Windows, append them to `statusline.cmd`; the launcher forwards its arguments to the runtime:

```text
C:/Users/you/.agy-powerline/statusline.cmd --theme light-paper --layout lines
```

`--theme` accepts a theme id, the `dark`, `light` and `colorblind` aliases, or an id a theme had before it was renamed (`dark-nocturne`, `dark-metro`, `dark-macchiato`). `--layout` accepts `pills`, `lines` or `classic`; `--caps` accepts `round`, `angled`, `slanted` or `flat`; `--gradient` accepts a preset, 2 to 6 hex stops joined by `-`, or `off`; `--language` accepts a [language code](#language). The CLI exits with an error before rendering if a value is invalid. In the installed runtime, an invalid or unknown flag is ignored so the bar still renders; valid overrides still apply, and one diagnostic is written without logging the supplied value.

## Hide the bar for one session

Start agy with `AGY_POWERLINE_DISABLE=1` to switch the bar off for that session only, for example while you share your screen, stream or record a demo. agy passes its environment to the statusline command, so sessions started without the variable show the bar as usual, and nothing in `settings.json` or `statusline.config.json` changes.

```bash
AGY_POWERLINE_DISABLE=1 agy
```

```powershell
$env:AGY_POWERLINE_DISABLE = "1"; agy
```

`1`, `true` and `yes` switch it off; any other value, `0` included, leaves the bar on. The statusline then prints nothing and exits right away, without reading its config, the session JSON, git or agy's conversations, and without writing a log line, a cache or a payload dump. In agy 1.5.28 the space under the input box stays empty, or, with `stack_with_default`, shows agy's built-in bar alone. In PowerShell the variable stays set in that terminal until you remove it (`Remove-Item Env:AGY_POWERLINE_DISABLE`); `doctor` mentions it when it is set. `/statusline off` inside agy is the other way to hide the bar, but it turns it off in every session until `/statusline enable`.
