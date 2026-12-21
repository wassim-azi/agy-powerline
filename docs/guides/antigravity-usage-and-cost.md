# Track your Antigravity token usage and cost

To see your Antigravity usage, run `npx agy-powerline usage` in a terminal: it shows the tokens you used and their estimated cost today, this week, this quota cycle and over 30 days, per model and per day, next to your live 5-hour and weekly quota limits. For the quota limits alone, `agy usage` prints them.

Antigravity CLI (`agy`) records every conversation locally with per-response token counts and models. `agy-powerline usage` adds up those local totals (with estimated spend at public API list prices) and asks your installed `agy` for the live quota limits (`agy usage --json`), in one terminal dashboard, in the editor's Usage tab (`u`), and as status bar widgets. Token reading stays read-only and offline on your machine; only `npx agy-powerline usage` asks your local `agy` for live quotas (`--no-quota` disables it).

- [The usage dashboard](#the-usage-dashboard)
- [What each card shows](#what-each-card-shows)
- [Live quotas and the quota cycle](#live-quotas-and-the-quota-cycle)
- [Tokens and cost in the bar](#tokens-and-cost-in-the-bar)
- [Set a budget](#set-a-budget)
- [How the cost is estimated](#how-the-cost-is-estimated)
- [Export to JSON or CSV](#export-to-json-or-csv)
- [What it reads, and what it needs](#what-it-reads-and-what-it-needs)
- [Questions](#questions)

## The usage dashboard

Run it in any terminal:

```bash
npx agy-powerline usage        # the last 90 days
npx agy-powerline usage 7d     # or 14d, 30d, 90d
```

The same dashboard is the Usage tab (`u`) of the interactive editor (`npx agy-powerline`): Enter steps the window through 7, 14, 30 and 90 days, and `r` reads the conversations again.

<p align="center">
  <img src="../../assets/screenshots/usage.png" alt="agy-powerline usage dashboard: Today, Last 7d and Last 30d cards with tokens, estimated cost and cache hit; a Quotas card with the live Gemini and third-party 5-hour and weekly quotas and this cycle's spend; a Models card beside the 90-day usage breakdown; an activity heatmap beside Highlights with budgets and pace" width="850" height="577">
</p>

## What each card shows

- **Today, Last 7d and Last 30d:** total tokens, the estimated cost, input and output, and the cache-hit share (how much of the prompt agy read from its cache).
- **Models:** one row per model with its tokens, its share and its cost over the window. The models agy offers stay listed even when the window didn't use them, faded. Models Google retired (Gemini 4 Argon and the Gemini Flash models) get no row, but their tokens still count in the totals.
- **Usage breakdown:** 7 or 8 rows, so the card stays short: one day each over 7 days, then equal spans of 2, 4 or 12 days over 14, 30 or 90 days, each labeled with its dates. `--weekly` and `--monthly` group by calendar week or month instead.
- **Activity heatmap:** the last 155 days by weekday, in five shades, with your current and best streak and your busiest weekday. `--heatmap` draws it over the chosen window instead.
- **Quotas** (`usage` command only): your account's 5-hour and weekly quotas as agy reports them, and what you used this quota cycle. See [Live quotas and the quota cycle](#live-quotas-and-the-quota-cycle).
- **Highlights:** your budgets with their share used, then the daily average, the cost per 1M tokens, the busiest day and how many days were active.

## Live quotas and the quota cycle

`npx agy-powerline usage` also asks your installed agy for your account's quotas (`agy usage --json`, agy 1.5.22 or newer, signed in) and shows them in a **Quotas** card under the totals: Gemini and third-party, 5-hour and weekly, in a grid on a wide terminal (a column per provider, its 5-hour quota above its weekly one) and one row each on a narrower one, drawn like the bar's quota meters (stretched to the card's width), with the share left (or used, with `"quotaMode": "used"`), the pace marker, and the time until it resets. A quota that doesn't apply right now (the third-party 5-hour one once the weekly one is used up) gets one faded line, and so does a full quota whose window hasn't started yet (a 5-hour window starts with your first request). The colors follow your theme and `thresholds.quotaWarn` / `thresholds.quotaCrit`.

From the weekly reset time it also knows the current quota cycle, the 7 days before that reset, so the card ends with **This cycle**: the tokens and estimated cost since the cycle started, the same totals as the `tokensCycle` and `costCycle` widgets, and which quota's cycle it is. A `bucket` set on one of those widgets picks the cycle; otherwise it's the quota group of the model you used most in the window. A `budget` on `tokensCycle` or `costCycle` appears in Highlights with the others.

- agy answers from Google's servers, with your sign-in: agy-powerline itself opens no connection. It waits at most 5 seconds; in a terminal, a faded "Asking agy for your quotas…" line shows while it does.
- If agy isn't installed, is too old, doesn't answer in time or fails (signed out, offline), the card says so in one line and the rest of the dashboard prints as usual.
- `--no-quota` skips agy entirely. `--csv` never asks it.
- Only the command asks agy: the editor's Usage tab shows no quotas and never starts agy.

## Tokens and cost in the bar

Each total is also a widget, so the bar can show it while you work. Add them in the editor's Widgets tab (`a`), or in `~/.agy-powerline/statusline.config.json`:

| Widget                     | Shows                                              |
| -------------------------- | -------------------------------------------------- |
| `tokensToday`, `costToday` | Today, in your time zone                           |
| `tokensWeek`, `costWeek`   | The last 7 days                                    |
| `tokensCycle`, `costCycle` | The current 7-day quota cycle, from its reset time |
| `tokensMonth`, `costMonth` | The last 30 days                                   |
| `totalTokens`, `cost`      | This session only, as agy reports it               |

The [ready-made configs](statusline-configs.md) include a cost budget bar to start from, and [Configuration](../configuration.md#widgets) lists every option of these widgets.

## Set a budget

Give a token or cost widget a `budget`, and it shows the share used and turns to the caution and danger colors as you approach it:

```json
{
  "widgets": [
    { "id": "costWeek", "budget": 50 },
    { "id": "tokensToday", "budget": 2000000, "budgetMode": "remaining" }
  ]
}
```

- `"budgetMode": "remaining"` shows what's left (`$12.40 left (25%)`) instead of what's used.
- `"overage": 10` makes the budget a soft target: caution past it, danger only past budget plus overage.
- `"showAbove": 50` hides the widget until 50% of the budget is used.

The dashboard's Highlights card shows the same budgets, so you can check them without opening agy. The `tokensCycle` and `costCycle` budgets need the cycle's reset time, so they show only in `npx agy-powerline usage`, once agy gave the quotas. In the editor, set one under Widgets › a Tokens or Cost widget › Budget.

## How the cost is estimated

The cost is an estimate, always shown with a `~`. It prices your tokens at the Gemini API and Claude API list prices for the models agy offers (input, output, cache reads and cache writes, each at its own rate). It isn't a bill: an agy plan is a subscription with quotas, so this tells you what the same work would cost at API prices, and which model it went to.

Built-in prices cover Gemini Helium, Gemini 4 Hydrogen, Neon and Carbon, and Claude Opus and Sonnet 5.5. Gemini Helium has no cache-write fee, because its pricing lists implicit caching only. From January 12, 2027, cache writes on Gemini 4 Hydrogen, Neon and Carbon cost 1.25× the input price; days before that keep the input price.

A model without a built-in price uses a fallback rate. To use your own rates, add a `pricing` map to your config ([Configuration](../configuration.md#widgets) shows how); `doctor` reports any entry it can't use.

## Export to JSON or CSV

```bash
npx agy-powerline usage 30d --json   # the whole summary, for scripts
npx agy-powerline usage 30d --json --no-quota   # the same without asking agy
npx agy-powerline usage 30d --csv    # one row per day: tokens, cache hits, estimated USD and cache savings
```

`--weekly` and `--monthly` make the CSV one row per week or month. With `--json`, a `quota` object holds the quotas agy gave (`fetchedAt`, `buckets` by id, and `cycle`), or `{ "error": "not_installed" }` (or `too_old`, `timeout`, `failed`) when it gave none; `--no-quota` leaves `quota` out.

## What it reads, and what it needs

- It reads agy's conversation databases (`~/.gemini/antigravity-cli/conversations/*.db`), read-only: only token counts, model names, response IDs (so a response is never counted twice, even across forked conversations) and timestamps, never a message.
- Per-request counts, timestamps, and a truncated SHA-256 hash of each response ID (never the raw ID)—storing model names once per conversation and keeping requests only for the days the enabled widgets or `usage` need—are kept per database in `.usage-cache.json` in the install folder, so a conversation is read again only when it changes or when a wider window needs older history, and responses copied into a fork are counted once. `--refresh` reads them all again.
- No telemetry, and agy-powerline opens no network connection. The `usage` command runs your installed `agy usage --json`, which asks Google's servers with your sign-in; `--no-quota` turns that off. See [Security](../../SECURITY.md).
- It needs Node.js 22.13 or newer, for the built-in `node:sqlite`. On older Node, the dashboard says so and the token and cost widgets stay hidden; the rest of the bar works on Node 20.
- A conversation it can't read (locked, busy or not agy's format) is left out and counted as skipped. Conversations removed with `agy conversations clean` leave the totals with them; `agy conversations compact` keeps every count.

## Questions

### Where can I see my Antigravity usage?

In a terminal: `agy usage` shows your quota limits, and `npx agy-powerline usage` shows them with your tokens and estimated cost. While you work: the `tokensToday`, `costToday` and quota widgets in agy's status bar. In the editor (`npx agy-powerline`): the Usage tab (`u`).

### Where does Antigravity CLI store my usage?

In its conversation databases, `~/.gemini/antigravity-cli/conversations/*.db` on your machine, one per conversation, with the token counts of each response. agy-powerline reads them read-only and caches per-request counts (for only the days the enabled widgets or `usage` need, storing model names once per conversation and response ID hashes) in `.usage-cache.json` in its install folder.

### How much does Antigravity cost?

An agy plan is a subscription with usage limits, so what you pay is the plan. The dashboard's cost is what the same tokens would cost at the Gemini API and Claude API list prices: useful to compare days and models, not a bill.

### Can I see my usage per model?

Yes. The Models card lists each model with its tokens, its share and its estimated cost over the window, and `--json` exports the same totals for scripts.

### Does agy-powerline send my usage anywhere?

No. It has no telemetry and opens no network connection. Only `npx agy-powerline usage` runs your installed `agy usage --json`, which asks Google's servers for your quotas with your own sign-in; `--no-quota` turns that off.
