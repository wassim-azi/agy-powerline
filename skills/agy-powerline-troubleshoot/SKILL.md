---
name: agy-powerline-troubleshoot
description: Diagnose and fix agy-powerline issues, including a missing or broken bar, invalid statusline.config.json, Node.js or npm errors, missing Nerd Font glyphs, and Windows, macOS, Linux, or WSL platform problems. Use when the user reports agy-powerline stopped working, is not showing, renders boxes, or has configuration or compatibility errors.
---

# Troubleshoot agy-powerline

Diagnose and resolve `agy-powerline` problems step by step using read-only checks first, then safe, user-approved fixes. Run each command with your shell tool and show the user the relevant output.

If `npx` cannot download the package (a network, proxy, or registry error such as `ENOTFOUND`, `ETIMEDOUT`, `ECONNREFUSED`, or `E403`), substitute `node <home>/.gemini/config/plugins/agy-powerline/src/index.js` for `npx agy-powerline` (with the user's home directory written out), when that file exists.

## 1. Triage first (read-only)

1. Run `node -v` and `npx agy-powerline doctor`.
   - `doctor` checks the platform (including WSL), Node.js binary and `launcher node`, `$TERM`/`$COLORTERM`/color depth, glyph rendering, `~/.agy-powerline` (or `$AGY_POWERLINE_HOME`), `statusline.config.json`, `~/.gemini/antigravity-cli/settings.json`, `statusline.js`, `AGY_POWERLINE_DISABLE`, problem log entries, and runs a live `spawn` test.
2. If the problem log has entries or the user is seeing runtime errors, run `npx agy-powerline report` to inspect the privacy-safe problem log (`agy-powerline.log`).
3. If `doctor` fails or the bar looks wrong, run `npx agy-powerline render --demo` to separate rendering/terminal issues from `agy` integration issues.

## 2. Diagnose by symptom

### Statusline not appearing or stopped working

- **`AGY_POWERLINE_DISABLE` is set**: `doctor` notes this when `1`, `true`, or `yes` is exported in the shell. Tell the user to unset it (`unset AGY_POWERLINE_DISABLE` in bash/zsh, or `Remove-Item Env:AGY_POWERLINE_DISABLE` in PowerShell). To test whether a visual glitch comes from `agy` itself rather than the bar, have them run `AGY_POWERLINE_DISABLE=1 agy` once.
- **`statusLine.enabled` is `false` in `settings.json`**: `doctor` flags this as a failure. With user consent, run `npx agy-powerline init --yes` (which re-enables it safely after backing up `settings.json`), or tell the user to run `/statusline enable` inside `agy`.
- **`⚠ Statusline disabled after 30 consecutive failures.` inside `agy`**: Antigravity throttles refreshes to at most once every 300 ms, stops runs exceeding 5 seconds, and disables the bar for the session after 30 consecutive failures. Use `npx agy-powerline doctor` to inspect the failing `spawn` error, missing Node, or slow `exec` widget timeout, fix the root cause, and tell the user to run `/statusline enable` inside `agy`.
- **Missing `statusline.js`, missing `statusLine.command`, or stale scripts**: If `doctor` reports missing files or a version mismatch with `install.json`, ask the user before running `npx agy-powerline init --yes` (or delegate to `agy-powerline-setup`), then tell them to restart `agy` once.
- **Widgets show in `render --demo` but not in `agy`**: `render --demo` uses sample data. Widgets like `sandbox`, `artifacts`, `tasks`, `queue`, `title`, and `sessionTime` hide when inactive or unavailable. `tokensToday`/`costToday` (and `Week`/`Cycle`/`Month`) stay hidden until Node.js 22.13+ is used and initial conversation caching finishes. `thirdPartyFiveHour` (`3P 5h`) hides when `agy` marks `quota["3p-5h"].disabled: true` unless `"showDisabled": true` is set on the widget or `"zeroFiveHourWhenWeeklyEmpty": true` is enabled globally.

### Invalid or corrupted configuration

- **`statusline.config.json is not valid JSON`**: While invalid, the bar falls back to defaults and `export`, `import`, `theme`, `preset`, `layout`, `caps`, `gradient`, and the editor refuse to overwrite it so user widgets are preserved.
  1. Show the exact syntax error line/column from `doctor`.
  2. Ask the user for consent before reading or modifying `~/.agy-powerline/statusline.config.json` (or `$AGY_POWERLINE_HOME/statusline.config.json`).
  3. **Back up the file first** (e.g., copy to `statusline.config.json.bak` or preserve a dated copy) before editing any fix (common causes: trailing commas, comments, unquoted keys). If a previous valid backup `statusline.config.json.bak` exists from `import`, you can offer `npx agy-powerline import ~/.agy-powerline/statusline.config.json.bak --yes` (never pass `--allow-exec` unless the user approves every `exec` command shown).
  4. Verify with `npx agy-powerline doctor` and `npx agy-powerline render --demo`.
- **Non-fatal config warnings in `doctor`**: Explain any reported invalid `budgetMode` (must be `used` or `remaining`), `showAbove`/`showBelow` outside `0`–`100`, invalid `overage` or `pricing` entries (e.g., unsupported `threshold`), invalid `compactionLimit` (must be integer `1024`–`100000000` below context window), low-contrast `warnColor`/`critColor` pairs (`< 3:1`), or unsupported `language`.
- **Corrupted `~/.gemini/antigravity-cli/settings.json`**: `init` refuses to edit `settings.json` if it contains comments, trailing commas, or invalid JSON. Never edit it blindly—show the error and ask the user to fix the JSON syntax (or confirm a backed-up repair), then re-run `npx agy-powerline init --yes`.

### Node.js and npm / `npx` installation problems

- **Node.js older than v20**: Core `agy-powerline` requires Node.js 20+ (and `node:sqlite` usage widgets/`usage` command require Node.js 22.13+). Tell the user to upgrade Node.js first.
- **Bar broke after upgrading or removing Node (`nvm`, `fnm`, `volta`, Homebrew, reinstall)**: `statusline.sh` / `statusline.cmd` tries the saved Node first and falls back to `PATH`. If `agy`'s `PATH` has no Node, or an older install invoked Node directly without a launcher, `doctor` reports `launcher node` missing or direct Node invocation. Run `npx agy-powerline init --yes` using the user's current Node 20+ and ask them to restart `agy`.
- **`'agy' is not recognized` or `agy: command not found`**: `agy` is missing from `PATH`. Tell the user to check `where.exe agy` (Windows) or `which agy` (macOS/Linux/WSL); on Windows, `& "$env:LOCALAPPDATA\agy\bin\agy.exe" install` restores `PATH`.
- **`npx` registry/cache errors or `unknown command`**: Run `npx -y agy-powerline@latest doctor` to avoid a stale `npx` cache, or use the offline plugin `src/index.js` path if npm is unreachable.

### Missing Nerd Font glyphs and terminal compatibility

- **Boxes, `?`, or missing rounded caps/icons**: Show `npx agy-powerline render --demo` output and ask the user what they see in the terminal where `agy` runs (do not judge glyph rendering from text output).
  - **Option A**: Install and select a Nerd Font (e.g., JetBrains Mono, Fira Code, or Cascadia Code Nerd Font) in Windows Terminal, VS Code (`terminal.integrated.fontFamily`), macOS Terminal/iTerm2, or GNOME Terminal.
  - **Option B**: Enable ASCII mode (`npx agy-powerline init --yes --ascii`, `"ascii": true` in config, or `AGY_POWERLINE_ASCII=1`), or switch to `npx agy-powerline caps flat` or `npx agy-powerline layout lines` / `classic` (see `agy-powerline-customize`).
- **Missing or misaligned emojis**: Suggest turning off `"emojis": false` or enabling `"minimalist": true` in Settings (`i` in `npx agy-powerline` in their own terminal).
- **Missing or wrong colors**: Check `$TERM`, `$COLORTERM`, `NO_COLOR`, `AGY_POWERLINE_COLOR`, and config `"color"` (`auto`, `truecolor`, `256`, `none`). Test with `npx agy-powerline render --demo --color truecolor`.

### Platform-specific issues

- **Windows**:
  - Antigravity executes `statusline.cmd` via `cmd /c`. `statusLine.command` in `settings.json` must have **no quotes** around the `.cmd` path.
  - Paths containing `&`, `(`, `^`, `,`, `;`, or `=` break `cmd /c` (`doctor` flags this). Tell the user to set `AGY_POWERLINE_HOME` permanently to a clean path (e.g., `setx AGY_POWERLINE_HOME C:\agy-powerline`), open a new terminal, and run `npx agy-powerline init --yes`.
  - Check `doctor` `spawn` timing if refreshes approach Antigravity's 5-second timeout (often due to slow `exec` widgets).
- **WSL**:
  - **Windows Node on WSL** (`/mnt/c/.../node.exe`): `init` and `doctor` reject Windows Node inside WSL. Tell the user to install Linux Node.js 20+ inside WSL (e.g., via `nvm`, avoiding older distro `apt` Node 18), verify `which node` does not point under `/mnt/`, and re-run `npx agy-powerline init --yes`.
  - **Fonts on WSL**: Nerd Fonts must be installed on Windows and selected in Windows Terminal / VS Code, not inside Linux.
- **macOS**:
  - Homebrew `Cellar` paths break after `brew upgrade node` on older installs; re-running `npx agy-powerline init --yes` saves the stable `/opt/homebrew/opt/node/bin/node` (or `/usr/local/...`) link.
  - If `agy plugin install <url>` fails with `unsupported extension format` on older `agy`, tell the user to run `agy update` or install from a local clone.
- **Linux**:
  - If `sessionTime` stays hidden, some Linux filesystems do not provide file creation time (`birthtimeMs`), so `sessionTime` hides rather than guessing.

### Antigravity compatibility & payload debugging

- Check `agy --version` and `agy changelog` (agy-powerline targets `agy` 1.5.28; live quotas via `agy usage --json` require `agy` 1.5.22+).
- To debug missing/unexpected bar fields from `agy`, instruct the user to run `AGY_POWERLINE_DEBUG=1 agy` for one refresh (which writes a sanitized `~/.agy-powerline/last-payload.json` without `email`, `session_id`, `conversation_id`, or real paths/branch names), unset `AGY_POWERLINE_DEBUG`, and replay locally: `cat ~/.agy-powerline/last-payload.json | npx agy-powerline render`.
- For upstream bug reports, generate a privacy-safe report with `npx agy-powerline report -o report.md` (with user consent).

## 3. Verify the fix

1. Re-run `npx agy-powerline doctor` and confirm `ok` (exit code 0) with a healthy `spawn` line.
2. Re-run `npx agy-powerline render --demo` to confirm expected output.
3. Remind the user to restart `agy` once if `settings.json`, scripts, or Node paths changed (or run `/statusline enable` inside `agy` if it had stopped after 30 failures).

## Rules

- Never expose conversation contents, credentials, tokens, emails, session IDs, or private environment variables.
- Never edit `~/.gemini/antigravity-cli/settings.json` by hand: use `npx agy-powerline init --yes` after user confirmation.
- Never modify `statusline.config.json` or overwrite user files without explicit consent, and always create a backup before editing.
- Ask for explicit confirmation before running `npx agy-powerline uninstall`, `npx agy-powerline uninstall --delete`, or `npx agy-powerline report --clear`.
- Never run bare `npx agy-powerline` without arguments: it launches an interactive TUI and will hang your shell tool.
- Never pass `--allow-exec` to `npx agy-powerline import` unless the user explicitly approves the exact commands printed.
