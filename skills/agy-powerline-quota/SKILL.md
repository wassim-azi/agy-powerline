---
name: agy-powerline-quota
description: Check and explain Google Gemini and third-party (Anthropic Claude and Sonnet) 5-hour and weekly quotas, reset countdowns, pace markers, run-out forecasts, and quota widget settings in agy-powerline. Use when the user asks how much quota is left, whether quota will last until reset, or wants to configure quota widgets.
---

# Understand and configure agy-powerline quotas

Inspect live Antigravity quotas (when available), explain reset countdowns, pace markers, and run-out forecasts, and help configure quota widgets safely. Run commands with your shell tool and never guess or fabricate live quota numbers.

If `npx` cannot download the package (a network, proxy, or registry error such as `ENOTFOUND`, `ETIMEDOUT`, `ECONNREFUSED`, or `E403`), substitute `node <home>/.gemini/config/plugins/agy-powerline/src/index.js` for `npx agy-powerline` (with the user's home directory written out), when that file exists.

## 1. Retrieve live quotas (when available)

1. Run `npx agy-powerline usage 7d --json` (or `agy usage --json` directly if only raw quota buckets are needed).
   - `agy-powerline usage` asks the user's installed `agy` (`agy usage --json`, requires `agy` 1.5.22+ signed in, 5-second timeout) and returns a `quota` object alongside local token history. Note: `agy-powerline` opens no network connection itself; `agy` queries Google's servers using the user's sign-in.
   - Even on Node.js older than 22.13 (where SQLite token history is unavailable), `npx agy-powerline usage 7d --json` still attempts to retrieve and return `quota` when `agy` is available.
2. **If `quota.error` is present or `agy usage --json` fails, do NOT claim live quota data is available**:
   - `not_installed`: `agy` 1.5.22+ is not on `PATH` (or only a non-npm `.bat`/`.ps1` wrapper exists on Windows).
   - `too_old`: Installed `agy` is older than 1.5.22 (`agy update` is needed).
   - `timeout`: `agy` did not respond within 5 seconds (network slow or unreachable).
   - `failed`: `agy` exited non-zero or returned unexpected output (often signed out; suggest `agy login --status` and `agy login`).
   - State the exact reason clearly and explain how to check or restore `agy usage`, rather than quoting sample numbers from `render --demo`.

## 2. Explain quota buckets, providers, and resets

When live buckets are returned (or when explaining how `agy-powerline` reads `agy` payloads):

- **Google Gemini (`gemini-5h`, `gemini-weekly`)**:
  - Covers Google Gemini models (`Gemini 4 Hydrogen`, `Gemini 4 Neon`, `Gemini 4 Carbon`) and `Orchestrator` (whose executor runs on `Gemini 4 Hydrogen`).
- **Supported third-party / Anthropic (`3p-5h`, `3p-weekly`)**:
  - Covers Anthropic models (`Claude Opus 5.5`, `Claude Sonnet 5.5`, and `opus` / `sonnet` / `haiku` / `claude` / `anthropic` matches in `quota-family.js`).
- **Independent pools**: Gemini and third-party quotas do not share limits. Running out of one family leaves the other family's quota available.
- **5-hour and 7-day windows and resets**:
  - Each window starts on the first request in that cycle and resets automatically after **5 hours** (`5h`) or **7 days** (`weekly`). There is no `agy` command to manually reset a quota.
  - **Idle window**: `remaining_fraction: 1` with no `reset_time` means the window has not started yet ("full, starts with your next request").
  - **Disabled bucket (`disabled: true`)**: Antigravity can mark `3p-5h` disabled (for example when `3p-weekly` reaches `0%`). By default `thirdPartyFiveHour` hides when disabled.
- **Quota cycle totals (`quota.cycle`, `tokensCycle`, `costCycle`)**:
  - Uses the selected weekly bucket's upcoming UTC `reset_time` (`reset_time - 7 days` through `now`) to sum exact cycle tokens and estimated USD spend.

## 3. Analyze pace, pace markers, and run-out forecasts

Use the remaining fraction (`remaining_fraction * 100`) and `reset_in_seconds` (for a `5h` = 18,000 s or `weekly` = 604,800 s window):

- **Elapsed window share**: `elapsedPct = ((windowSeconds - resetInSeconds) / windowSeconds) * 100`.
- **Used share**: `usedPct = 100 - remainingPct`.
- **Pace marker** (`●` in `pips`, `┃` in other Unicode meters, `|` in ASCII):
  - Sits at `elapsedPct` along the meter, while the meter fills left-to-right by `usedPct`.
  - **Fill behind the marker (`usedPct <= elapsedPct`)**: Burning quota slower than time passes—at the current average pace, quota **lasts until reset**.
  - **Fill past the marker (`usedPct > elapsedPct`)**: Burning quota faster than time passes—at the current average pace, quota **will run out before reset**.
  - Hidden when `reset_in_seconds` is missing, `0`, placeholder, or larger than the window length.
- **Pace delta (`"paceDelta": true` on `fiveHourPct`, `weeklyPct`, `quota`)**:
  - Shows points ahead of (`⇡N%`, faster than sustainable) or behind (`⇣N%`, headroom) an even pace (`^` and `v` in ASCII mode). Hides when within half a point of even pace.
- **Run-out forecast (`"forecast": "countdown" | "time" | true` on `fiveHourPct`, `weeklyPct`, `quota`)**:
  - Estimates when remaining quota hits `0%` at the current window rate (`runsOutIn = remainingPct / (usedPct / elapsedSeconds)`).
  - Automatically hides when the quota lasts until reset, during the first 10 minutes of a fresh window, or when window length is unknown.
  - For hypothetical "what-if" checks without a terminal, mention https://agy-powerline.com/quota-calculator/.

## 4. Configure quota widgets safely

Available quota widgets and options (verify against the user's current config before changing anything):

- **Widgets**:
  - `quota`: tightest active bucket for the model in use (plus its reset).
  - `fiveHourBar`, `fiveHourPct`, `fiveHourReset`: Google Gemini 5-hour meter, %, and reset timer.
  - `weeklyBar`, `weeklyPct`, `weeklyReset`: Google Gemini 7-day meter, %, and reset timer.
  - `thirdPartyFiveHour`, `thirdPartyWeekly`: Anthropic (Claude/Sonnet) 5-hour and 7-day meters.
  - `tokensCycle`, `costCycle`: tokens and estimated USD spent in the active 7-day quota cycle (`"bucket": "auto" | "gemini-weekly" | "3p-weekly"`).
- **Quick preset**: Show `npx agy-powerline preset --list` first, and with user consent apply `npx agy-powerline preset quotas` (note: `preset` replaces the widget list while keeping theme and layout). For general styling, point to `agy-powerline-customize`.
- **Key config options** (`~/.agy-powerline/statusline.config.json` or `$AGY_POWERLINE_HOME/statusline.config.json`):
  - Per-widget (`fiveHourPct`, `weeklyPct`, `quota`): `"forecast": "countdown"` (or `"time"` / `true`), `"paceDelta": true`.
  - Per-widget (meters): `"pace": false`, `"meter": "blocks"` (or `pips`, `cells`, `dots`, `shade`, `squares`, `braille`, `rings`, `ramp`).
  - Per-widget (reset timers): `"format": "countdown" | "time" | "both"`.
  - Per-widget visibility & alerts: `"showBelow": <0-100>`, `"suffix": false`, `"warn"`, `"crit"`, `"blink"`, `"warnColor"`, `"critColor"`, `"showDisabled": true` (on `thirdPartyFiveHour`).
  - Global settings: `"quotaMode": "remaining" | "used"`, `"pacing": true | false`, `"resetFormat": "countdown" | "time" | "both"`, `"zeroFiveHourWhenWeeklyEmpty": true`, `"thresholds": { "quotaWarn": 30, "quotaCrit": 10, "blink": false }`.
- **Applying config edits safely**:
  1. Ask the user for consent before reading or editing `statusline.config.json`.
  2. **Back up `statusline.config.json` first** (e.g., copy to `statusline.config.json.bak` or use `npx agy-powerline export` before changes).
  3. Apply only valid JSON edits (or `npx agy-powerline import <file> --merge --yes`, which backs up automatically).
  4. Verify with `npx agy-powerline doctor` and `npx agy-powerline render --demo`, and remind the user that bar config changes appear on the next `agy` refresh.

## Rules

- Never claim live quota data is available when `agy usage --json` fails, times out, or `agy` is missing/older than 1.5.22/signed out.
- Never present `npx agy-powerline render --demo` sample quotas as the user's live account quotas.
- Never expose credentials, tokens, emails, session IDs, or private environment variables.
- Never modify `statusline.config.json` without user consent and a backup, and never edit `~/.gemini/antigravity-cli/settings.json` by hand.
- Never run bare `npx agy-powerline` without arguments: it launches an interactive TUI and will hang your shell tool.
