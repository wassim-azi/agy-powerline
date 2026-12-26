<div align="center">

# agy-powerline

**English** | [简体中文](docs/i18n/README.zh-CN.md) | [日本語](docs/i18n/README.ja.md) | [Français](docs/i18n/README.fr.md) | [Español](docs/i18n/README.es.md) | [한국어](docs/i18n/README.ko.md) | [Deutsch](docs/i18n/README.de.md)

[![Version](https://img.shields.io/npm/v/agy-powerline.svg)](https://www.npmjs.com/package/agy-powerline)
[![Downloads](https://img.shields.io/npm/d18m/agy-powerline.svg?cacheSeconds=86400)](https://www.npmjs.com/package/agy-powerline)
[![CI](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml/badge.svg)](https://github.com/wassim-azi/agy-powerline/actions/workflows/ci.yml)
[![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#privacy-and-security)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**A fast, configurable agy statusline for Google Antigravity CLI.**

<p align="center">
  <img src="assets/screenshots/hero-dark.png" alt="agy-powerline's three-row Classic bar in the dark-neon theme under agy's prompt: model, context and cache hit, git branch; Gemini 5h and 7d quotas with pace markers, cost, session time, RAM and version; Anthropic 5h and 7d quotas used up, their meters full and ending in red" width="900">
</p>

<details>
<summary>Light theme (light-sky)</summary>

<p align="center">
  <img src="assets/screenshots/hero-light.png" alt="The same bar in the light-sky theme, in a light window" width="900">
</p>

</details>

See your model, Google Gemini (Helium, Hydrogen, Neon, Carbon) and Anthropic (Claude, Sonnet) 5h/7d quotas with pace markers and run-out forecasts, context window, tokens and cost, agent state, git branch and more at a glance. Pick widgets, themes, layout and bar-wide settings in an interactive editor. One command to install, no dependencies.

</div>

## Why agy-powerline?

| Feature                | What you get                                                                                                                                                                                                                 | Learn more                                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Quota pace & forecasts | Pace markers show whether your 5h or 7d quota lasts until its reset, and `forecast` adds when it runs out at your current rate                                                                                               | [Quota guide](docs/guides/antigravity-quota.md) · [Calculator](https://agy-powerline.com/quota-calculator/) |
| Multi-provider quotas  | Google Gemini (Helium, Hydrogen, Neon, Carbon) and Anthropic (Claude, Sonnet) 5h and 7d quotas side by side, as what's left or what's used                                                                                   | [Payload reference](docs/payload.md#quota-buckets)                                                          |
| Context, tokens & cost | Context window used, or measured against its compaction limit, session tokens and cache hits, tokens used today, over 7 or 30 days, and estimated spend, with budget alerts                                                  | [Widgets](docs/configuration.md#widgets) · [Usage & cost guide](docs/guides/antigravity-usage-and-cost.md)  |
| Agent awareness        | What the agent is doing (including a tool waiting for your approval), subagents and background tasks, queued messages, approval mode and sandbox                                                                             | [Payload reference](docs/payload.md)                                                                        |
| Git, with links        | Branch, changes, ahead/behind, worktree and stash, with clickable links to the folder, branch and commit pages, and fish-style shortening of long paths                                                                      | [Widget options](docs/configuration.md#widget-options)                                                      |
| Themes & layouts       | 24 WCAG AA themes (dark, light and color-blind safe) across `pills`, `lines` and `classic`, with gradients and 9 meter styles                                                                                                | [Theme gallery](https://agy-powerline.com/themes/)                                                          |
| Editor & Settings      | `npx agy-powerline` opens a split-pane live-preview editor with mouse support, undo, sample scenarios, terminal-width previews, a read-only Usage dashboard tab, and 19 bar-wide settings. The same settings in your browser | [Settings](https://agy-powerline.com/settings/) · [Web configurator](https://agy-powerline.com/configure/)  |
| Security & privacy     | Zero runtime dependencies, no network calls, no telemetry, automatic `settings.json` backups                                                                                                                                 | [Security](SECURITY.md)                                                                                     |
| Cross-platform         | Works on Windows, macOS, Linux, and WSL with built-in diagnostics (`doctor`)                                                                                                                                                 | [Install](docs/install.md) · [Troubleshooting](docs/troubleshooting.md)                                     |

## Install

You need [Node.js](https://nodejs.org/) 20+ and the [Antigravity CLI](https://antigravity.google/docs/cli/overview). Works on Windows, macOS, Linux and WSL ([WSL notes](docs/install.md#wsl)).

```bash
npx agy-powerline             # install the statusline and open the editor
agy                           # start Antigravity
```

In a terminal, `npx agy-powerline` installs the scripts (or updates outdated ones while keeping your config), wires Antigravity's `settings.json` (after backing it up and asking before replacing an existing `statusLine`), and opens the live-preview editor right away. Restart `agy` once afterwards. For non-interactive or scripted installs, use `npx agy-powerline init --yes`. Details: [how installation works](docs/install.md).

<details>
<summary>Screenshot: the bar in a real agy session (Windows Terminal)</summary>

<p align="center">
  <img src="assets/screenshots/windows.png" alt="agy-powerline under agy's input box in Windows Terminal: a short conversation above, the three-row Pills bar below" width="850">
</p>

</details>

### Install from inside agy

agy-powerline is also an agy plugin with six skills. Add it, then run its setup skill in an `agy` session; it runs `init` and `doctor` for you:

```text
agy plugin install https://github.com/wassim-azi/agy-powerline
/agy-powerline-setup
```

Restart `agy` once afterwards. Details: [the plugin route](docs/install.md#install-from-inside-agy-plugin).

#### Plugin skills

Install the plugin once with `agy plugin install https://github.com/wassim-azi/agy-powerline`, then invoke any skill inside an `agy` session using its slash command (e.g. `/agy-powerline-setup`) or by asking in plain language:

| Skill                                                                      | Purpose                                                                                                  | When to use it                                                | Example user requests                                                                        |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [`agy-powerline-setup`](skills/agy-powerline-setup/SKILL.md)               | Install or update the statusline and wire `settings.json`                                                | First-time setup, upgrades, or enabling ASCII mode            | `/agy-powerline-setup`, "Set up agy-powerline as my statusline."                             |
| [`agy-powerline-customize`](skills/agy-powerline-customize/SKILL.md)       | Switch themes, presets, layouts, pill caps, gradients, or export/import configs                          | Visual restyling, switching widgets, or sharing configs       | `/agy-powerline-customize`, "Switch to a light theme.", "Use the compact preset."            |
| [`agy-powerline-troubleshoot`](skills/agy-powerline-troubleshoot/SKILL.md) | Diagnose and fix missing bars, invalid configs, Node/npm issues, Nerd Font glyphs, and OS/WSL quirks     | When the bar stopped showing, renders boxes, or errors        | `/agy-powerline-troubleshoot`, "My statusline stopped working.", "Fix my configuration."     |
| [`agy-powerline-usage`](skills/agy-powerline-usage/SKILL.md)               | Summarize today, 7d, 30d, and 90d token usage, cache hits, model shares, and estimated API costs         | Token history and estimated API cost reports (Node.js 22.13+) | `/agy-powerline-usage`, "How many tokens did I use today?", "Which model costs me the most?" |
| [`agy-powerline-quota`](skills/agy-powerline-quota/SKILL.md)               | Check Gemini and third-party 5h/weekly quotas, resets, pace markers, forecasts, and quota widgets        | Live remaining quota, run-out forecasts, and quota widgets    | `/agy-powerline-quota`, "How much quota do I have left?", "Will my quota last until reset?"  |
| [`agy-powerline-diagnostics`](skills/agy-powerline-diagnostics/SKILL.md)   | Run a structured, read-only health check across Node, files, config, `settings.json`, and launcher spawn | Full installation verification or diagnostic reports          | `/agy-powerline-diagnostics`, "Run a health check.", "Prepare a diagnostic report."          |

Or paste this into an `agy` session.

```text
Install the agy-powerline statusline. First run `npx agy-powerline render --demo`, show me its first line, and ask whether I see rounded shapes and icons or boxes, `?` or blanks. If I see boxes, add `--ascii` to the next command. Then run `npx agy-powerline init --yes` and tell me to restart agy.
```

`--yes` skips the prompts, which agy can't answer, and replaces any existing `statusLine` after backing up `settings.json`.

For a Nerd Font–free terminal, turn on ASCII mode when you install, with `npx agy-powerline init --yes --ascii`, or later (`Settings` via `i` in `npx agy-powerline`).

<p align="center">
  <img src="assets/demo.gif" alt="agy-powerline interactive editor: add the session cost by typing cost, preview presets, browse and filter themes with /, compare Pills, Lines and Classic layouts with a live preview of the bar, inspect meter styles in Settings, and step the Usage dashboard from 7 to 90 days" width="850">
</p>

## Customize

`npx agy-powerline` opens an editor with a live preview of your bar. Use `←` `→` to switch between Widgets, Presets, Themes, Layout, Powerline, Settings and Usage, `↑` `↓` to move, Enter to pick, `q` to save and quit. The keys for each screen are shown at the bottom; the full list is in [Configuration](docs/configuration.md#configurator-keys).

Prefer a browser? [Build your bar in the browser](https://agy-powerline.com/configure/) with live previews, then download or import it. Share your bar with `npx agy-powerline export --link`.

Changes apply to a running `agy` on its next refresh.

### Usage dashboard

`npx agy-powerline usage` (or the editor's Usage tab, `u`) shows your token use and estimated spend from local agy conversations: today, 7 and 30 days, per model, a breakdown over 7, 14, 30 or 90 days, a 155-day activity heatmap, and the budgets set on your usage widgets. The command also shows your live 5-hour and weekly quotas, which it asks your installed agy for (`agy usage --json`; `--no-quota` skips it). agy-powerline itself opens no connection.

<p align="center">
  <img src="assets/screenshots/usage.png" alt="agy-powerline usage dashboard: Today, Last 7d and Last 30d cards with tokens, estimated cost and cache hit; a Quotas card with the live Gemini and third-party 5-hour and weekly quotas and this cycle's spend; a Models card and a 90-day usage breakdown side by side; a GitHub-style activity heatmap beside a Highlights card with budgets and pace" width="850">
</p>

### Presets

Start from a preset, then adjust:

| Preset    | Shows                                                                                     |
| --------- | ----------------------------------------------------------------------------------------- |
| `default` | Model, context, git; 5h and 7d quotas with resets on a second row                         |
| `compact` | One line: short model, tightest quota, context %, git                                     |
| `minimal` | One line: short model and git; context % and quota appear only when thresholds are met    |
| `agent`   | Agent state, subagents, title, mode, sandbox; model, context %, artifacts, tightest quota |
| `git`     | Project, branch, worktree, stash; file counts, line changes, commit                       |
| `tokens`  | Context tokens, session tokens in/out, cache hit; tokens today and over 7 days            |
| `quotas`  | Plan and model; 5h and 7d quotas side by side; third-party below                          |
| `full`    | Everything: session, project and git; context, tokens and cache; both quotas              |

Or start from one of the [ready-made configs](docs/guides/statusline-configs.md): eight complete bars for common ways of working, each with an Open in configurator link and a one-line import.

### Themes

| Terminal background | Themes                                                                                                                                                                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dark                | `dark-aurora` (default), `dark-ocean`, `dark-ember`, `dark-forest`, `dark-neon`, `dark-mono`, `dark-dracula`, `dark-onyx`, `dark-tokyo-night`, `dark-catppuccin-macchiato`, `dark-catppuccin-frappe`, `dark-catppuccin-mocha`, `dark-nord`, `dark-rose-pine`, `dark-gruvbox`, `dark-everforest` |
| Light               | `light-paper`, `light-sky`, `light-sunset`, `light-cream`, `light-gruvbox`, `light-tokyo-night`                                                                                                                                                                                                 |
| Color-blind safe    | `colorblind-dark`, `colorblind-light`                                                                                                                                                                                                                                                           |
| Your own colors     | `custom` ([how](docs/configuration.md#custom-theme))                                                                                                                                                                                                                                            |

Preview them all in the [theme gallery](https://agy-powerline.com/themes/) or with `npx agy-powerline theme --gallery`. For one color sweep across each row, add a gradient: `npx agy-powerline gradient <name>` with `aurora`, `sunset`, `ocean`, `forest`, `neon`, `candy`, `rainbow`, `mono` or your own colors ([how](docs/configuration.md#gradients)).

### Layouts

**Pills** (default): powerline-style capsules. Choose round, angled, slanted or flat shapes, and optionally a blank line between rows.

<p align="center">
  <img src="assets/screenshots/pills-dark.png" alt="agy-powerline Pills layout with the dark-aurora theme: model, context and cache hit, git branch; Gemini 5h quota with pace marker and reset, today's cost, session time and Anthropic (Claude/Sonnet) 5h quota; Gemini 7d quota and reset, RAM, version and Anthropic (Claude/Sonnet) 7d quota" width="850">
</p>

<details>
<summary>On a light terminal</summary>

<p align="center">
  <img src="assets/screenshots/pills-light.png" alt="agy-powerline Pills layout with the light-paper theme on a light terminal" width="850">
</p>

</details>

**Lines**: the same information as plain colored text.

<p align="center">
  <img src="assets/screenshots/lines-dark.png" alt="agy-powerline Lines layout with the dark-aurora theme on a dark terminal" width="850">
</p>

<details>
<summary>On a light terminal</summary>

<p align="center">
  <img src="assets/screenshots/lines-light.png" alt="agy-powerline Lines layout with the light-paper theme on a light terminal" width="850">
</p>

</details>

**Classic**: plain colored text with `|` dividers and block meters, like `███░│░░░░░`.

<p align="center">
  <img src="assets/screenshots/classic-dark.png" alt="agy-powerline Classic layout with the dark-aurora theme on a dark terminal, with ramp meters" width="850">
</p>

<details>
<summary>On a light terminal</summary>

<p align="center">
  <img src="assets/screenshots/classic-light.png" alt="agy-powerline Classic layout with the light-paper theme on a light terminal" width="850">
</p>

</details>

## Widgets

| Widget                                                           | Shows                                                                                                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `model`                                                          | The model in use                                                                                                                           |
| `clock`                                                          | The current local time (12/24-hour format set under `clock`)                                                                               |
| `fiveHourBar`, `weeklyBar`                                       | 5h / 7d quota left as a meter, with a [pace marker](docs/configuration.md#quota-pace-marker)                                               |
| `fiveHourPct`, `weeklyPct`                                       | 5h / 7d quota left as a percentage                                                                                                         |
| `fiveHourReset`, `weeklyReset`                                   | Time until the quota resets, or the reset time                                                                                             |
| `quota`                                                          | The quota closest to running out, with its reset                                                                                           |
| `thirdPartyFiveHour`, `thirdPartyWeekly`                         | Third-party model quotas                                                                                                                   |
| `context`, `contextPct`, `contextTokens`                         | Context window used: meter, percentage or token counts                                                                                     |
| `git`                                                            | Branch, uncommitted changes and ahead/behind                                                                                               |
| `gitChanges`, `gitFiles`, `gitSha`, `gitStash`, `gitWorktree`    | Lines added and removed, staged/modified/untracked/conflicted files, commit ID, stashes, linked worktree                                   |
| `project`, `cwd`                                                 | Project folder, current folder                                                                                                             |
| `agent`, `agentState`, `plan`, `sandbox`, `artifacts`, `version` | Active agent, agent state (with confirmation flag), plan, sandbox, artifacts, CLI version                                                  |
| `tasks`, `queue`                                                 | Running subagents, background tasks, queued user messages                                                                                  |
| `mode`                                                           | Approval mode (e.g. accept-edits) and Vim mode                                                                                             |
| `title`                                                          | The conversation's title                                                                                                                   |
| `sessionId`                                                      | The current session ID (8-column prefix by default; full ID with `"full": true`)                                                           |
| `sessionTime`                                                    | Time since the active conversation started                                                                                                 |
| `totalTokens`, `cost`, `cacheHit`, `cacheRead`, `cacheCreate`    | Session tokens, estimated cost (USD), and prompt cache usage                                                                               |
| `tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`        | Tokens used today, over the last 7 rolling days, in the active quota cycle, and over the last 30 days, all conversations (Node 22.13+)     |
| `costToday`, `costWeek`, `costCycle`, `costMonth`                | Estimated USD spend today, over the last 7 rolling days, in the active quota cycle, and over the last 30 days, local pricing (Node 22.13+) |
| `ram`                                                            | Memory used on your machine                                                                                                                |
| `os`                                                             | System agy runs on: Windows, macOS, Linux or WSL                                                                                           |
| `host`                                                           | Current user and short hostname from the OS (`alex@devbox`)                                                                                |
| `customText`, `env`, `exec`                                      | Your own text, an environment variable, or a [shell command](docs/configuration.md#shell-command-widget-exec)                              |

A widget with nothing to show hides itself. Widgets can be recolored, renamed, given another icon, made label-free or given their own alert thresholds: see [Configuration](docs/configuration.md).

## Commands

| Command                                            | What it does                                                                                       |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npx agy-powerline`                                | Install (if needed), update outdated scripts, and open the editor                                  |
| `npx agy-powerline init [--yes]`                   | Install or update the statusline (supports `--preset`, `--yes`, …)                                 |
| `npx agy-powerline preset <name>`                  | Apply a preset (`--list` to see them)                                                              |
| `npx agy-powerline theme <name>`                   | Switch theme (`--list`, `--gallery`)                                                               |
| `npx agy-powerline gradient <name>`                | Color each row with a gradient (`--list`, `off`)                                                   |
| `npx agy-powerline layout <pills\|lines\|classic>` | Switch layout                                                                                      |
| `npx agy-powerline caps <style>`                   | Switch the pill shape: `round`, `angled`, `slanted`, `flat`                                        |
| `npx agy-powerline export [file\|--link]`          | Save your config to a file or build a shareable configurator link (`--link`)                       |
| `npx agy-powerline import <file\|link>`            | Load a config from a file or share link, after showing what changes (`--merge`)                    |
| `npx agy-powerline usage [7d\|14d\|30d\|90d]`      | Show local token & estimated USD dashboard: today, 7d, 30d, per model, breakdown, heatmap, budgets |
| `npx agy-powerline doctor`                         | Check the install and explain what's wrong                                                         |
| `npx agy-powerline report`                         | Write a privacy-safe bug report                                                                    |
| `npx agy-powerline uninstall [--delete]`           | Remove it from agy (`--delete` also removes its files)                                             |
| `npx agy-powerline render --demo`                  | Print the bar with sample data                                                                     |

Run any command with `--help` for its options. For Node.js programmatic integration and JSON Schemas (`require("agy-powerline")`), see the [Programmatic API](docs/api.md).

## MCP server

For read-only Model Context Protocol (MCP) access to your statusline config, widget and theme catalogs, local usage history, and non-spawning diagnostics, see the opt-in [`agy-powerline-mcp`](mcp/README.md) stdio server package. [How to add an MCP server to Antigravity CLI](docs/guides/antigravity-cli-mcp-servers.md) walks through adding it to agy. It is listed in the official MCP Registry as `io.github.wassim-azi/agy-powerline-mcp` and on [Glama](https://glama.ai/mcp/servers/wassim-azi/agy-powerline).

## Updating

```bash
npx agy-powerline init --yes   # install the new version's scripts
npx agy-powerline doctor       # check everything is up to date
```

Your settings are kept. Restart `agy` afterwards.

## Troubleshooting

Run `npx agy-powerline doctor` first: it checks the install and tells you how to fix what it finds. Common problems and how to report a bug: [Troubleshooting](docs/troubleshooting.md).

## Privacy and security

- **No network calls, no telemetry.** Everything comes from the data agy passes to the bar, from `.git` and from your OS. The only link out is `g` in the interactive editor, which opens the GitHub page in your browser. A test in CI checks on every change that the statusline loads no network module, uses no network function, and runs git only with `protocol.allow=never`.
- **Your settings are safe.** `init` and `uninstall` back up `settings.json` and refuse to edit a file they can't parse.
- **Nothing runs unless you add it.** Apart from quick `git` calls for ahead/behind counts and for the file and line counts of the git widgets you add, the only commands the bar runs are `exec` widgets you configure yourself.
- **Zero runtime dependencies**, published from CI with [npm provenance](https://docs.npmjs.com/generating-provenance-statements).

Full details: [SECURITY.md](SECURITY.md).

## Contributing

Contributions are welcome. Start with [CONTRIBUTING.md](.github/CONTRIBUTING.md) (setup, architecture, adding a widget or theme) and the [Code of Conduct](.github/CODE_OF_CONDUCT.md). Open pull requests against `main`. Report bugs in [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues) or share ideas and feedback in [Discussions](https://github.com/wassim-azi/agy-powerline/discussions).

Thanks to everyone who has contributed:

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yatharth2soni"><img src="https://avatars.githubusercontent.com/u/238868599?v=4&s=128" width="64" height="64" alt="Yatharth Soni"/><br /><sub><b>Yatharth&nbsp;Soni</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dannyward630"><img src="https://avatars.githubusercontent.com/u/71604164?v=4&s=128" width="64" height="64" alt="Danny Ward"/><br /><sub><b>Danny&nbsp;Ward</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yoreva-01"><img src="https://avatars.githubusercontent.com/u/195282707?v=4&s=128" width="64" height="64" alt="Yusuf Orçan"/><br /><sub><b>Yusuf&nbsp;Orçan</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/yuefdev"><img src="https://avatars.githubusercontent.com/u/120668197?v=4&s=128" width="64" height="64" alt="Yusuf Efe"/><br /><sub><b>Yusuf&nbsp;Efe</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/hiyouwhatsapp"><img src="https://avatars.githubusercontent.com/u/89997383?v=4&s=128" width="64" height="64" alt="hiyouwhatsapp"/><br /><sub><b>hiyouwhatsapp</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/dharamdan01"><img src="https://avatars.githubusercontent.com/u/188893946?v=4&s=128" width="64" height="64" alt="dharamdan01"/><br /><sub><b>dharamdan01</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Ashuge11"><img src="https://avatars.githubusercontent.com/u/210247942?v=4&s=128" width="64" height="64" alt="Ashvini Sundge"/><br /><sub><b>Ashvini&nbsp;Sundge</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://www.unkletayo.dev/"><img src="https://avatars.githubusercontent.com/u/48031746?v=4&s=128" width="64" height="64" alt="Adetayo Akinsanya"/><br /><sub><b>Adetayo&nbsp;Akinsanya</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/rahul05ranjan"><img src="https://avatars.githubusercontent.com/u/11793455?v=4&s=128" width="64" height="64" alt="Rahul"/><br /><sub><b>Rahul</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Logic769"><img src="https://avatars.githubusercontent.com/u/78853392?v=4&s=128" width="64" height="64" alt="Logic769"/><br /><sub><b>Logic769</b></sub></a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Cat441"><img src="https://avatars.githubusercontent.com/u/173510439?v=4&s=128" width="64" height="64" alt="Cat441"/><br /><sub><b>Cat441</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/Echokovo"><img src="https://avatars.githubusercontent.com/u/147175121?v=4&s=128" width="64" height="64" alt="Echokovo"/><br /><sub><b>Echokovo</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/panda361"><img src="https://avatars.githubusercontent.com/u/35888512?v=4&s=128" width="64" height="64" alt="panda361"/><br /><sub><b>panda361</b></sub></a></td>
      <td align="center" valign="top" width="20%"><a href="https://github.com/ezherulutas"><img src="https://avatars.githubusercontent.com/u/113838177?v=4&s=128" width="64" height="64" alt="ezherulutas"/><br /><sub><b>ezherulutas</b></sub></a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

If agy-powerline is useful to you, a ⭐ helps other agy users find it.

## Community

- [LINUX DO](https://linux.do) — Open-source and developer community

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=wassim-azi/agy-powerline&type=Date)](https://star-history.com/#wassim-azi/agy-powerline&Date)

## License

[MIT](LICENSE) © Wassim AZI
