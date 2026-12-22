# agy's built-in status bar or a custom status line?

Antigravity CLI (`agy`) has a built-in status bar under the prompt, and it can replace that bar with the output of a command you choose. This guide compares the three ways to fill it: keep the built-in bar, write your own command, or install one such as agy-powerline. You can also keep both.

- [The built-in status bar](#the-built-in-status-bar)
- [A custom status line command](#a-custom-status-line-command)
- [Side by side](#side-by-side)
- [Keep the built-in bar and add your own](#keep-the-built-in-bar-and-add-your-own)
- [Go back to the built-in bar](#go-back-to-the-built-in-bar)
- [Questions](#questions)

## The built-in status bar

The built-in bar needs no setup. [Google's documentation](https://antigravity.google/docs/cli/statusline) describes it as at-a-glance context about the agent, the workspace and the context window. The `/statusline` command turns it on and off. Since agy 1.5.28, **Usage Indicators** in `/config` (saved as `usageIndicators` in `settings.json`, off by default) let you choose three optional indicators:

- **Context window** (`"context"`): shows the context percentage on the bottom prompt divider, such as `ctx 42%`. It stays visible even when a custom status line is configured.
- **Model quota** (`"quota"`): shows what is left of the active model's quota in the built-in bar, such as `▇ 82%`.
- **Quota reset time** (`"reset"`): shows the time until that quota resets, on personal accounts.

A custom status line replaces the quota and reset indicators unless `"stack_with_default": true` is set. Colors and layout still have no documented setting: to change those, replace the bar with a command.

If the built-in bar shows what you need, keep it. Nothing below is required to use agy.

## A custom status line command

A custom status line is a command set under `statusLine` in `~/.gemini/antigravity-cli/settings.json`. Whenever the agent's state changes, agy runs it, at most once every 300 ms, and pipes the session to it as JSON. Whatever the command prints, colors and several rows included, becomes the status bar.

That JSON holds more than a bar can show at once: the model, the context window, every quota bucket with its reset time, estimated cost, the plan, the agent's state, subagents, the folder and the terminal's width. The [payload reference](../payload.md) lists every field. A command decides which of them you see, and how.

Google's rules for the command, from the same documentation:

- It runs through `sh -c` on macOS and Linux, and through `cmd /c` on Windows.
- A run that takes longer than 5 seconds is stopped.
- After 30 failed runs in a row, agy stops running it for the rest of the session. `/statusline enable` starts it again.

Google's own example is a shell script, `statusline.sh`. On Windows, agy runs the command through `cmd /c`, which doesn't run a `.sh` file by itself.

## Side by side

|                        | Built-in bar                                                                | Your own command                               | agy-powerline                                                                                          |
| ---------------------- | --------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Setup                  | None                                                                        | Write a script, set `statusLine`               | `npx agy-powerline`, then restart agy once                                                             |
| What it shows          | Chosen by agy, plus optional Usage Indicators (`context`, `quota`, `reset`) | Anything in the payload you write it for       | Any of 52 widgets: quotas, context, git, tokens, cost, agent state and more                            |
| Quota pace             | Remaining quota and reset time only; no pace or forecast documented         | You compute it                                 | [Pace markers and run-out forecasts](antigravity-quota.md) on every quota                              |
| Look                   | Fixed                                                                       | Your own code                                  | 24 themes, 3 layouts, powerline shapes, 7 bar languages                                                |
| Needs                  | Nothing                                                                     | Whatever your script uses (e.g. Bash and `jq`) | Node.js 20 or newer (no dependencies)                                                                  |
| Usage history          | Not in the bar (`agy usage` shows live quotas)                              | You build it                                   | Local dashboard (`npx agy-powerline usage`, Node.js 22.13 or newer)                                    |
| Windows                | Yes                                                                         | Your script must run under `cmd /c`            | cmd and PowerShell, through a `.cmd` launcher that `init` writes                                       |
| Narrow terminals       | Handled by agy                                                              | You handle `terminal_width`                    | Drops labels, then widgets in a set order, to fit                                                      |
| Bad input and failures | Handled by agy                                                              | You handle them                                | Exits quickly on bad or missing input, without a stack trace                                           |
| Changing it            | `/statusline` on or off; Usage Indicators in `/config`                      | Edit the script                                | A live-preview editor, the [browser configurator](https://agy-powerline.com/configure/) or one command |

Writing your own is a good choice when you want one or two values and enjoy the scripting. [How to add a status line](add-statusline-to-antigravity-cli.md) walks through the setting and a minimal script.

## Keep the built-in bar and add your own

You don't have to choose. With `"stack_with_default": true` in `statusLine`, agy shows your command's output below its own bar instead of replacing it. agy-powerline sets it up that way with:

```bash
npx agy-powerline init --stack
```

## Go back to the built-in bar

- Inside agy, `/statusline delete` (or `/statusline reset`) removes the command and brings the built-in bar back. `/statusline off` and `/statusline on` switch the status line off and on.
- `npx agy-powerline uninstall` takes agy-powerline out of `settings.json` and puts agy's own bar back, and `--delete` also removes its files ([Uninstalling](../install.md#uninstalling)).

## Questions

### Can I change the colors or content of agy's built-in status bar?

Since agy 1.5.28, you can toggle optional **Usage Indicators** in `/config` (saved as `usageIndicators` in `settings.json`, off by default): `"context"` on the bottom prompt divider, and `"quota"` and `"reset"` in the built-in bar. Colors and layout still have no documented setting. To change those—or add pace markers, forecasts, git details and custom widgets—set a command under `statusLine`, or install agy-powerline with `npx agy-powerline`.

### Can I use agy's built-in bar and a custom status line together?

Yes. With `"stack_with_default": true` in `statusLine`, agy shows the command's output below its own bar. `npx agy-powerline init --stack` sets that up.

### How do I go back to agy's default status bar?

Type `/statusline delete` (or `/statusline reset`) in agy, or run `npx agy-powerline uninstall`, which takes agy-powerline out of `settings.json` and puts agy's own bar back.
