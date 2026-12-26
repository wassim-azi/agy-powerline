# Frequently asked questions

Short answers, with links to the details.

## What is agy-powerline?

A status line and local usage dashboard for Google Antigravity CLI (`agy`): a small Node.js script that `agy` runs on every refresh to draw the bar under its input box. (`agy` is Google's Antigravity CLI; `agy-powerline` is this free, open-source MIT add-on.) It shows the active model, your Google Gemini (Helium, Hydrogen, Neon, Carbon) and Anthropic (Claude, Sonnet) quotas with pace markers, the context window, git details and more, with themes, layouts and an interactive editor.

## How do I install it?

Run `npx agy-powerline` with Node.js 20 or newer, then restart agy once. It backs up agy's `settings.json` before changing it and opens the live editor to pick a preset, a layout and a theme. See [Installation details](install.md).

## Does it work on Windows?

Yes: Windows, macOS, Linux and WSL. On Windows agy runs the bar through `cmd /c`, which `npx agy-powerline` sets up for you. For WSL, install it with a Linux Node.js inside WSL ([WSL notes](install.md#wsl)).

## Do I need to restart agy?

Once, after installing, so agy reads the new `statusLine` setting. After that, changes you make with `npx agy-powerline`, `theme`, `layout` or the other commands show on the bar's next refresh, without a restart.

## Does it send any data anywhere?

No. agy-powerline opens no network connection and has no telemetry or analytics. The one command that leads to a network request is `npx agy-powerline usage`, which runs your installed `agy usage --json` for your live quotas (agy itself asks Google's servers with your sign-in); `--no-quota` turns that off. Problems are written to a local log you can read, clear or turn off; it only leaves your computer if you attach it to an issue yourself. [Security & Privacy](../SECURITY.md) lists every file it reads and writes. Only the website, agy-powerline.com, uses Google Analytics to count visits and copy-button clicks ([Privacy Policy](https://agy-powerline.com/privacy/)).

## Does it slow agy down?

A refresh takes about 0.1 s of agy-powerline's own work on a Windows 11 laptop. On Windows, starting `cmd` and Node adds about 0.1–0.25 s, as for any status line command. The default bar starts at most one `git` process, with a 150 ms timeout, and only when the branch is ahead of or behind its upstream. See [Performance](install.md#performance).

## Which quotas does it show?

The Google Gemini (Helium, Hydrogen, Neon, Carbon) 5-hour and 7-day quotas and the Anthropic (Claude and Sonnet) 5-hour and 7-day quotas, each with its reset time. The [quota guide](guides/antigravity-quota.md) explains the meters and the pace marker.

## How do I see my Antigravity usage and quota limits?

You can check your Antigravity usage limits in three ways:

- **Live under every prompt (`agy` status bar):** `npx agy-powerline` shows your 5-hour and 7-day quota meters (`fiveHourBar`, `weeklyBar`, `thirdPartyFiveHour`, `thirdPartyWeekly`, `quota`) with remaining or used percentages, pace markers and reset timers.
- **In your terminal (`agy usage` and `npx agy-powerline usage`):** run `agy usage` for Antigravity's built-in quota snapshot, or `npx agy-powerline usage` (Node.js 22.13+) to view a **Quotas** card alongside today's, 7-day, quota-cycle and 30-day token usage and estimated spend (or open the Usage tab, `u`, in `npx agy-powerline` for offline history).
- **In the browser:** use the [quota pace calculator](https://agy-powerline.com/quota-calculator/) to check if a quota lasts until its reset.

See [How to check your Antigravity quota and usage limits](guides/antigravity-quota.md) and [Track your Antigravity token usage and cost](guides/antigravity-usage-and-cost.md).

## How do I see my token usage and estimated cost?

Run `npx agy-powerline usage` (or open the Usage tab, `u`, in `npx agy-powerline`): it shows your tokens and estimated cost today, over 7 and 30 days, per model, with a breakdown, an activity heatmap and your budgets. In the bar, the `tokensToday` / `costToday`, `tokensWeek` / `costWeek`, `tokensCycle` / `costCycle` and `tokensMonth` / `costMonth` widgets show the same totals, with an optional budget. The cost is estimated at the Gemini and Claude API list prices; it isn't a bill. Everything is read from agy's local conversation databases, read-only and offline, and needs Node.js 22.13+. See [Track your Antigravity token usage and cost](guides/antigravity-usage-and-cost.md).

## The bar shows boxes or question marks. How do I fix it?

Your terminal font lacks the powerline glyphs. Install a [Nerd Font](https://www.nerdfonts.com/), or turn on **ASCII mode** in the Settings tab (`i`) in the editor (`npx agy-powerline`). See [Fix broken powerline symbols](guides/nerd-font-symbols.md).

## Why does `render --demo` show widgets my live bar doesn't?

The demo uses sample data. Widgets such as `sandbox`, `artifacts`, `tasks`, and `sessionId` hide in a real session until there is a sandbox, an artifact, something running in the background, or a session ID in the payload. A widget with nothing to show is left out, not shown as `0` or `Unknown`. Likewise, `thirdPartyFiveHour` (`3P 5h`) hides in live sessions when Antigravity marks `quota["3p-5h"].disabled: true`; set `"showDisabled": true` on the widget to show the raw payload value, or `"zeroFiveHourWhenWeeklyEmpty": true` globally to show `0.0% rem` whenever the 7-day quota is at `0%`.

## Can a repository I clone change my bar or run commands?

No. agy-powerline reads its config only from `~/.agy-powerline` (or the folder in `AGY_POWERLINE_HOME`), never from the current folder, and shell command widgets run only from that install. See [Guarantees around `exec` widgets](../SECURITY.md#guarantees-around-exec-widgets).

## How do I change or create a custom theme?

Browse all 24 built-in dark, light and color-blind themes in the [theme gallery](https://agy-powerline.com/themes/). Switch in one command (`npx agy-powerline theme dark-tokyo-night`) or pick interactively in the Themes tab (`t`) of `npx agy-powerline`—the bar updates on `agy`'s next refresh without a restart. To make a **custom theme**, select `Custom` in the Themes tab (`t`), customize colors in the [browser configurator](https://agy-powerline.com/configure/), or set `"theme": "custom"` with a `"customTheme"` palette in `~/.agy-powerline/statusline.config.json` ([Custom theme](configuration.md#custom-theme)).

## How do I share my status bar or import someone else's?

Run `npx agy-powerline export --link` to build a compact `https://agy-powerline.com/configure/#...` link locally (nothing is uploaded). Anyone can open the link in their browser to preview and tweak the bar, or apply it directly in their terminal with `npx agy-powerline import "<link>"` (links are decoded locally and never fetched). `import` previews every change, keeps a `.bak` backup of your previous config, and prints any `exec` shell commands in full before asking to add them ([Share or back up your config](configuration.md#share-or-back-up-your-config)). You can also browse eight one-click bars in [Ready-made status bar configs](guides/statusline-configs.md).

## Can agy set up or fix agy-powerline for me?

Yes, with the agy-powerline plugin. Install it once with `agy plugin install https://github.com/wassim-azi/agy-powerline`, then, in an agy session, ask in plain language ("Set up agy-powerline as my statusline.", "My statusline stopped working.") or type a skill's slash command, such as `/agy-powerline-setup`. Its six skills set up, customize, troubleshoot, report token usage and cost, check quotas and run a health check. See [How to add plugins and skills to Antigravity CLI](guides/antigravity-cli-plugins-and-skills.md).

## Can I use agy-powerline from my own scripts?

Yes. In Node.js 20 or newer, `require("agy-powerline")` reads your config, the widget and theme catalogs, your usage history (Node.js 22.13+) and a health check. It's read-only by default, and it starts no processes and opens no network connections. `require("agy-powerline/schemas")` has a JSON Schema for each result, and `npx agy-powerline doctor --json` prints the health check as JSON from a shell. See [Programmatic API](api.md).

## Is there an MCP server?

Yes: `agy-powerline-mcp`, an opt-in, read-only MCP server that lets agy or another MCP client read your bar's config, the widgets and themes, your local usage history and a health check. It writes no files, starts no processes, opens no network connections and doesn't fetch your live quotas. You add it to agy with one `agy mcp add` command: see [How to add an MCP server to Antigravity CLI](guides/antigravity-cli-mcp-servers.md).

## How do I update it?

To update **agy-powerline**, run `npx agy-powerline` (or `npx agy-powerline init --yes` without opening the editor), then restart `agy`. Your config is kept, and `npx agy-powerline doctor` tells you when the installed scripts are older than the CLI. If you installed via the `agy` plugin, reinstall the plugin to update its skills too ([Upgrading](install.md#upgrading)). To update **Antigravity CLI (`agy`)** itself, use the installer or package manager you originally installed `agy` with.

## Can I install it without npm?

Yes. Each [GitHub release](https://github.com/wassim-azi/agy-powerline/releases) has the package and the agy plugin as files you can download once and install from. See [Install without npm](install.md#install-without-npm).

## How do I remove it?

`npx agy-powerline uninstall` puts agy's own bar back; add `--delete` to remove the files it installed. See [Uninstalling](install.md#uninstalling).

## Where do I report a bug or ask for a feature?

In [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues). For a bug, `npx agy-powerline report` writes a privacy-safe report to paste in ([Reporting a bug](troubleshooting.md#reporting-a-bug)).
