# Frequently asked questions

Short answers, with links to the details.

## What is agy-powerline?

A status line for Google Antigravity CLI (`agy`): a small Node.js script that agy runs on every refresh to draw the bar under its input box. It shows the model, your Google Gemini (Hydrogen, Neon, Carbon) and Anthropic (Claude, Sonnet) quotas with pace markers, the context window, git and more, with themes, layouts and an editor. It is free and open source (MIT).

## How do I install it?

Run `npx agy-powerline` with Node.js 20 or newer, then restart agy once. It backs up agy's `settings.json` before changing it and opens the live editor to pick a preset, a layout and a theme. See [Installation details](install.md).

## Does it work on Windows?

Yes: Windows, macOS, Linux and WSL. On Windows agy runs the bar through `cmd /c`, which `npx agy-powerline` sets up for you. For WSL, install it with a Linux Node.js inside WSL ([WSL notes](install.md#wsl)).

## Do I need to restart agy?

Once, after installing, so agy reads the new `statusLine` setting. After that, changes you make with `npx agy-powerline`, `theme`, `layout` or the other commands show on the bar's next refresh, without a restart.

## Does it send any data anywhere?

No. agy-powerline opens no network connection and has no telemetry or analytics. The one command that leads to a network request is `npx agy-powerline usage`, which runs your installed `agy usage --json` for your live quotas (agy itself asks Google's servers with your sign-in); `--no-quota` turns that off. Problems are written to a local log you can read, clear or turn off; it only leaves your computer if you attach it to an issue yourself. [Security & Privacy](../SECURITY.md) lists every file it reads and writes. Only the website, agy-powerline.com, uses Google Analytics to count visits ([Privacy Policy](https://agy-powerline.com/privacy/)).

## Does it slow agy down?

A refresh takes about 0.1 s of agy-powerline's own work on a Windows 11 laptop. On Windows, starting `cmd` and Node adds about 0.1–0.25 s, as for any status line command. The default bar starts at most one `git` process, with a 150 ms timeout, and only when the branch is ahead of or behind its upstream. See [Performance](install.md#performance).

## Which quotas does it show?

The Google Gemini (Hydrogen, Neon, Carbon) 5-hour and 7-day quotas and the Anthropic (Claude and Sonnet) 5-hour and 7-day quotas, each with its reset time. The [quota guide](guides/antigravity-quota.md) explains the meters and the pace marker.

## How do I see my token usage and estimated cost?

Run `npx agy-powerline usage` (or open the Usage tab, `u`, in `npx agy-powerline`): it shows your tokens and estimated cost today, over 7 and 30 days, per model, with a breakdown, an activity heatmap and your budgets. In the bar, the `tokensToday` / `costToday`, `tokensWeek` / `costWeek`, `tokensCycle` / `costCycle` and `tokensMonth` / `costMonth` widgets show the same totals, with an optional budget. The cost is estimated at the Gemini and Claude API list prices; it isn't a bill. Everything is read from agy's local conversation databases, read-only and offline, and needs Node.js 22.13+. See [Track your Antigravity token usage and cost](guides/antigravity-usage-and-cost.md).

## The bar shows boxes or question marks. How do I fix it?

Your terminal font lacks the powerline glyphs. Install a [Nerd Font](https://www.nerdfonts.com/), or turn on **ASCII mode** in the Settings tab (`i`) in the editor (`npx agy-powerline`). See [Fix broken powerline symbols](guides/nerd-font-symbols.md).

## Why does `render --demo` show widgets my live bar doesn't?

The demo uses sample data. Widgets such as `sandbox`, `artifacts` and `tasks` hide in a real session until there is a sandbox, an artifact or something running in the background. A widget with nothing to show is left out, not shown as `0` or `Unknown`. Likewise, `thirdPartyFiveHour` (`3P 5h`) hides in live sessions when Antigravity marks `quota["3p-5h"].disabled: true`; set `"showDisabled": true` on the widget to show the raw payload value, or `"zeroFiveHourWhenWeeklyEmpty": true` globally to show `0.0% rem` whenever the 7-day quota is at `0%`.

## Can a repository I clone change my bar or run commands?

No. agy-powerline reads its config only from `~/.agy-powerline` (or the folder in `AGY_POWERLINE_HOME`), never from the current folder, and shell command widgets run only from that install. See [Guarantees around `exec` widgets](../SECURITY.md#guarantees-around-exec-widgets).

## How do I update it?

Run `npx agy-powerline` (or `npx agy-powerline init --yes` without the editor), then restart agy. Your config is kept. `npx agy-powerline doctor` tells you when the installed scripts are older than the CLI. See [Upgrading](install.md#upgrading).

## Can I install it without npm?

Yes. Each [GitHub release](https://github.com/wassim-azi/agy-powerline/releases) has the package and the agy plugin as files you can download once and install from. See [Install without npm](install.md#install-without-npm).

## How do I remove it?

`npx agy-powerline uninstall` puts agy's own bar back; add `--delete` to remove the files it installed. See [Uninstalling](install.md#uninstalling).

## Where do I report a bug or ask for a feature?

In [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues). For a bug, `npx agy-powerline report` writes a privacy-safe report to paste in ([Reporting a bug](troubleshooting.md#reporting-a-bug)).
