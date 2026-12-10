---
name: agy-powerline-setup
description: Install or update the agy-powerline statusline and wire it into agy's settings. Use when the user asks to set up, install, update, fix or check agy-powerline.
---

# Set up agy-powerline

agy-powerline is a statusline for agy. These steps install it (or update it) and point agy's settings at it. Run each command with your shell tool, one at a time, and show the user what it printed.

## Steps

1. Run `node -v`. If the version is below v20, stop: tell the user to install Node.js 20 or newer from https://nodejs.org, then ask you again.
2. Run `npx -y agy-powerline@latest render --demo` and show the user its first line exactly as printed. Ask them: "Do you see rounded shapes and icons in this line, or boxes, `?` or blanks?" If they see boxes, `?` or blanks, their terminal font has no Nerd Font symbols: add `--ascii` to the `init` command in the next step. Tell them they can switch ASCII mode off later with `i` in `npx agy-powerline`.
   - If npx can't download the package (a network, proxy or registry error such as `ENOTFOUND`, `ETIMEDOUT`, `ECONNREFUSED` or `E403`, not an error printed by agy-powerline), look for `src/index.js` in this plugin's folder: `.gemini/config/plugins/agy-powerline` in the user's home directory. If it's there, run `node <home>/.gemini/config/plugins/agy-powerline/src/index.js render --demo` with the full path written out, and use `node <that path>` wherever these steps say `npx agy-powerline` or `npx -y agy-powerline@latest`. Tell the user this installs the version the plugin came with.
3. Run `npx -y agy-powerline@latest init --yes` (with `--ascii` if the user saw boxes). It installs the statusline in `~/.agy-powerline` and sets `statusLine` in agy's `settings.json`, after backing that file up. `--yes` answers its prompts, which you can't answer interactively.
4. Run `npx agy-powerline doctor` and sum up its result in two or three lines: whether the statusline command ran, and any problem it lists with the fix it suggests.
5. Tell the user to restart agy once (quit and start `agy` again): the bar shows after that restart.
6. Tell the user they can pick widgets, a theme and a layout with the `agy-powerline-customize` skill, or by running `npx agy-powerline` in their own terminal.

## Rules

- Only the user can say whether the shapes look right, and only from the terminal agy runs in: the font of that terminal draws them, and no program can see which glyph it drew. Don't judge from the printed text yourself. If agy runs over SSH or inside another app, it's the terminal the user is looking at that counts.
- Never edit `~/.gemini/antigravity-cli/settings.json` by hand: `init` changes it safely and keeps a backup.
- Never run `npx agy-powerline` without arguments (or `configure`): it's an interactive full-screen editor and would hang your shell tool. Suggest it to the user instead.
- Never pass `--allow-exec` to `npx agy-powerline import` unless the user said yes to the exact commands `import` showed.
- If `init` itself fails, show its error message as printed and don't try to work around it (for example by writing files yourself). `npx agy-powerline doctor` and https://github.com/wassim-azi/agy-powerline/blob/main/docs/troubleshooting.md help with the fix.
