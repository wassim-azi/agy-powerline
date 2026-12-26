---
name: agy-powerline-diagnostics
description: Run a read-only health check of the agy-powerline installation, covering Node.js compatibility, install paths and required files, config validation, Antigravity settings integration, launcher execution, environment checks, and a diagnostic report. Use when asked to check an installation, run a health check, or prepare a diagnostic report. Don't use to apply fixes (use agy-powerline-troubleshoot), install or upgrade (use agy-powerline-setup), or inspect token/quota numbers (use agy-powerline-usage or agy-powerline-quota).
---

# Run an agy-powerline health check

Perform a structured, read-only health check of the `agy-powerline` installation and produce an actionable diagnostic report. Run each command with your shell tool without modifying user files unless the user explicitly asks to apply a fix.

**Offline fallback:** If `npx` fails with a network, proxy, or registry error (`ENOTFOUND`, `ETIMEDOUT`, `ECONNREFUSED`, or `E403`), substitute `node <home>/.gemini/config/plugins/agy-powerline/src/index.js` (`%USERPROFILE%\.gemini\config\plugins\agy-powerline\src\index.js` on Windows) for `npx agy-powerline`, with the home directory written out, when that file exists.

## 1. Collect diagnostic signals (read-only)

1. **Node.js & CLI environment**:
   - Run `node -v` (and `which node` on macOS/Linux/WSL) plus `agy --version` (if `agy` is on `PATH`; do not fail the report if `agy` is absent, just note it).
2. **Primary installation & launcher check**:
   - Run `npx agy-powerline doctor`. (`doctor` exits `0` when healthy or warnings-only, and exits `1` on fatal issues.)
   - Use `npx agy-powerline doctor --markdown` if the user asks for a shareable Markdown summary table (it replaces the home folder with `~` and masks `user@host`).
3. **Privacy-safe system, config & problem log report**:
   - Run `npx agy-powerline report` to inspect system details, config summary, and any entries in `$AGY_POWERLINE_HOME/agy-powerline.log` (default `~/.agy-powerline/agy-powerline.log`, or `%USERPROFILE%\.agy-powerline\agy-powerline.log` on Windows).
   - `report` omits usernames, hostnames, paths, emails, session/conversation IDs, branch names, and `exec` commands.
4. **Verify required files & permissions (non-destructive)**:
   - Check the install directory reported by `doctor` (`~/.agy-powerline`, `%USERPROFILE%\.agy-powerline`, or `$AGY_POWERLINE_HOME`) for:
     - `statusline.js` (single-file runtime bundle)
     - `statusline.sh` (macOS/Linux executable launcher) or `statusline.cmd` (Windows launcher)
     - `install.json` (version, saved Node path, platform, timestamp)
     - `statusline.config.json` (statusline configuration)
   - Rely on `doctor` output for `~/.gemini/antigravity-cli/settings.json` status and `statusLine` integration—do not inspect or print raw `settings.json`, `statusline.config.json`, `.usage-cache.json`, or `last-payload.json` contents.
   - On macOS/Linux/WSL, check permissions via directory listing (`ls -la` on `~/.agy-powerline` or `$AGY_POWERLINE_HOME`) to verify `statusline.sh` is executable (`+x`) and private files (`statusline.config.json`, `agy-powerline.log`, caches) are owner-only (`0600`) without printing file contents.

## 2. Evaluate health across all areas

Summarize every check clearly with **PASS**, **WARN**, or **FAIL**:

1. **Node.js compatibility**:
   - **PASS**: Node.js `v22.13+` (supports both core bar and `node:sqlite` usage widgets/`usage` command).
   - **WARN**: Node.js `v20.0`–`v22.12` (core bar works; `tokensToday`/`Week`/`Cycle`/`Month`, `costToday`/`Week`/`Cycle`/`Month`, and `agy-powerline usage` conversation history remain unavailable).
   - **FAIL**: Node.js `< 20`, missing `launcher node`, or Windows Node (`/mnt/c/...`) running inside WSL.
2. **Installation paths & required files**:
   - Verify install dir exists, `statusline.js` and OS launcher (`statusline.sh` / `statusline.cmd`) exist, `install.json` version matches the CLI version, and (on Windows) the install path has no `cmd /c`-breaking characters (`&`, `(`, `^`, `,`, `;`, `=`).
3. **Configuration validation**:
   - `statusline.config.json` parses as valid JSON (invalid JSON is a fatal `doctor` failure).
   - Check `doctor` warnings for dropped/unknown settings or widget IDs, invalid `budgetMode`, `forecast`, `fixedWidth`, `full` or `bucket`, out-of-range `showAbove`/`showBelow`, invalid `color`, `textColor`, `warnColor` or `critColor`, invalid `overage` or `pricing` overrides, invalid `compactionLimit` (`1024`–`100000000`), low-contrast `warnColor`/`critColor` pairs, or unsupported `language`.
4. **Antigravity settings integration**:
   - `settings.json` has `statusLine.command` matching the installed launcher (or with render overrides `--preset`, `--layout`, `--theme`, `--caps`, `--gradient`, `--language`; note `init` preserves the first five), and `statusLine.enabled` is not `false`.
5. **Runtime & launcher execution**:
   - `doctor` `spawn` check succeeded with exit code `0`, non-empty output, and low latency (well under Antigravity's 5-second timeout).
   - `AGY_POWERLINE_DISABLE` is unset in the active shell.
   - Problem log (`agy-powerline.log`) has 0 entries (or note any recorded error codes/counts from `report`).
6. **Environment & permissions**:
   - Check `$TERM`, `$COLORTERM`, color depth (`truecolor`, `256`, `none`), glyph test line, and launcher/file permissions.

## 3. Deliver the diagnostic report & recommendations

Present:

1. **Overall Status**: Healthy (`ok`), Healthy with Warnings (`WARN`), or Action Required (`FAIL` / exit code `1`).
2. **Check Matrix**: Concise results for Node.js, Files & Paths, Config, Antigravity Settings, Launcher Spawn, Terminal/Env, and Problem Log.
3. **Actionable Recommendations**: Exact, minimal next steps for any **WARN** or **FAIL** item:
   - Missing/stale scripts, disabled `statusLine`, or outdated `launcher node`: refer to `agy-powerline-setup` or ask before running `npx agy-powerline init --yes`.
   - Broken config, Windows/WSL path/Node errors, or glyph/font issues: refer to `agy-powerline-troubleshoot`.
   - Sharing an upstream bug report: offer `npx agy-powerline report -o report.md` (with user consent).
   - Clearing an old problem log after fixes: ask before running `npx agy-powerline report --clear`.

## Rules

- Keep diagnostics read-only: never modify `statusline.config.json`, `settings.json`, or install files without explicit user consent.
- Never print raw contents of `statusline.config.json`, `settings.json`, `.usage-cache.json`, or `last-payload.json`, and never expose conversation contents, credentials, tokens, emails, session IDs, raw `exec` commands, or private environment variables.
- Never edit `~/.gemini/antigravity-cli/settings.json` by hand.
- Ask for explicit confirmation before running `npx agy-powerline init --yes`, `npx agy-powerline report --clear`, `npx agy-powerline uninstall`, or writing report files (`-o`).
- Never run bare `npx agy-powerline` without arguments: it launches an interactive TUI and will hang your shell tool.
