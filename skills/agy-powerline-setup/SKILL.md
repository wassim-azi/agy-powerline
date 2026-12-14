---
name: agy-powerline-setup
description: Install, initialize, or update the agy-powerline statusline and wire it into Antigravity settings. Use when setting up agy-powerline for the first time or upgrading an existing install. Don't use for fixing broken bars or configuration errors (use agy-powerline-troubleshoot), read-only health audits (use agy-powerline-diagnostics), or styling and widget changes (use agy-powerline-customize).
---

# Set up agy-powerline

agy-powerline is a statusline for `agy`. These steps install or update it under `$AGY_POWERLINE_HOME` (default `~/.agy-powerline`, or `%USERPROFILE%\.agy-powerline` on Windows) and wire `statusLine` into Antigravity's settings. Run each command one at a time and show the user what it printed.

## Requirements

- **Node.js 20+** is required for the core statusline, `init`, and `doctor` (Node.js **22.13+** is only needed if you later enable SQLite usage widgets or run `usage` history analytics).
- **WSL:** Ensure `node` resolves to a Linux binary, not `/mnt/c/.../node.exe` (`init` rejects Windows Node on WSL).
- **Windows:** Avoid `& ( ^ , ; =` in the install path (`AGY_POWERLINE_HOME` or `%USERPROFILE%\.agy-powerline`).

## Steps

1. Run `node -v` (and `which node` on macOS/Linux/WSL). If Node is below v20 (or WSL resolves a Windows `.exe`), stop and ask the user to install or switch to Node.js 20+ from https://nodejs.org before continuing.
2. Run `npx -y agy-powerline@latest render --demo` and show its first line as printed. Ask: "Do you see rounded shapes and icons in this line, or boxes, `?`, or blanks?" If they see boxes, `?`, or blanks, add `--ascii` to `init` in Step 4 (they can toggle ASCII mode later with `i` in `npx agy-powerline`).
   - **Offline fallback:** If `npx` fails with a network, proxy, or registry error (`ENOTFOUND`, `ETIMEDOUT`, `ECONNREFUSED`, `E403`), check for `<home>/.gemini/config/plugins/agy-powerline/src/index.js` (`%USERPROFILE%\.gemini\config\plugins\agy-powerline\src\index.js` on Windows). If present, substitute `node <full-path-to-src/index.js>` for `npx -y agy-powerline@latest` in every step and tell the user this installs the bundled plugin version.
3. **Consent check before modifying settings:** Check whether `~/.gemini/antigravity-cli/settings.json` already defines a different `statusLine` command (read only the `statusLine` key; never print unrelated settings or tokens). If a foreign `statusLine` exists, tell the user and ask for confirmation before proceeding, because `--yes` replaces it after saving `.agy-powerline.bak` and `.agy-powerline.original.bak` (and re-enables `statusLine` if `enabled` was `false`).
4. Run `npx -y agy-powerline@latest init --yes` (with `--ascii` if needed). Wait for the output and confirm it completed without errors.
5. Run `npx -y agy-powerline@latest doctor` and summarize whether the statusline spawned cleanly plus any warnings or suggested fixes.
6. Tell the user to restart `agy` once (quit and start `agy` again) for the bar to appear.
7. Point them to `agy-powerline-customize` (or running `npx agy-powerline` directly in their own terminal) to choose themes, presets, or widgets, `agy-powerline-diagnostics` for a full health report, or `agy-powerline-troubleshoot` if anything fails to render.

## Rules

- Only the user can verify Nerd Font glyphs in the terminal where `agy` runs (including over SSH or inside another app); never judge glyph rendering yourself.
- Never edit `~/.gemini/antigravity-cli/settings.json` by hand: `init` updates only `statusLine` safely with backups.
- Never run bare `npx agy-powerline` without arguments or piped stdin: it opens an interactive full-screen TUI and hangs shell tools.
- If `init` fails, report its exact error without bypassing it by writing files manually. Use `agy-powerline-troubleshoot` or https://github.com/wassim-azi/agy-powerline/blob/main/docs/troubleshooting.md.
