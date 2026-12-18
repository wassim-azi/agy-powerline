---
name: agy-powerline-usage
description: Analyze local Antigravity token consumption, model breakdowns, cache-hit rates, historical trends, and estimated API costs using agy-powerline usage. Use when asked about daily, weekly, or monthly token usage, cost estimates, model shares, or CSV/JSON exports. Don't use for live quota percentages, reset countdowns, or run-out forecasts (use agy-powerline-quota), bar styling or widget configuration (use agy-powerline-customize), or broken installs (use agy-powerline-troubleshoot).
---

# Analyze token usage and estimated costs

Inspect local Antigravity token history and estimated API spend using `agy-powerline usage`. Run commands with your shell tool and present clear, accurate summaries.

**Offline fallback:** If `npx` fails with a network, proxy, or registry error (`ENOTFOUND`, `ETIMEDOUT`, `ECONNREFUSED`, or `E403`), substitute `node <home>/.gemini/config/plugins/agy-powerline/src/index.js` (`%USERPROFILE%\.gemini\config\plugins\agy-powerline\src\index.js` on Windows) for `npx agy-powerline`, with the home directory written out, when that file exists.

## 1. Check prerequisites

1. Run `node -v`.
   - Core statusline rendering works on **Node.js 20+**, **but** reading local conversation databases (`~/.gemini/antigravity-cli/conversations/*.db` via built-in `node:sqlite`) requires **Node.js 22.13 or newer**.
   - On Node.js `< 22.13`, `agy-powerline usage` cannot read local token history (it prints an unavailable notice), and historical token/cost bar widgets stay hidden. Inform the user clearly instead of guessing totals.

## 2. Gather usage data (read-only)

Choose the command that matches the user's request (`7d`, `14d`, `30d`, or `90d` are the only accepted windows; default is `90d`):

- **Structured analysis for today, 7d, 30d, 90d, and per-model breakdown**:
  - `npx agy-powerline usage 30d --json --no-quota` (use `7d`, `14d`, `30d`, or `90d` as needed; `totals.today`, `totals.week`, and `totals.month` are always included in the JSON).
  - Omit `--no-quota` only if the user also wants live quotas and `this cycle` totals (`quota.cycle`, which invokes `agy usage --json`; see `agy-powerline-quota` for quota analysis).
- **Fresh rescan** (if recent or active conversations may not be cached yet):
  - Add `--refresh` (e.g., `npx agy-powerline usage 7d --refresh --json --no-quota`).
- **Formatted terminal dashboard** (when the user wants to see the visual cards/heatmap directly):
  - `npx agy-powerline usage 7d --no-quota`
  - Groupings: `--weekly` (ISO weeks), `--monthly` (calendar months), or `--heatmap` (weekday activity heatmap over the selected window).
- **CSV export** (when the user asks for spreadsheet/CSV output):
  - `npx agy-powerline usage 30d --csv` (combine with `--weekly` or `--monthly` if requested; `--csv` never invokes `agy`).

## 3. Explain tokens, cache hits, and estimated costs accurately

When summarizing results, ground every figure in `agy-powerline`'s actual calculations:

- **Token categories**:
  - **Input (`input`)**: uncached prompt tokens sent to the model.
  - **Output (`output`)**: generated response tokens. `agy-powerline` folds **reasoning (`thoughts`) tokens** from Antigravity's `ModelUsage` protobuf into `output` (`max(rawOutput, visibleOutput + reasoning)`) and prices them at the model's output rate; it does not report reasoning tokens as a separate column.
  - **Total (`total`)**: `input + output` (same definition as `totalTokens`, `tokensToday`, `tokensWeek`, `tokensCycle`, and `tokensMonth`).
  - **Cached (`cached`) & cache-hit rate (`cachedShare`)**: prompt tokens served from cache (`cache read`), saving input cost.
    - In the dashboard, daily rows, model rows, and `--json` totals, `cachedShare` is `cached / (input + cached + cacheCreate)`.
    - In `--weekly` and `--monthly` CSV rollups, `cachedShare` is `cached / (input + cached)`.
    - In the live statusbar's `cacheHit` widget, it reflects the latest request's `cacheRead / (cacheRead + input)`.
  - **Cache writes (`cacheCreate`)**: prompt tokens written to cache (tracked internally for cost estimation — e.g., Claude's 5-minute TTL rate of 1.25x input, and Gemini 4's 1.25x input rate starting `2027-01-12` — though not broken out as a separate column in `--json` totals).
- **Estimated API costs (`estimatedUsd` and `cacheSavingsUsd`)**:
  - Always label USD figures as **offline estimates (`~`)**, **not actual provider billing**. Antigravity is a subscription plan with usage quotas; `agy-powerline` calculates what the same tokens would cost at public Gemini API Standard and Claude API list prices (December 2026; `agy` can't tell Batch from Standard, so estimates use Standard) so users can compare days and models.
  - Built-in rates (USD per 1M tokens):
    - `gemini-helium`: $1.50 input / $7.50 output / $0.075 cached (no cache-write fee; its row lists implicit caching only and no official page puts it under "Gemini 4 models")
    - `gemini-4-hydrogen`: $1.50 input / $7.50 output / $0.075 cached / $1.875 cache write starting `2027-01-12` (input rate before `2027-01-12`)
    - `gemini-4-neon`: $3.00 input / $15.00 output / $0.15 cached / $3.75 cache write starting `2027-01-12` (input rate before `2027-01-12`)
    - `gemini-4-carbon`: $4.00 input / $20.00 output / $0.20 cached / $5.00 cache write starting `2027-01-12` (introductory $2.00 / $10.00 / $0.10 before `2026-12-01`; $4.00 / $20.00 / $0.20 with no cache-write fee from `2026-12-01` through `2027-01-11`)
    - `claude-opus-5.5`: $4.00 input / $20.00 output / $0.20 cached / $5.00 cache write
    - `claude-sonnet-5.5`: $2.00 input / $10.00 output / $0.10 cached / $2.50 cache write
    - Other/unknown models: fallback rate of $0.75 input / $3.75 output / $0.075 cached (unless overridden via `"pricing"` in `$AGY_POWERLINE_HOME/statusline.config.json`, default `~/.agy-powerline/statusline.config.json`).
  - `cacheSavingsUsd`: estimated USD saved by `cached` prompt reads compared to paying full `input` rates.
  - Retired models (such as `gemini-4-argon` and Gemini Flash models) are omitted from the `models` rows, but their tokens and estimated costs still count in period totals and daily breakdowns.
- **Caveats from `meta`**:
  - Check `meta.skipped` and `meta.truncated` in `--json`. If `skipped > 0` (locked, busy, or unreadable `.db` files) or `truncated` is `true` (scan budget/cap hit), warn the user that totals may be incomplete and suggest running with `--refresh`.

## 4. Present readable summaries and next steps

- Structure summaries cleanly:
  1. **Headline totals**: Today, Last 7d, Last 30d (tokens in/out, total, cache-hit %, estimated USD, and cache savings).
  2. **Top models**: Highest token and highest estimated-cost models with % share.
  3. **Trends**: Active days, busiest day in `daily`, daily average, or week-over-week/month-over-month pattern (`--weekly` / `--monthly`).
  4. **Clear disclaimer**: Remind the user that costs are estimated API equivalents (`~`), not an invoice.
- If the user wants to track spend or tokens continuously in their status bar:
  - Mention the bar widgets (`tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`, `costToday`, `costWeek`, `costCycle`, `costMonth`, `totalTokens`, `cost`, `cacheHit`, `cacheRead`, `cacheCreate`), optional `"budget"` / `"overage"` / `"budgetMode"` alerts, and the interactive editor's Usage tab (`u` in `npx agy-powerline` in their own terminal). See https://agy-powerline.com/guides/antigravity-usage-and-cost/.
  - Point to `agy-powerline-customize` for applying presets/styling, `agy-powerline-quota` for live quota resets/forecasts, or `agy-powerline-troubleshoot` if `.db` scanning fails.

## Rules

- Never expose conversation contents, conversation IDs, database file names, paths, credentials, or private environment variables.
- Always distinguish estimated API costs (`~`) from actual provider billing or subscription charges.
- Never modify `statusline.config.json` or `~/.gemini/antigravity-cli/settings.json` when running usage reports; `usage` is read-only (it only updates `.usage-cache.json` inside a trusted install dir).
- Never run bare `npx agy-powerline` without arguments: it launches an interactive TUI and will hang your shell tool.
- Only pass valid windows (`7d`, `14d`, `30d`, `90d`) to `npx agy-powerline usage`.
