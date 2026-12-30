# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### 🚀 Added

- 🧵 **Session ID widget:** opt-in `sessionId` widget displays the current session ID (8-column prefix by default, or the full ID with `"full": true`), read in memory only when configured and never written to debug dumps, problem logs, or caches, or sent to `exec` commands (#473)
- ⚡ **Cold-cache warning:** `coldWarn` on the `cacheHit` widget highlights a low cache hit rate on a large prompt (>= 80K tokens, < 25% by default), with optional `coldBelow` / `coldMinTokens` overrides (#450)

### 🎨 Changed

- 🔒 **No transcript path for `exec` commands:** `exec` widgets with `"payload": true` no longer get `transcript_path` on stdin, because it contains the conversation ID. A script that reads this field will stop finding it (#473)

## [3.2.0] - 2026-12-22

See how fast you burn your quotas, get Gemini Helium's real prices, and be ready for Gemini 4's cache-write prices on January 12, 2027. 🔥

### ⚡ TL;DR

- 🔥 **Your burn rate, always visible:** `"forecast": "rate"` shows how fast each quota goes, such as `14%/h` or `29%/d`, even when it will last until reset.
- 💎 **Gemini Helium:** the bar picks the right quota for it, and cost estimates use its own prices.
- 💰 **Gemini 4 cache writes from January 12, 2027:** cost estimates switch to the new price on that day, with nothing for you to do.
- 📌 **A steadier bar:** `"fixedWidth": true` stops the widgets after `agentState` from jumping when the state changes.

### 🚀 Added

- 🔥 **Quota burn rate:** `"forecast": "rate"` on `fiveHourPct`, `weeklyPct`, and `quota` shows the average quota burn so far (`%/h` on 5h windows, `%/d` on 7d ones), even when usage is under pace (#452)
- 📌 **Fixed-width agent state:** `"fixedWidth": true` on the `agentState` widget (**Fixed width** in the editor) keeps its state text 10 columns wide, so the widgets after it no longer jump when the state changes (#454, thanks @ezherulutas)
- 💎 **Gemini Helium support:** recognizes `gemini-helium` / `Gemini Helium` (and its effort variants such as `xhigh`) as a Google Gemini model for quota bucket selection, and prices it at \$1.50/\$7.50/\$0.075 per 1M tokens (input/output/cached read) in local cost estimates and `usage` (#443)
- 📖 **New guides and translations:** agy-powerline.com has guides to [the context window and auto-compaction](https://agy-powerline.com/guides/antigravity-context-window/) and [narrow terminals and split panes](https://agy-powerline.com/guides/narrow-terminals-and-split-panes/). The setup and troubleshooting pages are now also in Japanese, Korean and Simplified Chinese (#463)

### 🎨 Changed

- 💰 **Gemini 4 cache-write pricing from 2027-01-12:** prices cache writes on `gemini-4-hydrogen` (\$1.875), `gemini-4-neon` (\$3.75), and `gemini-4-carbon` (\$5.00) at 1.25× input starting `2027-01-12` (days before keep the input rate; `gemini-helium` keeps no cache-write fee) (#444)
- 🩺 **`doctor` checks `forecast`:** it now warns about an unknown `forecast` value on a widget; the valid ones are `true`, `false`, `"countdown"`, `"time"` and `"rate"` (#456)

### 🐛 Fixed

- 🧩 **Config autocompletion:** the JSON Schema now accepts a `customTheme` with `name`, `base` and `colors` as documented, offers `meter` on widgets instead of `meterStyle`, which the bar ignores there, and completes the `exec` options and `operation` on `git` (#455)
- 🎨 **Custom themes in the Node.js API:** `getStatuslineConfig()` now returns a custom theme's `name`, `description` and `colors`, and leaves out a `base` or color value that isn't safe to show (#459)
- 🏷️ **Gemini names without the "4":** agy 1.6.1 sends `Gemini Neon` instead of `Gemini 4 Neon`. `Gemini Neon`, `Gemini Hydrogen` and `Gemini Carbon` now get the right prices and share one row in `usage` with their earlier names, and `pricing` accepts both names (#466)
- 💾 **Settings backup:** when agy had no `settings.json` before the first `init`, running `init` or `uninstall` later no longer saves agy-powerline's own settings as `settings.json.agy-powerline.original.bak` (#466)

## [3.1.2] - 2026-12-17

Tested against Antigravity CLI 1.5.32, and the context widget now knows Gemini 4 Hydrogen and Neon's 1M-token window when agy doesn't send it. 🧭

### ⚡ TL;DR

- 🧭 **Built and tested against agy 1.5.32:** verified against the Antigravity CLI 1.5.32 release, with its payload capture added to the fixture suite.
- 💾 **Gemini 4 Hydrogen & Neon context windows:** the context widget knows both models' 1M-token window when agy doesn't send it.

### 🎨 Changed

- 🧭 **Target Antigravity CLI 1.5.32:** agy-powerline is now built and tested against agy 1.5.32, with its payload capture added to `tests/fixtures/` (#436)

### 🐛 Fixed

- 💾 **Gemini 4 Hydrogen and Neon context windows:** the context widget knows Gemini 4 Hydrogen and Neon's 1M-token window when agy doesn't send it (#437)

## [3.1.1] - 2026-12-17

Let agy and other AI tools read your bar's setup through the new read-only `agy-powerline-mcp` server, and find new guides to agy plugins, skills and MCP servers on agy-powerline.com. 🔌

### ⚡ TL;DR

- 🔌 **An MCP server for your bar:** `agy-powerline-mcp`, a separate npm package, lets agy and other MCP clients read your config, widgets, themes, usage and diagnostics, without writing anything.
- 📖 **New guides and an API page:** add plugins and skills, or an MCP server, to Antigravity CLI, and read the programmatic API as part of the site's docs.
- 🧭 **No change to the bar, the CLI or the API:** this release updates the docs that ship with the package (`README.md`, `llms.txt`) and the website.

### 🚀 Added

- 🔌 **Read-only MCP server (`agy-powerline-mcp`):** added the opt-in stdio MCP server package in [`/mcp`](mcp/README.md) exposing `get_statusline_config`, `list_widgets`, `get_themes_catalog`, `get_usage_report`, and `get_diagnostics` on top of the programmatic API with strict schemas, no writes, no subprocesses, and no network access. It is on npm as `agy-powerline-mcp` ([setup](mcp/README.md)) (#424)
- 📖 **More guides and an API page:** agy-powerline.com has guides to [adding plugins and skills to Antigravity CLI](https://agy-powerline.com/guides/antigravity-cli-plugins-and-skills/) and [adding an MCP server](https://agy-powerline.com/guides/antigravity-cli-mcp-servers/), with `agy plugin` and `agy mcp add` as agy 1.5.32 documents them, and the [programmatic API](https://agy-powerline.com/docs/api/) is now a page of the site's docs. The FAQ answers whether agy can set up the bar for you, using agy-powerline from your own scripts, and the MCP server. The home page has new cards for the plugin skills, scripts and AI tools, and usage and cost (#431, #433)

## [3.1.0] - 2026-12-16

Use agy-powerline from your own scripts and JSON Schemas, inspect setups with `doctor --json`, keep usage and cost totals accurate after `/fork`, and lean on four new agy plugin skills. 📦

### ⚡ TL;DR

- 📦 **Use agy-powerline from your own code:** call `require("agy-powerline")` in Node.js 20+ for read-only config, widget/theme catalogs, usage history, and diagnostics, validated against `require("agy-powerline/schemas")`, or run `npx agy-powerline doctor --json`.
- 🔀 **Usage and cost that stay right after `/fork`:** shared responses across forked conversations count once across every token/cost widget and `npx agy-powerline usage`.
- 🧩 **Four new agy skills:** diagnose broken bars (`troubleshoot`), analyze token spend (`usage`), check quota forecasts (`quota`), or run a health audit (`diagnostics`) inside agy.
- 🚧 **Heads up on package imports:** deep internal paths such as `require("agy-powerline/src/...")` no longer work because `package.json` `exports` allows only `.`, `./schemas`, and `./package.json`.

### 🚀 Added

- 📦 **Programmatic Node.js API:** `require("agy-powerline")` gives Node.js 20+ callers asynchronous functions (`getVersionInfo`, `getStatuslineConfig`, `getAvailableWidgets`, `getThemesCatalog`, `getUsageReport`, `getQuotaReport`, `runDiagnostics`) that all resolve `schemaVersion: 1` without touching stdout, `process.exitCode`, or the statusline runtime bundle. Calls are read-only and non-spawning by default, redact configured `exec` commands, never invoke `agy`, and write `.usage-cache.json` only when you pass `save: true` ([API reference](docs/api.md)) (#423)
- 📐 **Committed JSON Schemas:** `require("agy-powerline/schemas")` exports JSON Schema draft 2020-12 definitions (`API_SCHEMAS` and named `*_SCHEMA` objects) covering every response in `require("agy-powerline")` ([API reference](docs/api.md#json-schemas-agy-powerlineschemas)) (#423)
- 🩺 **Machine-readable `doctor --json`:** `npx agy-powerline doctor --json` runs the installation diagnostics check (spawning the configured `statusLine` once, like plain `doctor`) and prints structured JSON with home paths shortened to `~` and `exec` commands redacted; exits `0` when `failedCount === 0` (`1` otherwise) and rejects `--json` paired with `--markdown` ([API reference](docs/api.md#cli-json-diagnostics-doctor---json-vs-rundiagnostics)) (#423)
- 🧩 **Four new Antigravity plugin skills:** added `agy-powerline-troubleshoot` (guides step-by-step diagnosis and user-approved fixes for missing bars, invalid configs, Nerd Font boxes, and Node/npm or OS/WSL quirks), `agy-powerline-usage` (summarizes local token spend, cache hit shares, model breakdowns, and CSV/JSON exports via `usage`), `agy-powerline-quota` (checks live 5-hour and weekly quotas, reset countdowns, pace markers, and run-out forecasts), and `agy-powerline-diagnostics` (performs a read-only health check and diagnostic summary) alongside `agy-powerline-setup` and `agy-powerline-customize` (#421)

### 🎨 Changed

- 📦 **Package `exports` boundary:** `package.json` now exports only `"."` (`src/api.js`), `"./schemas"` (`src/api-schemas.js`), and `"./package.json"`. Undocumented deep imports such as `require("agy-powerline/src/lib/themes")` fail at module resolution while the CLI and installed single-file runtime keep working as before (#423)
- 🛡️ **Clearer, safer plugin skills:** audited all six Antigravity skills to keep read-only diagnostics before edits, require confirmation and `.bak` backups before `init --yes` or preview-first `import`, align Node.js 20+ core vs. Node.js 22.13+ SQLite usage requirements, and document all six skills in the README table (#422)

### 🐛 Fixed

- 🔀 **Forked conversation usage counted once:** after `/fork`, responses shared between original and forked conversations count once across `tokensToday` / `tokensWeek` / `tokensMonth` / `tokensCycle`, `costToday` / `costWeek` / `costCycle` / `costMonth`, and `npx agy-powerline usage`. The usage cache (`.usage-cache.json`) moved to v4 per-file `{ mtimeMs, size, from, models, reqs }` entries keeping requests only for the days needed by active widgets or `usage`, model names once per conversation, and a 16-character SHA-256 hex prefix of each response ID (never raw IDs, prompts, or file paths); your first refresh after upgrading rebuilds it within normal budgets with nothing for you to do. Any bar or preview window not yet completely scanned stays hidden instead of showing a low total, and `usage` flags incomplete or uncovered scans as truncated. Known limitation: responses recorded without a response ID cannot be matched across forks (#428)
- 🏷️ **Gemini 4 model placeholder IDs in usage and cost reports:** mapped `model_placeholder_m427` and `model_placeholder_m437` to `gemini-4-carbon`, `model_placeholder_m530` to `gemini-4-hydrogen`, and `model_placeholder_m533`, `model_placeholder_m534`, and `model_placeholder_m535` to `gemini-4-neon` in `MODEL_ALIASES`, so conversation rows carrying only numeric model IDs appear under their real model and price at its rates instead of `default_fallback` (#426, thanks @panda361)
- 🎨 **Programmatic API theme kinds:** `getThemesCatalog()` now reads each theme's own `kind` (`dark`, `light`, or `colorblind`) instead of reporting every theme as `"dark"`, fixing `kind: "light"` and `kind: "colorblind"` filters (#425)

## [3.0.0] - 2026-12-12

Share your exact bar with one link, watch your live agy quotas in `usage`, style alerts your way, and keep the bar alive through Node upgrades. Plus two new dark themes. 🌲

### ⚡ TL;DR

- 🔗 **Share your bar with a link:** `export --link` on your machine, `import` on theirs. Same bar, no JSON to hand-edit.
- 📡 **Live quotas in `usage`:** your 5-hour and weekly quotas, straight from your installed agy.
- 🚨 **Alerts, your way:** a neutral pill with colored text, or your own caution and danger colors per widget.
- 🌲 **Two new dark themes:** `dark-gruvbox` and `dark-everforest`.
- 🔋 **The bar survives Node upgrades:** `brew upgrade node` or `nvm uninstall` no longer leaves it blank.
- 🪦 **Heads up, `configure` is gone:** `npx agy-powerline` is the one command now.

### 🚀 Added

- 🔗 **Share your bar with a link:** `npx agy-powerline export --link` packs your config into a compact `https://agy-powerline.com/configure/#...` link, built locally. Whoever gets it runs `npx agy-powerline import "<link>"` (or pastes just the `"#..."` part) and goes through the usual preview, `--merge`, `.bak` backup and `--allow-exec` checks. On [agy-powerline.com/configure/](https://agy-powerline.com/configure/), the **Apply in your terminal** snippet turns into a one-line `npx agy-powerline import` command as you edit, and all 8 [ready-made status bar configs](docs/guides/statusline-configs.md) come with one-click configurator and import links (#350, #363)
- 🧩 **Start from a ready-made bar:** the Appearance tab of [agy-powerline.com/configure](https://agy-powerline.com/configure/) offers the eight [ready-made configs](docs/guides/statusline-configs.md) as one-click starting points, and Back takes you to the bar you had. The README's Presets section points to them too (#402)
- 📡 **Live quotas in `usage`:** `npx agy-powerline usage` shows your live 5-hour and weekly quotas from your installed agy (`agy usage --json`, agy 1.5.22+) in a Quotas card, next to what you used this quota cycle and your `tokensCycle` / `costCycle` budgets. `--json` adds a `quota` object and `--no-quota` skips agy. The editor's Usage tab stays as it is (#328)
- 🚨 **Alerts, your way:** `"alerts": { "style": "foreground" }` keeps a Pills widget's pill neutral (its text color, or its own `color`) and colors its text and meter fill when it hits caution or danger. `"background"`, the default, still colors the whole pill. Quota, context and reset widgets take their own `warnColor` / `critColor`, plus `warnTextColor` / `critTextColor` in Pills for the text on an alert pill. Reset timers turn their quota's caution or danger color, and `doctor` flags unreadable color values and hard-to-read alert color pairs (#338)
- 🤏 **Compact mode for narrow terminals:** all off by default. `"suffix": false` drops the `rem` / `used` word from quota widgets, `"badge": false` hides the context `>200k` badge (the danger color stays), `"compactLabels": true` writes `5h 72.0%` instead of `5h: 72.0%`, and `"tightPills": true` trims the space at each end of a pill (#334)
- 🔤 **No Nerd Font? No problem:** `init --ascii` turns on ASCII mode at install time, `--yes` included. The `agy-powerline-setup` skill and the README's paste-into-agy prompt show you a sample of the bar first and ask whether you see shapes or boxes, so installs from inside agy pick ASCII mode when you need it (#347)
- 🙈 **Hide the bar for one session:** `AGY_POWERLINE_DISABLE=1 agy` keeps the bar out of screen shares, streams and demos for that agy session only. The statusline prints nothing and reads or writes nothing, `settings.json` and your config stay untouched, and `doctor` tells you when the variable is set (#349)
- 🌲 **Dark Gruvbox theme:** `dark-gruvbox`, based on the Gruvbox dark palette (#377, thanks @Cat441)
- 🌿 **Dark Everforest theme:** `dark-everforest`, based on the Everforest dark (medium) palette (#379, thanks @Cat441)
- 📚 **More answers in the docs:** the FAQ, guides and theme docs cover checking Antigravity usage and quota limits, switching or customizing themes, and fixing `'agy' is not recognized` / `PATH` errors (#355)
- 💜 **Contributors page:** [agy-powerline.com/contributors](https://agy-powerline.com/contributors/) shows everyone who has contributed, grouped by kind of contribution, with the changes credited to them (#401)
- 🎨 **A page for every theme:** each of the 24 themes has its own page on [agy-powerline.com/themes](https://agy-powerline.com/themes/), with its bar in all 3 layouts, its colors and contrast, the command to switch to it and a custom theme to start from it
- 📖 **More guides:** [agy commands and flags](https://agy-powerline.com/guides/agy-commands/), a cheat sheet for agy's own commands, and the quota and usage guides answer the common questions up front, now also in Japanese, Simplified Chinese and Korean. The guides to adding a status line, agy's built-in bar, moving from Gemini CLI and Nerd Font symbols end with the questions people ask most, and link Google's Antigravity docs
- ⭐ **Star on GitHub button:** the header of agy-powerline.com has a Star on GitHub button next to Get started (in the menu on phones), with a small note under it on the home page

### 🎨 Changed

- 🛰️ **Antigravity CLI 1.5.28 target:** the 1.5.21–1.5.28 changelog adds no status line fields, models or quota buckets, so your bar renders the same. In 1.5.28, new sessions send a conversation title and a quota bucket with no count is left out instead of sent as 0; the bar already reads both (#351)
- 🧮 **Honest context estimates:** context figures measured against a `compactionLimit` carry a `~` to mark them as estimates (`150.0K/~256.0K (~58.6%)`), while Antigravity's own percentage always shows as sent. `compactionLimit` must be a whole number of tokens from 1,024 to 100,000,000 (other values are ignored and reported by `doctor`), and a context window size outside that range in the payload counts as unknown ([context limits](docs/payload.md#context-limits)) (#330)
- 🎛️ **A fuller configurator starting bar:** open agy-powerline.com/configure without a shared config and you start on a three-row Classic bar in `dark-neon` with the `ocean` gradient, costs, session time and the third-party quotas, instead of the install default. A shared link still opens its own bar, and Reset defaults brings back the bar `npx agy-powerline` installs (#409)
- 📱 **Configurator preview width:** the preview on agy-powerline.com/configure starts at 140 columns, or at the width that fits your screen, down to 30 columns, instead of 96 (#408)
- 📌 **The site's header stays in view:** on every page of agy-powerline.com, the menu bar stays at the top while you scroll
- 🪶 **Lighter home page:** agy-powerline.com loads each screenshot tab's picture, and the editor recording's poster, only when you open that tab: about 200 KB less on first load (#408)
- 🧭 **Mobile site header:** on narrow screens, agy-powerline.com hides the header's System theme icon and keeps the GitHub icon in view (#361)
- ✨ **Site polish:** the footer of agy-powerline.com links the Contributors page, Japanese text uses Yu Gothic UI on Windows, the 404 heading wraps evenly, the changelog page shows versions as `2.1.2 · 2026-12-06`, and the translated pages and READMEs use the same terms throughout each language (#373, #408)
- 📊 **Website copy-button counts:** agy-powerline.com sends Google Analytics one anonymous event when you use a Copy button, naming only the kind of button (install command, another command, a code block, or the configurator's JSON, command or share link), never what you copied. The [Privacy Policy](https://agy-powerline.com/privacy/) says so. The status line and the CLI still send nothing (#404)
- 💡 **Smarter unknown-command hint:** an unknown command also tells you which agy-powerline version is installed and points to `npx agy-powerline@latest --help`, for commands described in newer docs. It checks nothing online (#405)

### 🪦 Removed

- 🪦 **`configure` is gone:** `npx agy-powerline configure` and its `config` alias, deprecated since 2.0.0, are removed. Run `npx agy-powerline` to open the editor (#371)

### 🐛 Fixed

- 🧮 **Context tokens that match agy's `/context`:** when agy auto-compacts before the model's full window, as Gemini 4 Neon does at 512K of 1M, it measures its context percentage against that point. The context widgets now work it out from the payload and show `25.9K/512.0K (5.1%)` where agy's `/context` shows 25.9k/512.0k, instead of doubling the tokens to `53.1K/1.0M`. `AGY_CLI_AUTO_COMPACT_OVERRIDE` is followed the same way, with nothing to set, and a `compactionLimit` measures agy's own count ([context limits](docs/payload.md#context-limits)) (#417, thanks @Echokovo)
- 🔋 **The bar survives Node upgrades:** it no longer goes blank after the Node it was installed with is upgraded or removed (`brew upgrade node`, `nvm uninstall`, a Node.js reinstall). The launcher, now `statusline.sh` on macOS and Linux as well as `statusline.cmd` on Windows, falls back to the first `node` in your `PATH`, never from a relative `PATH` entry. `doctor` shows which Node it uses and warns when the saved one is gone, and `npx agy-powerline` saves the new one. On macOS and Linux, `init` and `npx agy-powerline` switch an existing install to the launcher and keep its render flags (#346)
- 🍺 **Homebrew Node upgrades:** with Node from Homebrew, the bar saves the link Homebrew keeps current (`/opt/homebrew/opt/node/bin/node`, else `/opt/homebrew/bin/node`) instead of the versioned `Cellar` folder that `brew upgrade node` deletes, so the launcher needs no fallback and `doctor` no longer warns after each upgrade. Also for Intel Macs (`/usr/local`), Linuxbrew and versioned formulas such as `node@22` (#415)
- 🎯 **The right quota for the right model:** `quota`, `tokensCycle` and `costCycle` match the model to its quota buckets by exact model names, then whole-word codenames and maker names, so a name like "Neonate" no longer counts as Gemini. A known model never shows the other family's quota when its own buckets are missing or disabled, and a missing, unknown or ambiguous model shows the tightest of all buckets instead of the third-party ones ([rules](docs/payload.md#which-buckets-count-for-the-model)) (#329)
- ⏰ **No more resets from 1970:** a quota bucket with a placeholder reset time (`1970-01-01`, as agy sends for a bucket not used yet, or `0001-01-01`) shows no reset instead of `Reset: now` or a 1970 clock time (#344)
- 📏 **Quota labels on narrower rows:** in Lines and Classic, a quota row that is too wide shortens the meters to 12 dots before dropping icons and labels. In every language, the `default`, `full` and `quotas` presets keep their 5h/7d icons and reset times from about 85 to 120 columns, and French and Spanish keep them at 120 columns (#374)
- 🌍 **Clearer translated bar and usage words:** with `--ascii`, German token counts read `Eing.`/`Ausg.` instead of `ein`/`aus` (on/off) and `verbr.` instead of `gen.`. Chinese uses 智能体/子智能体 for agents, as Antigravity's Chinese interface does, the Spanish usage dashboard's share column is `Parte` instead of `Cuota`, Korean uses `대기열` for the queue and `리셋` for resets, and a quota that hasn't started no longer reads as "full" in a way that suggests it is used up (#372)
- 📥 **Imports that catch every change:** `import` detects and previews changes to `language`, `alerts`, `pricing` and `powerline.enabled`, merges nested settings key by key under `--merge`, and keeps your existing `$schema` line in replace mode when the imported config has none (#362)
- 🛡️ **Safer configurator links:** the browser configurator escapes untrusted config and paste values, keeps a malformed `#...` share link with an inline error instead of overwriting it with the default bar, and loads a newly pasted link through `hashchange` (#362)
- 🧭 **Website header at every width:** on agy-powerline.com the header menu no longer wraps or runs off the right edge between 881 and 1040 px in any language (the phone menu takes over below 961 px, 1041 px in Japanese), the phone header fits inside 320 px without clipping, and the Japanese menu says コンフィギュレーター instead of 設定 ("Settings") for the Configurator (#392)
- 📱 **Home page on phones:** the screenshot tabs on agy-powerline.com wrap onto two rows on narrow screens instead of pushing the page wider than the screen (#403)
- 🖼️ **One hero image, not two:** agy-powerline.com downloads only the hero artwork for the theme you see, including a light or dark theme picked on the site against your system setting, so Chrome no longer warns about an unused preload (#403)
- 🔗 **Install page link:** the "quick start" link on the Install page of agy-powerline.com opens the home page's Get started section instead of the top of the home page (#408)
- 📋 **Theme commands on phones:** each theme's `npx agy-powerline theme <name>` command on agy-powerline.com wraps on narrow screens, so the theme name stays in view (#408)
- ❓ **Complete `--help` lists:** `layout --help` lists all three layouts (`pills`, `lines`, `classic`), `preset --help` lists all eight presets (`minimal` included), and `report --help` shows `-o, --output <file>` (#370)

## [2.1.2] - 2026-12-06

agy-powerline.com has a Terms of Service and a full Privacy Policy.

### Added

- [Terms of Service](https://agy-powerline.com/terms/) on agy-powerline.com, and a full [Privacy Policy](https://agy-powerline.com/privacy/) in place of the short Privacy page (no advertising, your choices, children, changes), both linked from every page's footer (#332)

## [2.1.1] - 2026-12-02

The usage dashboard now speaks your language, and reads cleanly in narrow terminals.

### Fixed

- The usage dashboard (`npx agy-powerline usage` and the editor's `Usage` tab) follows `"language"` like the bar (#324, #325): card titles, column headings, highlights, notes, month and weekday names and dates show in French, Spanish, Japanese, Simplified Chinese, Korean or German instead of always English. Japanese, Chinese and Korean text keeps its columns lined up, and the heatmap's streak reads in each language's own word order (`连续 3 天（最长 13 天）`, `3日連続（最長 13日）`, `3 Tage in Folge`, with `1 Tag` for a single day)
- Text that doesn't fit a narrow terminal wraps instead of being cut off: the Summary's cache hit, the Highlights notes such as "per active day", the budget hint and the empty-state messages, with Japanese and Chinese breaking between characters (#325)
- Budget rows in Highlights keep two spaces between their label and their value in every language, with shorter labels for the 7- and 30-day windows (`7 jours`, `30 Tage`). Their bars fill in half cells up to the card's edge, so 54% and 60% show different lengths and the percentages line up, and a budget far over its cap keeps its whole percentage (#325)

## [2.1.0] - 2026-12-02

agy-powerline 2.1 brings offline USD spend tracking, quota-cycle-aligned usage windows, soft/hard budget buffers, an on-demand `usage` report in the terminal, parallel subagent names, an Antigravity Marketplace–ready plugin, a reworked interactive TUI, and faster runtime startup — updated for Google's current Gemini 4 and Anthropic Claude 5.5 lineup.

### ✨ Highlights

- **💸 Offline USD spend tracking.** `costToday`, `costWeek`, `costCycle`, and `costMonth` estimate spend locally across conversations with zero network calls, list prices for Gemini 4 and Claude 5.5, and custom `pricing` overrides (#294, #295).
- **📊 On-demand CLI & TUI usage dashboard.** `npx agy-powerline usage` and the new read-only `Usage (u)` tab in the interactive TUI render Today / 7d / 30d KPI cards with cache-hit share, a per-model card with share and cost beside a usage breakdown kept to 7 or 8 rows (days over 7 days, equal date spans over 14, 30 or 90, or `--weekly` / `--monthly` rollups), a GitHub-style weekday activity heatmap with streaks beside a Highlights card of budgets and pace, and `--json` / `--csv` export (#297).
- **🎯 Smarter budgets & presets.** Show remaining balance (`budgetMode: "remaining"`), set a soft-warning `overage` buffer, gate budget widgets with `showAbove`, or switch to the new threshold-gated `minimal` preset (#291, #293, #296).
- **👥 Subagent visibility.** `"names": true` on `tasks` lists parallel running subagents by name and role (#292).
- **🧩 Marketplace-ready plugin & guides.** `plugin.json` includes Antigravity Marketplace metadata and logo (#315), alongside new guides on [tracking your token usage and cost](https://agy-powerline.com/guides/antigravity-usage-and-cost/), [agy's built-in status bar vs a custom status line](https://agy-powerline.com/guides/antigravity-vs-native-statusline/) and [ready-made configs](https://agy-powerline.com/guides/statusline-configs/).
- **🎨 Reworked interactive TUI & faster startup.** Airy top bar with a clickable `⭐ Star on GitHub g` button and auto-dismissing status toasts, segmented pill tabs (including read-only `Usage u`), a split-pane inspector from 108 columns, full-row surface highlights, vertical scrollbars, tactile toggle indicators, pill-ended theme swatches, clickable preview controls with caching, dimmed help scrim, `z` / `Ctrl+Z` undo, and lazy-loaded runtime modules (#319, #320).

### 🚀 Added

- 💰 **`costToday`, `costWeek`, and `costMonth`** widgets for offline estimated USD spend across local Antigravity conversations (Node 22.13+), priced at standard list rates for the models agy offers (`Gemini 4 Hydrogen`, `Neon`, and `Carbon` with pre-December introductory Carbon pricing; `Claude Opus 5.5` and `Sonnet 5.5` with `1.25×` 5-minute cache writes) and a fallback rate for any other model, optional `pricing` overrides (with optional `cacheWrite` and per-request `>200K` tier rates) in `~/.agy-powerline/statusline.config.json`, full `budget` / `overage` / `budgetMode` / `showAbove` support, and estimated USD in `npx agy-powerline usage` (#294)
- 🔁 **`tokensCycle` and `costCycle`** widgets for token usage and estimated USD spend in the active quota-aligned 7-day window, with automatic or explicit weekly-bucket selection (`"auto"`, `"gemini-weekly"`, `"3p-weekly"`) and exact sub-day reset boundaries (#295)
- 📈 **`npx agy-powerline usage` & TUI `Usage (u)` tab** for an on-demand terminal dashboard featuring side-by-side Today / Last 7d / Last 30d KPI cards (tokens, estimated USD, in/out breakdown, and cache-hit share), Daily / Weekly (`--weekly`) / Monthly (`--monthly`) breakdown cards beside the per-model card (above it on narrow terminals), in 7 or 8 rows so the card stays short (one day each over 7 days, equal spans of 2, 4 or 12 days ending today over 14, 30 or 90, each labeled with the dates it covers, empty ones faded), a Highlights card beside the heatmap, its values in aligned columns (the budgets set on the token and cost usage widgets with their share used in the bar's caution and danger colors, or a hint on where to set one, then daily average, cost per 1M tokens, busiest day and active days over the chosen window), a GitHub-style weekday activity heatmap (`--heatmap`) with five GitHub-style shades of the theme's green (the active days split into quarters), the rest of the current week as hollow cells, streaks and the busiest weekday, a per-model card with one row per named model (effort levels such as `-tiered-high` or `-low` and trial variants combined, readable names like `Gemini 4 Hydrogen`, usage agy recorded without a model name left out of the list but counted in shares and totals), a `◆` Gemini / `●` Claude mark per row, share and cost, with every model agy offers or the scanned history used listed in each window except the ones Google retired (Gemini 4 Argon and the Gemini Flash models, whose tokens still count in the totals) (the ones the window didn't use faded after the rest), and a total row even for one model, plus a note on skipped conversations — with a `7d` / `14d` / `30d` / `90d` window (default `90d`), `--weekly`, `--monthly`, `--heatmap`, `--refresh`, `--json`, `--csv` in the CLI, the same dashboard in the read-only TUI tab with `7/14/30/90d` cycling and `r` refresh, an always-on 155-day heatmap with every weekday labeled, pure ASCII, and `NO_COLOR` support (read-only local SQLite scan on Node 22.13+, zero runtime bundle impact) (#297)
- 🛡️ **`overage`** soft/hard budget buffer and net overage display (`+$1.20 over` / `+$1.20 / $2.00 over`, localized in all bar languages) on `cost`, `tokensToday`, `tokensWeek`, `tokensCycle`, `tokensMonth`, `costToday`, `costWeek`, `costCycle`, and `costMonth`, with `doctor` / `config-check` validation and editor/configurator support (#296)
- ⏳ **`"budgetMode": "remaining"`** on cost and token budget widgets shows remaining balance (`$1.50 left (30%)` / `800.0K left (40%)`, clamped at `0` when exceeded, localized in all bar languages) alongside existing `warn` / `crit` / `blink` alerts (#293)
- 🪶 **`minimal` preset** (one row with short model and git; `contextPct` appears at ≥70% used and `quota` at ≤30% left) and **`showAbove`** visibility thresholds on budget-backed cost and token widgets (#291)
- 👥 **`"names": true` on `tasks`** names subagents running in parallel (`👥 research: List the files · review: Check the tests` instead of `2 subagents`); narrower terminals keep their names, then fall back to the count (#292)
- 🩺 **`doctor` config diagnostics** warn about settings the bar can't use: unknown widgets and settings, an unknown `budgetMode` or `bucket`, and `showAbove` / `showBelow` outside 0–100 (#311)
- 🧩 **Antigravity Marketplace metadata** in `plugin.json`: display name, version, logo, suggested prompts, author, homepage, repository, license, and keywords (#315)
- 📚 **New website guides & compatibility info** on agy-powerline.com: [tracking your Antigravity token usage and cost](https://agy-powerline.com/guides/antigravity-usage-and-cost/), [agy's built-in status bar vs a custom status line](https://agy-powerline.com/guides/antigravity-vs-native-statusline/), [ready-made status bar configs](https://agy-powerline.com/guides/statusline-configs/) to import, and supported systems, Node.js versions, terminals, and languages on the About page

### 🎨 Changed

- ✨ **Modern interactive TUI rework:** replaced the jumping multi-line header with an airy brand bar (gradient wordmark, quiet version, 10-second auto-dismissing toast pill, and clickable `⭐ Star on GitHub g` button) separated by a clean breathing line from attached segmented tab pills (including the read-only `Usage u` tab) and a clickable `? Help` chip, lowered the split-pane inspector breakpoint from 140 to 108 columns, switched list selection to a theme-aware full-row surface tint with a `▎` left accent bar, added a `┃` scrollbar thumb on scrollable panels, upgraded `Settings` and `Edit` booleans to `● on` / `○ off` indicators, `Widgets` row headers to `ROW` chips, `Themes` swatches to pill-ended 5-color bars with live filter counts, `Live preview` with a simulated `› _` prompt cue, clickable Scenario/Width controls, and render caching, `?` shortcuts with a dimmed backdrop scrim, and `z` / `Ctrl+Z` undo (#319, #320)
- ⚡ **Faster runtime startup:** lazy-load optional runtime modules (`usage`, `git`, `git-details`, unused layouts, `exec`, `fit`, `payload-dump`, `util.parseArgs`), gate `os.totalmem()` / `os.freemem()` behind the `ram` widget, lazily parse theme RGB palettes on first use, avoid duplicate `JSON.parse()` on stdin, and hoist `path.posix` in the bundled runtime loader (#320)

### 🔧 Fixed

- 🧱 **Partial conversation resilience:** one conversation row agy-powerline can't decode no longer drops the whole conversation from `tokensToday`, `tokensWeek`, `tokensMonth`, `costToday`, `costWeek`, and `costMonth` — only that row is left out, per-row reads handle messages up to 64 MB, and `logEvent` preserves `USAGE_DB_UNREADABLE` alongside `errorCode` (#311)
- 🧊 **Cold-cache accuracy:** `tokensToday`, `tokensWeek`, `tokensMonth`, `costToday`, `costWeek`, and `costMonth` stay hidden until every conversation has been read once, instead of showing a low total for the first refreshes after install (#311)
- 🏷️ **agy 1.5.20 & Neon placeholder:** resolved `model_placeholder_m532` to `gemini-4-neon`, targeted Antigravity CLI 1.5.20, and documented how `agy conversations clean` and `compact` affect usage totals (#313)
- 💵 **Sub-cent remaining/overage formatting:** `budgetMode: "remaining"` renders `<$0.01 left` / `+<$0.01 over` instead of `+$0.0010 over` (#311)
- 🩺 **`doctor` unknown-widget checks:** reports `argonWeekly`, `argonReset`, and other unknown widgets as promised in the 2.0.1 notes (#311)
- 🔌 **Flushed error output:** on an invalid payload or a crash, the statusline and `render` exit only after their error line is written, so a pipe can't cut it off

### 🗑️ Removed

- 🧹 **Decommissioned Gemini models:** removed `Gemini 4 Argon` and `Gemini 3.8 Flash` from built-in pricing, model aliases/placeholders, Gemini quota matching, docs, and the website (#318)

## [2.0.1] - 2026-11-24

### Changed

- Gemini 4 Argon counts toward the Gemini 5h and 7d quotas on Google AI Pro, as on Ultra: `quota` uses them for Argon, and for Orchestrator whatever model plans. The `quotas` preset ends with the third-party row
- Token widgets (`tokensToday`, `tokensWeek`, `tokensMonth`) take about a third less time to check agy's conversation folder on Windows, which grows since agy 1.5.15 keeps every conversation

### Removed

- `argonWeekly` and `argonReset`: agy no longer sends a separate Argon quota. A config that lists them shows the rest of the bar, and `doctor` reports them as unknown widgets

## [2.0.0] - 2026-11-22

agy-powerline 2.0 makes the bar yours in one command. `npx agy-powerline` installs it and opens a redesigned editor, a new Settings tab holds every option that applies to the whole bar, the bar now speaks German, Korean and Simplified Chinese, and new widgets track your monthly tokens, your spend and your environment. Configs from 1.x keep working.

### Highlights

- **One command.** `npx agy-powerline` installs or updates the bar and opens the editor; when you quit, it reminds you to restart agy.
- **A redesigned editor.** Rows grouped in your widget list, each widget previewed in several states, `?` for every shortcut, `/` to filter themes and presets, mouse support, and a live preview you can switch between scenarios and widths.
- **Settings for the whole bar.** Quotas as left or used, reset times, max width, row alignment, row overflow, meter style, gradient, warning sensitivity, clock and language: in the editor (`i`), at agy-powerline.com/settings/ and in the browser configurator.
- **New widgets.** `tokensMonth`, `env`, `cost`, `agent` and `queue`, plus quota forecasts, clickable links and fish-style paths.
- **Three new languages.** The bar in German, Korean and Simplified Chinese, each with its own home page.
- **Safer by default.** Git calls refuse risky repositories, timed-out `exec` commands take their child processes with them, and debug dumps mask branch names and titles.

### Upgrading from 1.x

- Run `npx agy-powerline` once to update the installed bar, then restart agy. Your `statusline.config.json` stays as it is.
- `npx agy-powerline configure` (and `config`) still opens the editor, after a 5-second deprecation notice. Use `npx agy-powerline`; the alias goes away in a future release.
- The `line`, `geometric` and `bars` meter styles are removed. A config that names one gets its layout's default meter.
- Scripts are unaffected: `init --yes` installs without questions, piped stdin still renders, and `--help` prints usage.

### Added

- `npx agy-powerline` installs or refreshes the bar, keeping your config, and opens the editor in one step (#202)
- The editor's live preview switches scenarios (`,` `.`: Normal, Near limits, Agent & modes) and widths (`-` `+`: 60 to 120 columns or full width) without touching your config (#256)
- A redesigned editor: the focused pane is outlined, your widgets are grouped by row, each widget's details preview it in several states and layouts, `?` lists every shortcut, `/` filters themes and presets, `Space` cycles values in Edit, and the mouse clicks and scrolls (#275)
- A Settings tab (`i`) in the editor for every option that applies to the whole bar (#216)
- `quotaMode`: quotas as what's left (`72.0% rem`) or what's used (`28.0% used`), in every bar language (#211)
- `resetFormat`: reset timers as a countdown, a time or both; a widget's own `format` still wins (#212)
- `maxWidth`: a cap on the bar's width for wide terminals (#210)
- `alignment`: rows aligned left, centered, or spread evenly (#214)
- `overflow`: `fit` shortens labels and drops the least important widgets; `wrap` keeps every widget and continues on the next line (#215)
- `meterStyle` for the whole bar, with 9 meter styles to pick from in Settings (#275)
- Clock format, bar gradient and warning sensitivity (`default`, `early`, `relaxed`) in Settings (#208, #209, #213)
- `zeroFiveHourWhenWeeklyEmpty`: 5-hour quotas show 0% once their 7-day quota is empty (#283)
- `tokensMonth` widget: tokens used across all your conversations in the last 30 days, with an optional input/output split and budget alerts (#252)
- `env` widget: shows an environment variable such as `AWS_PROFILE` without starting a shell, and hides it when unset or when its name looks like a secret (#254)
- `cost`, `agent` and `queue` widgets for the fields Antigravity CLI 1.4.5 sends (#202); `cost` can show subagent spend and alert on a budget (#241)
- `agentState` shows when a tool is waiting for your approval, and the `git` widget reads Mercurial branches (#202)
- `forecast` on quota widgets: when the quota runs out at your current rate, hidden when it lasts until the reset (#251)
- `link`: clickable `cwd`, `project`, `git` and `gitSha`, opening the folder (file, VS Code, Cursor or Zed) or the branch and commit pages on GitHub, GitLab, Bitbucket, Azure DevOps and similar hosts, in terminals that support links (#255)
- `fish`: fish-style shortening of `cwd` and `git` (`feature/auth/oauth-login` → `f/a/oauth-login`) (#253)
- `compactionLimit` on context widgets: measure context against the size where it gets compacted, such as 256K (#219)
- `showDisabled` on `thirdPartyFiveHour`: keep the 3P 5h quota visible when Antigravity marks it disabled (#282)
- The bar in German, Korean and Simplified Chinese (`de`, `ko`, `zh-CN`), each with a home page on agy-powerline.com, and the README in German (#122, #150, #231)
- agy-powerline.com/settings/ previews all 16 bar-wide settings, and /configure/ has Widgets, Appearance and Settings tabs (#277)
- The home page of agy-powerline.com plays a recording of the editor, in an Editor tab beside the terminal screenshots
- Debug dumps (`AGY_POWERLINE_DEBUG=1`) include the agent, cost, effort, queue, approval and quota amounts (#202), and each subagent's model (Antigravity CLI 1.5.3 and later)

### Changed

- `npx agy-powerline configure` and `config` are deprecated: they wait 5 seconds after a notice, then open the editor (#273)
- Classic meters use `┃` dividers (#275)
- `mode` shows `auto`, Antigravity CLI's default mode since 1.5.7, in the neutral color; `accept-edits` and `plan` keep the caution color
- Previews and docs show Gemini 4 Hydrogen as the sample model (#220) and Antigravity CLI 1.5.14 as the sample version

### Removed

- The `line`, `geometric` and `bars` meter styles; configs that name them get the layout's default meter (#275)

### Fixed

- Models named without a `gemini` prefix (Argon, Hydrogen, Neon, Carbon, Flash) count against the Gemini quota, not the third-party one (#242, #285)
- `quota` follows Orchestrator to the Gemini quota its executor uses, plus Argon's own quota when Argon plans, instead of the third-party quota or Argon's alone
- The 3P 5h quota shows in the editor's preview, `render --demo` and the site's previews (#234)
- Emoji with joiners, flags, skin tones, keycaps, Hangul and combining marks count as one character when the bar measures and shortens text, and Backspace in the editor deletes them whole (#247)
- Escape sequences in `exec` output and payload text no longer leave stray characters such as `(B` in the bar, and invisible characters take no space (#248)
- Token counts roll over to `1.0M` instead of showing `1000.0K`, and a folder next to your home folder whose name starts the same is no longer shortened to `~` (#246)
- Context widgets fall back to token usage when the percentage is missing or invalid (#245)
- `exec` widgets with `"payload": true` cache their output per session (#250)
- The bar renders as soon as agy's payload arrives instead of waiting out a 1-second timeout when stdin stays open (#218)
- A timed-out `exec` command takes its child processes with it (#177)
- The editor restores the terminal when you quit (#202)
- Adding a widget in the editor (`a`) puts it after the selected widget instead of second in the list, and leaving the Add list with Esc keeps your selection
- In ASCII mode, a bar cut to fit a 1- or 2-column terminal ends with `.` or `..` instead of overflowing it with `...`
- `dark-mono`'s healthy context widgets use the theme's context color in Lines and Classic (#275)
- Completed and refined the French, Spanish, Japanese, Korean and Simplified Chinese READMEs and home pages (#225, #227, #229)

### Security

- Git calls skip repositories with risky config, never touch the network, and on Windows never run a `git` placed in the workspace (#249)
- Debug dumps mask branch names and conversation titles, keeping their width (#258)

## [1.11.4] - 2026-11-13

### Added

- JSON-LD structured data across the remaining pages of agy-powerline.com: localized `SoftwareApplication` and `FAQPage` on `/fr/`, `/es/`, and `/ja/`; `FAQPage` on `/` and `/faq/`; `TechArticle` on core documentation pages (`/install/`, `/docs/configuration/`, `/docs/payload/`, `/troubleshooting/`, `/security/`); `CollectionPage` on `/docs/`, `/guides/`, and `/widgets/`; and `WebPage` on `/changelog/` and `/privacy/` (#199)
- HTML `<link rel="alternate">` discovery tags on agy-powerline.com for `/changelog.xml`, `/llms.txt`, `/llms-full.txt`, and per-page `index.html.md` copies, plus visible `/llms.txt` and `/llms-full.txt` links in `/docs/` and the footer (#199)

### Changed

- Docs sidebar and "On this page" group titles on agy-powerline.com use `<div>` instead of `<p>` so paragraph extractors inside `<main>` start with the article's Answer-First summary (#199)

## [1.11.3] - 2026-11-13

### Fixed

- Set default GA4 Consent Mode on agy-powerline.com (`ad_storage`, `ad_user_data`, and `ad_personalization` denied) so first-time visitors do not trigger blocked `doubleclick.net` or `/ads/ga-audiences` CSP errors (#197)
- Include the visible language code in the header language button's `aria-label` on agy-powerline.com to satisfy WCAG label-in-name matching (#197)

## [1.11.2] - 2026-11-13

### Fixed

- Disable Google Signals and ad personalization in the agy-powerline.com `gtag` config so it does not request the `/ads/ga-audiences` pixel blocked by the site CSP (#195)
- Remove `loading="lazy"` from the home page's screenshot gallery images on agy-powerline.com so browsers do not flag lazy-loaded images with `height: auto` (#195)

## [1.11.1] - 2026-11-13

### Added

- Core Web Vitals (`LCP`, `CLS`, `INP`) reporting via the browser's `PerformanceObserver` API on agy-powerline.com (sent to Google Analytics 4 with no new dependencies; the statusline and CLI still make no network calls) (#193)

## [1.11.0] - 2026-11-11

### Added

- The bar in Japanese with `"language": "ja"` (#147)
- A Japanese home page at agy-powerline.com/ja/, listed in the site's language menu (#147)
- `init` shows a sample of the bar on a first install and asks "Do these shapes look right?"; answering no turns on ASCII mode for terminals whose font lacks the Powerline symbols (#176)
- Pace delta on the percentage quota widgets: `"paceDelta": true` on `fiveHourPct`, `weeklyPct` or `quota` (or **Pace delta** in the widget's options in `configure`) adds how far you are ahead of (`⇡15%`) or behind (`⇣10%`) a pace that lasts until the reset (#175)
- `tasks` shows what a lone running subagent is doing, by name and role: `👥 research: List the files…`; with two or more it keeps the count (#173)

### Changed

- Three themes are named after their palettes: `dark-nocturne` is now `dark-dracula`, `dark-metro` is `dark-tokyo-night` and `dark-macchiato` is `dark-catppuccin-macchiato`. The colors are the same, and the old names keep working in a saved config, `theme <name>` and `--theme` (#172)

## [1.10.0] - 2026-11-08

### Added

- Catppuccin Frappé and Mocha themes: `dark-catppuccin-frappe` and `dark-catppuccin-mocha` (#171, thanks @Logic769)

## [1.9.3] - 2026-10-29

### Changed

- agy-powerline.com uses Google Analytics to count visits; the statusline and the CLI still make no network calls and have no analytics (#179)

## [1.9.2] - 2026-10-28

### Fixed

- Pills' meter dots stand out on every pill: filled dots take the pill's text color and empty ones a fainter shade of it, at 3:1 contrast or more, where light dots used to fade on the bright pills of dark themes and dark dots on the deep pills of light themes (#168)

## [1.9.1] - 2026-10-28

### Fixed

- Site audits no longer report missing alt text and offscreen images to defer on every page of agy-powerline.com: the language menu's flags are drawn by the stylesheet, and a closed menu doesn't load them (#166)
- agy-powerline.com's guides page has a section heading over its list of guides, which site audits reported missing (#166)
- Search engines no longer report missing pages such as agy-powerline.com/configure/widget-style or /proc/version: the configurator's script, whose module and sample paths they read as links, is now a file of its own that robots.txt keeps them off (#165)

## [1.9.0] - 2026-10-25

### Added

- The bar in Spanish with `"language": "es"`, and a Spanish home page at agy-powerline.com/es/ (#149)
- A language menu with flags in agy-powerline.com's header, and footer links to the home page in every other language (#149)

### Changed

- In French, the bar says `Tokens` and `Cache hit` instead of `Jetons` and `Succès cache`, the words French developers use and the French README already uses (#163)
- agy-powerline.com pages are 25 to 40% lighter: the shared styles are one stylesheet the browser keeps between pages, and the bar demos take their colors from classes instead of a style on every cell
- On a phone, the themes page draws its bars at a readable 12px and each terminal scrolls inside its card

### Fixed

- agy-powerline.com is easier to use with a screen reader or a keyboard: headings in order on every page, tables named and their header cells marked, code blocks and commands that scroll can be reached with the keyboard, and the docs' screenshot keeps its space while it loads

### Security

- agy-powerline.com's Content Security Policy lets a page run only the scripts it was built with, named by their hash, instead of any inline script

## [1.8.1] - 2026-10-25

### Changed

- Pull requests go to `main`, now the only long-lived branch (`develop` is retired), and agy-powerline.com updates when a release is published

### Fixed

- The commands in the home page's Get started steps on agy-powerline.com show their text instead of a blank light box

## [1.8.0] - 2026-10-25

### Added

- Each GitHub release has its signed SLSA provenance attached as `agy-powerline-<version>.intoto.jsonl`, next to the `.sigstore.json` attestations
- GOVERNANCE.md (roles, how decisions are made, continuity), ROADMAP.md (plans to October 2027) and SECURITY-REVIEW.md (the first security review and its findings); SECURITY.md says how vulnerability reports are handled and credited and gives the project's assurance case

### Changed

- The README screenshots and agy-powerline.com's images are smaller files, and the home page fetches its hero artwork first

### Fixed

- agy-powerline.com's sitemap lists the screenshots at the addresses the site serves them from

## [1.7.0] - 2026-10-24

### Added

- `"language"` setting for the bar's own words (labels, `rem`, units), set with `init --language` or tried with `render --language`; a code without messages shows English (#102)
- The bar in French with `"language": "fr"`, and agy-powerline.com/fr/ shows its bars in French (#148)
- agy-powerline.com/.well-known/security.txt sends security reports to GitHub's private vulnerability reporting

### Changed

- agy-powerline.com loads smaller images: each screenshot comes in smaller copies the browser picks from by the width it shows, the feature icons have a 56 px version, and the WebP images carry no color profile

## [1.6.0] - 2026-10-24

### Added

- Per-render `preset`, `layout`, `theme`, `caps` and `gradient` overrides for CLI previews and the installed statusline (#100, thanks @dannyward630)
- `sessionTime` shows how long the active conversation has been running (#96, thanks @dannyward630)
- `light-tokyo-night` theme with the Tokyo Night Light palette, deepened where the contrast checks need it (#65, thanks @dannyward630)
- The README in Spanish (README.es.md) (#52, thanks @unkletayo)
- The README in Korean (README.ko.md) (#53, thanks @rahul05ranjan)
- `light-gruvbox` theme: the light mode of Gruvbox, deepened where the contrast checks need it (#66, thanks @rahul05ranjan)
- agy-powerline.com has a home page that explains the bar with a live theme and layout preview, a theme gallery at /themes/, the docs with a sidebar and copy buttons, guides, every widget with a preview, a quota pace calculator, an FAQ and a French home page, all built from the repo, with a share card for every page
- A JSON Schema for `statusline.config.json` (https://agy-powerline.com/schema/v1.json): `init`, `export` and the browser configurator write its `$schema` line, so editors such as VS Code complete and check the file
- Two dark themes with the Nord and Rosé Pine palettes: `dark-nord` and `dark-rose-pine`
- `init` and `--help` show the site's address

## [1.5.0] - 2026-10-21

### Added

- Folder depth for `cwd` and per-widget maximum widths for selected values (#98, thanks @dannyward630)
- Per-widget quota and context visibility thresholds in the bar and `configure` (#99, thanks @dannyward630)
- `clock` widget shows the current local time, in the 12/24-hour format set under `clock` (#46, thanks @Ashuge11)
- Optional `os` widget shows Windows, macOS, Linux or WSL (#63, thanks @dannyward630)
- Opt-in `host` widget shows the current user and short hostname; `doctor` shows them as `user@host`, since its output gets pasted into issues (#62, thanks @dannyward630)
- Every widget takes its own `label` and `icon`, in the config file and in `configure` (Label text, Icon) (#97)
- `llms.txt` in the package: install, commands, widgets, themes and presets in one file for AI assistants (#130, thanks @dannyward630)

### Fixed

- `cwd` widget shows a path written for another OS (a Windows path on Linux or WSL, a POSIX path on Windows) as it is, instead of joining it to the current folder (#134, thanks @dannyward630)

## [1.4.0] - 2026-10-20

### Added

- `rings` meter style (`●●●○○○`) and `ramp` meter style (`███░░░`, each filled cell shaded from the theme's ok color through caution to danger); pick them with `"meterStyle"` or per widget in `configure`
- `classic` layout: plain colored text with `|` dividers and block meters (`███░│░░░░░`); `npx agy-powerline layout classic` or `l` in `configure`
- CodeQL static code analysis workflow (`.github/workflows/codeql.yml`)
- README badges for the live web configurator, GitHub stars, CodeQL, and OS platform logos
- Star History chart in READMEs
- `git` preset (project, branch, worktree, stash; changed files and lines, commit) and `tokens` preset (session tokens, cache hit, tokens today and over 7 days)
- Each GitHub release has plugin archives attached (`agy-powerline-plugin-<version>.zip` and `.tar.gz`), for `agy plugin install` where npm or cloning from GitHub is blocked; `docs/install.md` → Install without npm (#123)

### Changed

- Space between rows (`"rowGap"`, `v` in `configure`) works in every layout, not only Pills
- Pills draw meters as small dots (`pips`), with a larger dot as the pace marker, instead of solid colored blocks; `"meterStyle": "cells"` keeps the blocks, and ASCII mode keeps them too
- The setup and customize skills run commands from the plugin's own copy when npx can't reach npm (#123)
- `configure` → Themes shows a theme's palette in two columns with space between the pills
- Presets are named after what they show: Default, Compact, Agent activity, Git focus, Token usage, Quota watch and Everything
- The `workspace` preset is now `agent` (agent state, subagents, title, mode and sandbox; model, context %, artifacts, tightest quota), and `limits` is now `quotas`, in three rows: plan and model, then the 5h and 7d quotas side by side, then third-party and Argon

### Removed

- The preset names `workspace` and `limits`: use `agent` and `quotas`. `preset workspace`, `preset limits` and `init --preset` with either name stop with an error that lists the presets; saved configs keep working

### Fixed

- In the Pills layout, two neighboring widgets of the same color (a quota meter and its reset) are divided by a thin line instead of a solid black arrow or half-circle
- Pill caps and separators are no longer drawn in bold, which some fonts draw wider or shifted
- The flat style (no end caps) no longer paints the space after a pill in that pill's color
- With joins off, a row's pills sit one space apart and only Flex Separators spread them, instead of every gap stretching
- Without color, pills no longer show solid caps and joins as blocks of text color
- ASCII joins (`>`) are drawn in the text color, readable on any pill
- In 256-color mode, colors map to the nearest terminal color (near-black text was navy blue), and widgets whose colors land on the same code get a visible divider

### Security

- Each GitHub release has the npm tarball attached with its signed build attestation; check it with `gh attestation verify` (see `SECURITY.md`) (#117)
- The plugin archives on each release have the same signed build attestation as the tarball (#123)

## [1.3.0] - 2026-10-18

### Added

- `dark-macchiato` theme: Catppuccin Macchiato palette (#33, thanks @yatharth2soni)
- Gradients: `"gradient": "sunset"` (or `npx agy-powerline gradient sunset`) colors each row with one sweep from left to right, from eight presets or your own hex colors, with text kept readable and caution and danger colors kept as they are (#80)
- `exec` widgets can read the session JSON on stdin with `"payload": true` (your email and session IDs are removed first) and keep the colors their command prints with `"colors": true`; `docs/configuration.md` has recipes (#81)
- Git detail widgets, each opt-in: `gitChanges` (lines added and removed), `gitFiles` (staged, modified, untracked and conflicted files), `gitSha` (commit ID), `gitStash` (stash count) and `gitWorktree` (linked worktree name); with `gitFiles` on the bar, the `git` widget's dirty marker also counts uncommitted files (#82)
- `npx agy-powerline export [file]` and `npx agy-powerline import <file>` save and load your config: import shows what changes and previews the bar first, `--merge` changes only the settings in the file, new shell commands need their own confirmation or `--allow-exec`, and the previous config is kept as `statusline.config.json.bak` (#83)
- The README in French (`README.fr.md`) (#51, thanks @dharamdan01)
- Recipe: today's agy tokens from ccusage in the bar, with an `exec` widget (`docs/configuration.md` → Recipes) (#90)
- agy plugin: `agy plugin install https://github.com/wassim-azi/agy-powerline` adds an `agy-powerline-setup` skill that installs the bar from inside agy (`init`, then `doctor`) and an `agy-powerline-customize` skill that changes its theme, preset, layout, caps or gradient on request (#89)
- A first `init` in a terminal asks for a preset, a layout and a theme, with a preview of each; `--preset`, `--layout` and `--theme` answer them for scripted installs and change only those settings in an existing config (#91)
- `tokensToday` and `tokensWeek` widgets: tokens used today and over the last 7 days in all your agy conversations, read from agy's own local data (no network), with `"split"` and an optional `"budget"` that alerts like the context widgets; they need Node 22.13 or newer (#94)
- Meter styles: `"meterStyle": "blocks"` (or `"meter"` on one meter widget, also in `configure`) draws the quota and context meters as `blocks`, `shade`, `line`, `geometric`, `squares`, `braille`, `bars` or `dots` instead of each layout's own; ASCII mode keeps `#` and `-` (#93)
- The `git` widget shows a rebase (with its step, `REBASE 2/5`), `git am`, merge, cherry-pick, revert or bisect in progress, and the branch being rebased instead of a commit ID; `"operation": false` hides it (#92)
- Theme gallery online at https://agy-powerline.com/: every theme rendered by the real statusline code on dark and light terminals, with a color-blindness simulation (#110)
- Web configurator on GitHub Pages (https://agy-powerline.com/configure/): build your bar in the browser with live previews, themes, layouts, widget options, shareable URL links, and config export (#95)

### Changed

- `init` ends with a link to the project page
- The Pages site (https://agy-powerline.com/) shares a header, footer, design tokens, SVG favicon, dark/light/system theme toggle, terminal window frames and 404 page across the theme gallery and web configurator, with a hero section and one-click theme links on the gallery (#114)

### Fixed

- Exec widget intervals are always read in seconds; values of 1000 or more were read as milliseconds (#68, thanks @hiyouwhatsapp).
- The statusline exits quietly when Antigravity closes its output pipe (#45, thanks @dannyward630)
- `init` and `uninstall` keep a `settings.json` symlinked by a dotfile manager (stow, chezmoi, yadm) as a link and write the change into the file it points to; they used to replace the link with a plain file, so the real file never got the change. The same goes for a symlinked `statusline.config.json`
- A second `init` no longer loses your original `settings.json`: the first backup is now kept as `settings.json.agy-powerline.original.bak` and never replaced, next to the latest one
- `configure` describes the `git` widget fully: its list and details panel now mention the ahead/behind counts it shows, not only the branch and uncommitted changes

## [1.2.0] - 2026-10-16

### Added

- `configure` edits a widget's options: Enter on a widget sets its color, label, caution and danger levels, blink, pace marker, reset format, short model name or badge text, with the preview following each change (#29)
- The README in Simplified Chinese (`README.zh-CN.md`) and Japanese (`README.ja.md`), with a language switcher at the top of each README (#34)
- `argonWeekly` and `argonReset` widgets show Gemini 4 Argon's own weekly quota on Google AI Pro and when it resets, whatever model you're using; the `limits` preset gets them as a fourth row, which hides when there's no Argon quota (#38)

### Changed

- `configure` fits your window: it fills the full width instead of stopping at 120 columns, lines descriptions up in a column, splits the width evenly between the list and a details panel from 140 columns (the selected widget drawn on its own with its options, a preset's rows, a theme's colors), scrolls long lists inside their panel in short windows instead of pushing the screen out of view, and redraws when the window is resized; it also gets a fresher look: a header with the GitHub star link and the navigation keys at the right end, the active tab and the selected item as rounded pills, widget icons in the lists, accent-colored panel titles, and details with headings, preset tags and color blocks (#29)
- `configure` is clearer about state: only widgets are numbered (flex spaces and new rows aren't), the preview title says when it shows a theme, preset or layout that isn't applied, the preset matching your widgets is marked `current` and lists its widgets with their icons, and a theme's details include a sample of the editor in that theme (#29)

### Fixed

- The context widgets' token count matches the percentage next to it: it was input plus output tokens only, leaving out cached tokens (e.g. `5.3K/1.0M (11.7%)`), and is now the used share of the window (`123.1K/1.0M (11.7%)`) (#31)
- The tightest quota widget no longer shows Gemini 4 Argon's separate weekly quota (Google AI Pro) while another Gemini model is in use, under a cut-off name like `gemini-argon-wtu-wee`; it shows that quota as `Argon 7d` when Argon is the model in use (#37)

## [1.1.1] - 2026-10-12

### Changed

- The statusline is installed as a single `statusline.js` instead of about 16 files, which cuts agy-powerline's own share of each refresh by about a third on Windows; run `npx agy-powerline init --yes` to switch, and `init` removes the old files (#23)
- The ahead/behind counts are kept per pair of commits, so a branch that is ahead of or behind its upstream no longer starts `git` on every refresh (about 60 ms each on Windows) (#24)

## [1.1.0] - 2026-10-12

### Added

- `tasks` widget: running subagents and background tasks, e.g. `👥 2 subagents, 1 task`, hidden when nothing runs; part of the `full` preset (#14)
- `mode` widget: the approval mode (e.g. `accept-edits`) and the Vim mode, which Antigravity's own status line shows; hidden in the default mode with Vim editing off; part of the `workspace` and `full` presets (#15)
- `title` widget: the conversation's title on one line, cut to 30 columns, hidden until the conversation has one (#16)

### Fixed

- The statusline no longer hangs until Antigravity kills it when Antigravity keeps its input open without sending anything; repeated kills made Antigravity turn the statusline off (#13)

## [1.0.2] - 2026-10-11

### Security

- On macOS and Linux, the config, `exec` cache, problem log and payload dump are now readable by your account only, and saving Antigravity's `settings.json` keeps its permissions. Run `agy-powerline init --yes` after updating to apply this to existing files (#11)

## [1.0.1] - 2026-10-11

### Fixed

- WSL: the install notes and the Windows-Node error now recommend Node.js 20+ installed for your user (for example with nvm) instead of Ubuntu's often too old `/usr/bin/node` (#6)
- The git widget's uncommitted-changes color no longer looks like the caution color in the `light-paper`, `light-sky`, `light-sunset`, `dark-onyx`, `dark-metro` and `colorblind-light` themes (#7)

## [1.0.0] - 2026-10-11

First release of **agy-powerline**, a statusline for Google Antigravity's CLI (`agy`).

### Added

- **The bar**: a local Node script Antigravity runs on every refresh (about 0.1 s, no `npx`). Two layouts from one widget list, **Pills** (powerline capsules, the default) and **Lines** (colored text), showing the same information. It fits the terminal width, and widgets with nothing to show hide themselves.
- **Widgets**: model, agent state and plan; Gemini 5h and 7d quotas as meters with a pace marker, percentages and reset timers; the tightest quota; third-party quotas; context window and tokens; git branch with dirty state and ahead/behind; project, folder, sandbox, artifacts, RAM; custom text and shell commands (`exec`).
- **Look**: 15 themes tested for contrast (dark and light ones built from VS Code's default colors and from the Dracula, One Dark, Tokyo Night and Catppuccin Latte palettes, plus two color-blind safe) and a `custom` theme; four pill shapes (`round`, `angled`, `slanted`, `flat`); optional space between rows; five presets; ASCII mode and 256-color or no-color output for any terminal.
- **Commands**: `init` to install, `configure` for the interactive editor with a live preview, `preset`, `theme`, `layout` and `caps` to switch settings, `doctor` to check the install, `report` for privacy-safe bug reports, `uninstall`, and `render --demo`.
- **Safety and privacy**: no network calls, no telemetry, no runtime dependencies. Antigravity's `settings.json` is backed up and never lost; config is never read from the current directory; text from the payload, git and commands is stripped of terminal escape sequences; `exec` widgets run only from your own config.
- **Platforms**: Windows (cmd and PowerShell), macOS, Linux and WSL with Node.js 20 or newer, tested in CI on Node.js 20, 22 and 24.
