# Narrow terminals and split panes

agy-powerline never renders past the width Antigravity CLI (`agy`) reports in `terminal_width`. In a split pane or small terminal window, the default `"overflow": "fit"` setting shrinks meters, drops labels and icons, shortens the model name, and hides lower-priority widgets so every row stays on one line. You can also wrap rows, compact labels and pills, or shorten long paths and branches yourself.

- [How `fit` shrinks a row](#how-fit-shrinks-a-row)
- [Real output at 80, 60 and 40 columns](#real-output-at-80-60-and-40-columns)
- [Wrap onto extra rows instead](#wrap-onto-extra-rows-instead)
- [Save columns without dropping widgets](#save-columns-without-dropping-widgets)
- [Shorten paths and branches and keep links](#shorten-paths-and-branches-and-keep-links)
- [Which widgets hide first](#which-widgets-hide-first)
- [Questions](#questions)

## How `fit` shrinks a row

With the default `"overflow": "fit"`, agy-powerline keeps each configured row within `terminal_width` by applying these steps in order until the line fits:

1. Shorten quota meters (from 25 dots down to 12 in Lines and Classic).
2. Drop icons and labels, keeping only the values.
3. Shorten the model name (for example `4 Hydrogen·High`), a full `sessionId` (back to 8 columns), and the other Lines meters.
4. Hide widgets one by one, following `DROP_ORDER`.
5. As a last resort, cut the remaining text with `…`.

Widths account for wide emojis and East Asian characters as two columns. On wide monitors, you can also cap the bar at a fixed width with `"maxWidth": 120` in `statusline.config.json`.

## Real output at 80, 60 and 40 columns

These renders come from agy-powerline's default Pills layout with the built-in sample session, shown here without colors and pill caps. At 80 columns the icons and labels go, but every widget stays. At 60 columns the model name is shorter, and the Git branch and both reset timers are hidden. At 40 columns only the model name and the 5-hour quota remain.

80 columns:

```text
 Gemini 4 Hydrogen (High)     •••••••••••• 149.3K/1.0M (14.2%)     ● main
 •••••●•••••• 72.0% rem │ 2hr 47m           •••••••••●•• 21.0% rem │ 1d 17h
```

60 columns:

```text
 4 Hydrogen·High       •••••••••••• 149.3K/1.0M (14.2%)
 •••••●•••••• 72.0% rem          •••••••••●•• 21.0% rem
```

40 columns:

```text
 4 Hydrogen·High
 •••••●•••••• 72.0% rem
```

## Wrap onto extra rows instead

Set `"overflow": "wrap"` when you prefer to keep every widget and its full label visible even in a narrow pane. Overflowing widgets move onto continuation lines instead of being stripped or hidden; only a single widget wider than the entire terminal is cut with `…`.

```json
{
  "overflow": "wrap"
}
```

The same 60-column session with `"overflow": "wrap"` keeps the icons, labels, Git branch and both reset timers across four rows:

```text
 🤖 Gemini 4 Hydrogen (High)
 💾 •••••••••••• 149.3K/1.0M (14.2%)          🌿 ● main
 ⏳ •••••●•••••• 72.0% rem │ 🔄 Reset: 2hr 47m
 📅 •••••••••●•• 21.0% rem │ 🔄 Reset: 1d 17h
```

You can also cycle **Row overflow** (`fit`, `wrap`) in the Settings tab (`i`) of `npx agy-powerline`.

## Save columns without dropping widgets

`compactLabels` and `tightPills` trim padding characters so more widgets fit before `fit` starts hiding anything. `compactLabels` replaces the colon after a label with a space (`5h 72.0% rem` instead of `5h: 72.0% rem`). `tightPills` removes the one-space padding at each end of a pill, saving two columns per widget in Pills only (Lines and Classic have no pill padding).

```json
{
  "$schema": "https://agy-powerline.com/schema/v1.json",
  "compactLabels": true,
  "tightPills": true,
  "widgets": [
    { "id": "model", "short": true },
    { "id": "cwd", "fish": true, "depth": 2 },
    { "id": "git", "fish": true, "maxWidth": 20 },
    { "id": "lineBreak" },
    { "id": "quota" },
    { "id": "context" }
  ]
}
```

[Open in configurator](https://agy-powerline.com/configure/#eyJhZ3lQb3dlcmxpbmUiOnsidmVyc2lvbiI6IjMuMS4yIn0sImNvbXBhY3RMYWJlbHMiOnRydWUsInRpZ2h0UGlsbHMiOnRydWUsIndpZGdldHMiOlt7ImlkIjoibW9kZWwiLCJzaG9ydCI6dHJ1ZX0seyJpZCI6ImN3ZCIsImZpc2giOnRydWUsImRlcHRoIjoyfSx7ImlkIjoiZ2l0IiwiZmlzaCI6dHJ1ZSwibWF4V2lkdGgiOjIwfSx7ImlkIjoibGluZUJyZWFrIn0seyJpZCI6InF1b3RhIn0seyJpZCI6ImNvbnRleHQifV19)

On the default Pills bar at 60 columns, turning on both options makes room for the 5-hour reset timer (`2hr 47m`) again:

```text
4 Hydrogen·High         •••••••••••• 149.3K/1.0M (14.2%)
•••••●•••••• 72.0% rem│2hr 47m    •••••••••●•• 21.0% rem
```

If you want to trim even further, `"suffix": false` removes `rem` / `used` on quota widgets, and `"badge": false` hides the `>200k` badge on context widgets ([Terminals](../configuration.md#terminals-ascii-mode-colors-narrow-windows)). Test your own layout in the [browser configurator](https://agy-powerline.com/configure/) or check a quota layout in the [quota pace calculator](https://agy-powerline.com/quota-calculator/).

## Shorten paths and branches and keep links

Long folder paths and feature branch names are the quickest way to crowd a split pane. Three options shorten them cleanly without dropping the widget:

- **`depth`** (`cwd` only, `1`–`10`): keeps the root and last N folders, collapsing the middle with `…` (`~/…/app/src`).
- **`fish`** (`cwd` and `git`): abbreviates parent directories (`~/D/r/app`) and slash-separated branch prefixes (`f/a/oauth-login`).
- **`maxWidth`** (`4`–`200`): clips the displayed value of `cwd`, `project`, `git`, `model`, `title`, `sessionId`, `agent`, `customText`, `exec`, `env` or `gitWorktree` with `…`.

Adding `"link": true` (or `"vscode"`, `"cursor"`, `"zed"` on `cwd`/`project`) turns `cwd`, `project`, `git` and `gitSha` into clickable OSC 8 terminal hyperlinks. Shortening the visible text with `depth`, `fish` or `maxWidth` keeps the full target URL intact. Links are automatically turned off in ASCII mode and when colors are disabled (`NO_COLOR` or `--color none`).

## Which widgets hide first

The drop order is defined in `DROP_ORDER` inside `src/lib/widgets.js`. In broad terms, custom text and low-context environment details go first (such as OS, host, version and cache counters), followed by secondary tokens/cost and task indicators, then reset timers and extra git details. The core status items stay longest: the 5-hour quota and `quota` widgets survive almost everything, and `model` goes last.

Because the order evolves as widgets are added, print the live order from your clone instead of relying on a static copy:

```bash
node -e 'console.log(require("./src/lib/widgets").DROP_ORDER.join(" "))'
```

## Questions

### How does agy-powerline know how narrow my terminal is?

Antigravity CLI pipes the current terminal width in the `terminal_width` field on every refresh. agy-powerline measures visible width (counting emojis and East Asian characters as two columns) and fits each row inside that limit.

### What is the difference between `overflow: "fit"` and `overflow: "wrap"`?

`"fit"` (the default) keeps each row on one line by shrinking meters, dropping icons and labels, shortening the model name, and hiding widgets in `DROP_ORDER`. `"wrap"` keeps every widget and label visible by moving overflowing widgets onto extra rows.

### Does `tightPills` work in Lines and Classic layouts?

No. `tightPills` removes the single padding space inside each end of a pill, saving two columns per widget in the Pills layout only. Lines and Classic have no pill padding, so they stay unchanged.

### Do `fish`, `depth` or `maxWidth` break clickable links?

No. When `"link"` is enabled on `cwd`, `project`, `git` or `gitSha`, the OSC 8 hyperlink keeps the full folder path or remote URL even when the visible text is shortened. Links are turned off automatically in ASCII mode or without color.
