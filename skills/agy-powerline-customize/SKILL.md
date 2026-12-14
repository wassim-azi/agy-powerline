---
name: agy-powerline-customize
description: Customize how the agy-powerline statusline looks using theme, preset, layout, caps, gradient, export, and import commands. Use when changing colors, widgets, layouts, pill caps, gradients, or sharing/importing configs. Don't use for first-time setup or upgrades (use agy-powerline-setup), diagnosing errors (use agy-powerline-troubleshoot), token/cost analytics (use agy-powerline-usage), or live quota forecasts (use agy-powerline-quota).
---

# Customize agy-powerline

Each apply command updates `$AGY_POWERLINE_HOME/statusline.config.json` (default `~/.agy-powerline/statusline.config.json`, or `%USERPROFILE%\.agy-powerline\statusline.config.json` on Windows) and prints a preview. `agy` picks up changes on its next refresh without a restart.

Always list options first, ask the user before overwriting custom settings (for example, `preset` replaces the widget list, and `import` replaces or merges the config), then apply and show the preview.

- **Node.js compatibility:** Styling commands and the statusline require **Node.js 20+**. Usage widgets (`tokensToday`/`Week`/`Cycle`/`Month`, `costToday`/`Week`/`Cycle`/`Month`) additionally require **Node.js 22.13+** (`node:sqlite`).
- **Offline fallback:** If `npx` fails with a network, proxy, or registry error (`ENOTFOUND`, `ETIMEDOUT`, `ECONNREFUSED`, `E403`), substitute `node <home>/.gemini/config/plugins/agy-powerline/src/index.js` (`%USERPROFILE%\.gemini\config\plugins\agy-powerline\src\index.js` on Windows) when present.

| User request                                           | List / Preview first                      | Apply after confirmation                        |
| ------------------------------------------------------ | ----------------------------------------- | ----------------------------------------------- |
| Another look or colors ("make it light", "dark theme") | `npx agy-powerline theme --list`          | `npx agy-powerline theme <id>`                  |
| Other widgets ("only one line", "show all quotas")     | `npx agy-powerline preset --list`         | `npx agy-powerline preset <id>`                 |
| Plain text instead of pills, or vice versa             | `npx agy-powerline layout --list`         | `npx agy-powerline layout <id>`                 |
| Rounder, sharper, or flat pill ends                    | `npx agy-powerline caps --list`           | `npx agy-powerline caps <style>`                |
| Row gradient ("add a gradient")                        | `npx agy-powerline gradient --list`       | `npx agy-powerline gradient <name>`             |
| Back up or share the config                            | `npx agy-powerline export`                | `npx agy-powerline export <file>` or `--link`   |
| Load a config from a file or share link                | `npx agy-powerline import "<file\|link>"` | `npx agy-powerline import "<file\|link>" --yes` |

## Notes

- `theme` also accepts `dark`, `light`, and `colorblind`. `gradient off` removes a gradient.
- `preset` replaces the widget list while keeping `theme` and `layout`. Recommend backing up first with `npx agy-powerline export <file>` if the user has custom widget tweaks.
- `export --link` creates a `https://agy-powerline.com/configure/#...` share link locally; review stderr for any `exec` command or `clock.timeZone` warnings before sharing.
- `import` accepts a JSON file, a `https://agy-powerline.com/configure/#...` URL, or a `#...` fragment (always quote URLs/fragments in the shell) and decodes links locally without network requests. Always run `import "<file|link>"` **without** `--yes` first: when non-interactive, it prints the config diff, dropped settings, and any `exec` commands and exits without changing files. Only pass `--yes` after user confirmation (and `--merge` if merging into the current config). `import` saves `statusline.config.json.bak` before writing.
- For individual widget colors, thresholds, or fine-grained bar editing, suggest running `npx agy-powerline` in the user's own terminal or see https://agy-powerline.com/docs/configuration/.
- **Related skills:** Use `agy-powerline-usage` for historical token/cost analytics (see https://agy-powerline.com/guides/antigravity-usage-and-cost/ for `cost*`/`tokens*` widget budgets), `agy-powerline-quota` for quota widgets/forecasts, and `agy-powerline-troubleshoot` if changes don't render.

## Rules

- Never edit `~/.gemini/antigravity-cli/settings.json` by hand.
- Never run bare `npx agy-powerline` without arguments: it opens an interactive TUI and hangs shell tools.
- Never pass `--allow-exec` to `npx agy-powerline import` unless the user explicitly approves the exact shell commands printed by the preview, because `exec` widgets run on every bar refresh.
