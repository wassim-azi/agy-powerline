# agy commands and flags: an Antigravity CLI cheat sheet

Google Antigravity CLI (`agy`) has a dozen subcommands and about thirty flags. The ones you need most: `agy changelog` shows the release notes, `agy update` updates agy, `agy usage` shows your quotas, `agy -p "…"` runs one prompt and prints the answer, and `agy -c` continues your last conversation. This page lists the most used ones, from agy 1.5.32's `agy --help`. Run `agy --help`, or `agy help <subcommand>`, to see your own version's.

- [Release notes, version and updates](#release-notes-version-and-updates)
- [Quotas, models and sign-in](#quotas-models-and-sign-in)
- [Run a prompt from a script](#run-a-prompt-from-a-script)
- [Start a session your way](#start-a-session-your-way)
- [Conversations](#conversations)
- [Plugins, MCP servers and agents](#plugins-mcp-servers-and-agents)
- [Fix "agy is not recognized"](#fix-agy-is-not-recognized)
- [Questions](#questions)

## Release notes, version and updates

```bash
agy --version     # the version you run, such as 1.5.32
agy changelog     # the changelog and release notes
agy update        # update agy
```

## Quotas, models and sign-in

```bash
agy usage              # your account's quotas: what's left and when each resets
agy usage --json       # the same as JSON, for scripts
agy models             # the models you can use
agy login              # sign in (--no-browser prints a link to open elsewhere)
agy login --status     # exits 0 when signed in, 1 when not
agy logout             # sign out and clear the saved credentials
```

`agy usage` shows a snapshot. To keep the 5-hour and weekly quotas in sight while you work, with a reset countdown and a pace marker, see [How to check your Antigravity quota](antigravity-quota.md).

## Run a prompt from a script

`-p` (or `--print`, or `--prompt`) runs one prompt without the interactive screen and prints the answer:

```bash
agy -p "Summarize the README in three bullet points"
agy -p "List the TODOs in src/" --output-format json
```

| Flag                       | What it does                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `--output-format`          | `text` (the default), `json` or `stream-json`                                      |
| `--input-format`           | `text` or `stream-json` (one message per line on stdin; needs `stream-json` out)   |
| `--json-schema`            | A JSON schema, inline or as a file path, that the answer must follow               |
| `--print-timeout`          | A time limit for the prompt; `0`, the default, waits until it's done               |
| `--disable-slash-commands` | Don't expand slash commands and skills in the prompt                               |
| `-i "…"`                   | `--prompt-interactive`: start with this prompt, then keep the session open instead |

## Start a session your way

| Flag                             | What it does                                                                      |
| -------------------------------- | --------------------------------------------------------------------------------- |
| `--model`                        | The model for this session (`agy models` lists them)                              |
| `--effort`                       | Reasoning effort: `none`, `low`, `medium`, `high`, `xhigh` or `max`               |
| `--mode`                         | `accept-edits`, `auto` or `plan`                                                  |
| `--add-dir`                      | Add another folder to the workspace (repeat it for more)                          |
| `--sandbox`                      | Run with terminal restrictions                                                    |
| `--settings`                     | Settings for this session only, never saved: JSON inline or a file path           |
| `--dangerously-skip-permissions` | Approve every tool request without asking. Only in a folder and sandbox you trust |
| `--agent`                        | The agent for this session (`agy agents` lists them)                              |
| `--project`, `--new-project`     | Pick a project by ID or name, or create a new one                                 |
| `--log-file`                     | Write agy's log somewhere else                                                    |

To customize the status bar at the bottom of a session, see [How to add a status line to Antigravity CLI](add-statusline-to-antigravity-cli.md).

## Conversations

```bash
agy -c                          # --continue: the most recent conversation
agy -r <id>                     # --conversation (or --resume): a conversation by its ID
agy conversations list          # saved conversations and their disk use
agy conversations clean         # delete old or chosen conversations
agy conversations compact       # shrink idle conversations, keeping the originals as backups
```

`agy conversations <subcommand> --help` shows each one's flags and examples.

## Plugins, MCP servers and agents

```bash
agy plugin list           # also install, uninstall, enable, disable (agy plugins works too)
agy mcp list              # also add, remove, enable, disable
agy agents                # the agents you can use
```

To add an MCP server (agy 1.5.32's `agy mcp add --help`):

```bash
agy mcp add [flags] <name> <commandOrUrl> [args...]
agy mcp add my-server -- npx -y some-mcp-server@1.2.3   # flags such as --env go before <name>; -- before a command that starts with -
```

agy-powerline is also an agy plugin, with skills that set up and customize the bar: see [How to add plugins and skills to Antigravity CLI](antigravity-cli-plugins-and-skills.md) and [Install](../install.md). For `mcp_config.json`, stdio and http servers, and checking that a server works, see [How to add an MCP server to Antigravity CLI](antigravity-cli-mcp-servers.md).

## Fix "agy is not recognized"

`'agy' is not recognized as an internal or external command` (Windows) or `agy: command not found` (macOS, Linux) means your shell can't find agy: the folder agy is in isn't on your `PATH`.

1. Run agy by its full path once. On Windows, agy is usually in `%LOCALAPPDATA%\agy\bin`:

   ```powershell
   & "$env:LOCALAPPDATA\agy\bin\agy.exe" install
   ```

   `agy install` adds agy's folder to your `PATH` and cleans up old aliases in your shell profile (`--dir` picks another folder, `--skip-path` and `--skip-aliases` skip either step).

2. Open a new terminal, so it reads the new `PATH`, and run `agy --version`.

If agy itself works but the status bar doesn't, see [Troubleshooting](../troubleshooting.md).

## Questions

### How do I see agy's changelog?

Run `agy changelog`: it shows the changelog and release notes of Antigravity CLI. `agy --version` tells you which version you run, and `agy update` updates it.

### What does agy -p do?

`-p` is short for `--print`: agy runs the one prompt you give it without opening the interactive screen, prints the answer and exits. Add `--output-format json` for a result a script can read.

### How do I check my agy usage or quota?

Run `agy usage`. It shows each quota (Gemini and third-party, 5-hour and weekly), what's left and when it resets. `npx agy-powerline usage` adds your tokens and estimated cost per day and model: see [Track your Antigravity token usage and cost](antigravity-usage-and-cost.md).

### How do I change agy's model or effort?

For one session, start agy with `--model` and `--effort`. `agy models` lists the models you can use.
