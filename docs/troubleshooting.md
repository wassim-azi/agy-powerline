# Troubleshooting

- [Run `doctor` first](#run-doctor-first)
- [Common problems](#common-problems)
- [Reporting a bug](#reporting-a-bug)
- [Capturing the payload](#capturing-the-payload)

## Run `doctor` first

```bash
npx agy-powerline doctor
```

It checks the install without changing anything. It prints the platform (with WSL marker), Node binary, install dir, config path, settings path, the configured `statusLine.command`, the Node the launcher starts (`launcher node`), `$TERM` / `$COLORTERM` and color depth, and runs a glyph test (`  󰊤 ⚡ 💻 🌿 ⏳ 💾`).

It then reports: `AGY_POWERLINE_DISABLE` set in the terminal (as a note; the live check runs without it), Windows Node on WSL, a launcher that finds no Node, a saved Node that is gone (as a warning, when the launcher uses one from `PATH` instead), stale installed scripts (fix: `npx agy-powerline init --yes`), missing `statusline.js`, command mismatch vs the current install, missing `statusLine.command`, `statusLine.enabled` set to `false`, and (on Windows) an install folder whose name breaks the launch command. As warnings that don't fail the check, it lists settings the bar can't use and leaves out (unknown widgets and settings, a `budgetMode` other than `used` or `remaining`, `showAbove` / `showBelow` outside 0–100, an unknown `bucket`), invalid `overage` values, and invalid `pricing` entries. Finally it runs the configured command with sample JSON and shows the first output line plus timing.

## Common problems

- **`'agy' is not recognized as an internal or external command` (Windows) or `agy: command not found`:** Google Antigravity CLI (`agy`) is either not installed yet or its folder is not on your shell's `PATH`. Open a fresh terminal after installing `agy` and check `where.exe agy` on Windows (or `which agy` on macOS, Linux and WSL). If **`npx` / `node`** isn't found or the bar itself stops after a Node upgrade, see the Node entry below and run `npx agy-powerline doctor`.
- **Broken glyphs (boxes or question marks):** your terminal font has no Nerd Font glyphs. Install a [Nerd Font](https://www.nerdfonts.com/), or turn on **ASCII mode** in the Settings tab (`i`) in the editor (`npx agy-powerline`). See [Terminals](configuration.md#terminals-ascii-mode-colors-narrow-windows).
- **The bar has no colors, or the colors look wrong:** check `echo "$NO_COLOR" "$COLORTERM" "$TERM"` (PowerShell: `$env:NO_COLOR; $env:COLORTERM; $env:TERM`). Unset `NO_COLOR`; or export `AGY_POWERLINE_COLOR=truecolor` (or `256`); or set `"color": "truecolor"` (or `"256"`) in your config — inside `tmux`, setting `COLORTERM=truecolor` in the shell `agy` starts from usually fixes it. See [Terminals](configuration.md#terminals-ascii-mode-colors-narrow-windows) for the full order of precedence.
- **The bar disappeared after you upgraded or removed Node** (nvm, fnm, Volta, Homebrew, a reinstall...): the launcher starts the Node that `init` ran with and, once that one is gone, the first `node` in your `PATH`. The bar stays empty only when agy's `PATH` holds no Node at all, or when an install made before the launcher still runs Node directly (`doctor` says so). Run `npx agy-powerline` once to save the Node you use now, then restart `agy`. `doctor` shows the Node the launcher uses under `launcher node`. See [What `init` does](install.md#what-init-does).
- **Is it agy or the bar?** Start agy with `AGY_POWERLINE_DISABLE=1 agy` (PowerShell: `$env:AGY_POWERLINE_DISABLE = "1"; agy`). If the glitch stays with the bar switched off, it comes from agy. See [Hide the bar for one session](configuration.md#hide-the-bar-for-one-session).
- **The bar doesn't change after an update:** run `npx agy-powerline init --yes`, then restart `agy`. See [Upgrading](install.md#upgrading).
- **`[agy-powerline: invalid statusline.config.json, showing defaults]`:** your config has a JSON error (often a trailing comma). The bar uses the defaults until you fix or delete the file; `doctor` prints the exact error. The interactive editor (`npx agy-powerline`), `import` and the `theme`/`gradient`/`layout`/`preset`/`caps` commands refuse to save until then, and `export` refuses to export the defaults in its place, so your widgets are never overwritten.
- **`init` refuses to edit `settings.json`:** the file isn't plain JSON (comments, trailing commas). Fix it, or add the `statusLine` entry by hand: see [Setting it up by hand](install.md#setting-it-up-by-hand).
- **Windows: the bar doesn't start:** the install folder path may contain `&`, `(`, `^`, `,`, `;` or `=`. See [What `init` does](install.md#what-init-does).
- **`⚠ Statusline disabled after 30 consecutive failures.` inside `agy`:** Antigravity throttles status line refreshes to at most once every 300 ms, stops any run that takes longer than 5 seconds, and disables the custom bar for the rest of the session after 30 failed runs in a row. Run `npx agy-powerline doctor` to inspect the failure (and fix any broken Node path or slow `exec` command), then run `/statusline enable` inside `agy`.
- **The token or cost widgets don't show, or `npx agy-powerline usage` says it needs Node.js 22.13+:** they read agy's conversation databases with Node's built-in `node:sqlite`, which needs Node.js 22.13 or newer; on older Node they stay hidden and `doctor` says so. Right after install they also stay hidden until every conversation has been read once, rather than show a total that is too low. A conversation agy is still writing can be skipped for one read; `npx agy-powerline usage --refresh` reads them all again. See [Track your Antigravity token usage and cost](guides/antigravity-usage-and-cost.md).
- **The demo shows widgets your live bar doesn't:** `render --demo` uses sample data. Widgets like `sandbox`, `artifacts` and `tasks` stay hidden in a real session until there is a sandbox, an artifact or something running in the background.
- **`3P 5h` (`thirdPartyFiveHour`) shows in previews/demo but not in `agy`:** Antigravity sends `quota["3p-5h"].disabled: true` when that bucket isn't active (commonly when `3p-weekly` is at `0%`), which you can confirm with `AGY_POWERLINE_DEBUG=1`. Turn on **Show disabled** (`"showDisabled": true`) on `thirdPartyFiveHour` to show the raw payload value, or turn on **Zero 5h when 7d is 0%** (`"zeroFiveHourWhenWeeklyEmpty": true`) in Settings (`i`) to show `0.0% rem` whenever the matching 7-day quota is at `0%`.

## Reporting a bug

agy-powerline keeps a small **problem log** on your machine, `~/.agy-powerline/agy-powerline.log`, so a bug report can say what actually went wrong. Nothing is ever sent anywhere: the file only leaves your computer if you attach it yourself.

```bash
npx agy-powerline report              # print the report
npx agy-powerline report -o report.md # or write it to a file to attach
```

Read it first: it's plain text, and everything it contains is listed below. Then paste it into a [GitHub issue](https://github.com/wassim-azi/agy-powerline/issues) or attach the file.

**What the report contains**

- **Problems** agy-powerline ran into: crashes, a broken config, an unreadable payload, a payload that didn't arrive within a second, slow refreshes (over 750 ms, with the widget ids that were on), `exec` timeouts, and `git` timeouts. Each one is listed once with a count, the error type, the lines of agy-powerline's own code involved, and the agy-powerline, Node and Antigravity version numbers.
- **Your system**: OS and version, CPU model and thread count, total and used memory, free disk space on the install drive, load average, terminal type and color support, the shell's name, and whether Node has full locale data.
- **Your setup**: whether the installed scripts match the CLI, whether Antigravity points at this install, whether the config is valid, the layout, theme, powerline style, on/off options, and the list of widget ids.

**What it never contains**: your name, username or hostname; any file or folder path; your email, session or conversation IDs, model text or token counts from Antigravity; branch names, working directories or remote URLs; `exec` commands or their output; custom text or labels; IP or network details; your time zone or locale. Error messages are cleaned of anything that looks like a path, email, URL, IP address or token before they are written, and JSON errors keep only the line and column.

The log keeps at most 200 entries (256 KB). Repeats of the same problem are counted at most once a minute. `npx agy-powerline report --clear` empties it, and `uninstall --delete` removes it.

**Turning it off**: set `"log": false` in `statusline.config.json`, or `AGY_POWERLINE_LOG=0` in your environment (this works even when the config file itself is broken).

`npx agy-powerline doctor --markdown` prints a shorter diagnostics table; it shows your home folder as `~`.

## Capturing the payload

To capture the JSON Antigravity sends to the statusline, set `AGY_POWERLINE_DEBUG=1`:

```bash
# Windows PowerShell:
$env:AGY_POWERLINE_DEBUG="1"

# macOS / Linux:
export AGY_POWERLINE_DEBUG=1
```

The next time Antigravity refreshes the bar, the payload is saved to `~/.agy-powerline/last-payload.json`, replacing the previous one on every refresh (unset the variable when you're done). `render --dump-payload <file>` or `AGY_POWERLINE_DUMP_PAYLOAD=<file>` save it elsewhere; a relative `AGY_POWERLINE_DUMP_PAYLOAD` file goes in the install folder, never in your project.

The file is safe to attach to an issue: it keeps only the fields the bar uses (model, quotas, tokens, context, agent state, counters, versions). Your email and session and conversation IDs are never written, paths become placeholders like `/home/user/project`, the branch name and conversation title become width-preserving placeholders, and anything Antigravity adds in the future is left out until agy-powerline uses it. Replay it locally with:

```bash
cat ~/.agy-powerline/last-payload.json | npx agy-powerline render
```
