# How to add plugins and skills to Antigravity CLI

To add a plugin to Google Antigravity CLI (`agy`), run `agy plugin install` with the plugin's GitHub URL or a folder that holds it. A plugin bundles skills: instructions agy follows for one kind of task. In an `agy` session, call a skill with its slash command, such as `/agy-powerline-setup`, or ask for the task in plain language. `agy plugin list` shows what's installed, and `agy plugin uninstall <name>` removes a plugin. This page uses agy 1.5.32's `agy plugin --help`; run it, or `agy help plugin`, to see your own version's.

- [Plugins and skills](#plugins-and-skills)
- [Install a plugin](#install-a-plugin)
- [Use a skill](#use-a-skill)
- [List, update and remove plugins](#list-update-and-remove-plugins)
- [Check a plugin before you install it](#check-a-plugin-before-you-install-it)
- [Example: agy-powerline's six skills](#example-agy-powerlines-six-skills)
- [Questions](#questions)

## Plugins and skills

A **plugin** is a folder with a `plugin.json` manifest (its name, version and description) and the components it adds to agy. A **skill** is one of those components: a folder with a `SKILL.md` file whose header gives the skill's name and says when to use it, followed by the steps agy runs. agy-powerline's plugin, for example, is its repository: [`plugin.json`](../../plugin.json) at the top and one folder per skill under [`skills/`](../../skills/).

## Install a plugin

```bash
agy plugin install https://github.com/wassim-azi/agy-powerline   # from a GitHub repository
agy plugin install ./agy-powerline                              # from a folder on your machine
```

Inside a session, `/plugin install …` does the same. `agy plugin install` also accepts `plugin@marketplace`, for a plugin listed in a marketplace. agy keeps installed plugins in `~/.gemini/config/plugins/`.

The other `agy plugin` commands, from `agy plugin --help` (`agy plugins` works too):

| Command                                  | What it does                                               |
| ---------------------------------------- | ---------------------------------------------------------- |
| `agy plugin list [--json]`               | List installed plugins                                     |
| `agy plugin install <target>`            | Install a plugin (supports `plugin[@marketplace]`)         |
| `agy plugin uninstall <name>`            | Uninstall a plugin                                         |
| `agy plugin enable <name>`               | Enable a plugin                                            |
| `agy plugin disable <name>`              | Disable a plugin                                           |
| `agy plugin import [source]`             | Import plugins from gemini or claude                       |
| `agy plugin validate [target]`           | Check a plugin's manifest and files (`--strict`, `--json`) |
| `agy plugin link <marketplace> <target>` | Generate a link to a marketplace                           |

Only `validate` has a `--help` of its own. The other subcommands read `--help` as an argument: agy 1.5.32 answers `agy plugin uninstall --help` with `Uninstalled plugin "--help"`. Use `agy plugin --help` instead.

## Use a skill

In an `agy` session, either:

- type the skill's slash command, such as `/agy-powerline-setup`, or
- ask for the task in plain language, such as "Set up agy-powerline as my statusline."

To keep a prompt from expanding into a skill in print mode, run `agy -p` with `--disable-slash-commands` ([agy commands and flags](agy-commands.md#run-a-prompt-from-a-script)).

## List, update and remove plugins

```bash
agy plugin list                      # each plugin, enabled or not, its source and its components
agy plugin disable agy-powerline     # keep it installed, but turn it off
agy plugin enable agy-powerline      # turn it back on
agy plugin uninstall agy-powerline   # remove it
```

To update a plugin, install it again from the same URL or folder.

## Check a plugin before you install it

`agy plugin validate` checks a plugin the way agy's plugin loader reads it, and reports the files and fields the loader skips or ignores. It takes a plugin folder (the default is the current one), its `plugin.json`, a `.zip`, a GitHub repository URL, or a `marketplace.json` to check every plugin it lists. A zip or a repository is fetched to a temporary folder and only read: nothing in it is installed or run.

```bash
agy plugin validate https://github.com/wassim-azi/agy-powerline
agy plugin validate ./my-plugin --strict   # also fail on warnings
```

It exits with an error when it finds errors, or warnings with `--strict`.

## Example: agy-powerline's six skills

agy-powerline is a status line for agy, and its repository is also an agy plugin. Install it once:

```bash
agy plugin install https://github.com/wassim-azi/agy-powerline
```

| Skill                        | What it does                                                                                             | Example requests                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `agy-powerline-setup`        | Install or update the statusline and wire `settings.json`                                                | `/agy-powerline-setup`, "Set up agy-powerline as my statusline."                             |
| `agy-powerline-customize`    | Switch themes, presets, layouts, pill caps, gradients, or export/import configs                          | `/agy-powerline-customize`, "Switch to a light theme.", "Use the compact preset."            |
| `agy-powerline-troubleshoot` | Diagnose and fix missing bars, invalid configs, Node/npm issues, Nerd Font glyphs, and OS/WSL quirks     | `/agy-powerline-troubleshoot`, "My statusline stopped working.", "Fix my configuration."     |
| `agy-powerline-usage`        | Summarize today, 7d, 30d, and 90d token usage, cache hits, model shares, and estimated API costs         | `/agy-powerline-usage`, "How many tokens did I use today?", "Which model costs me the most?" |
| `agy-powerline-quota`        | Check Gemini and third-party 5h/weekly quotas, resets, pace markers, forecasts, and quota widgets        | `/agy-powerline-quota`, "How much quota do I have left?", "Will my quota last until reset?"  |
| `agy-powerline-diagnostics`  | Run a structured, read-only health check across Node, files, config, `settings.json`, and launcher spawn | `/agy-powerline-diagnostics`, "Run a health check.", "Prepare a diagnostic report."          |

The usage skill needs Node.js 22.13 or newer. The setup skill runs `npx -y agy-powerline@latest init --yes` and `npx -y agy-powerline@latest doctor`, then asks you to restart agy once; the bar itself runs from `~/.agy-powerline`, not from the plugin. [Install from inside agy](../install.md#install-from-inside-agy-plugin) has each skill's details, and [Install without npm](../install.md#install-without-npm) covers installing the plugin from a release archive.

## Questions

### How do I install an Antigravity CLI plugin?

Run `agy plugin install` with the plugin's GitHub URL, a folder that holds it, or `plugin@marketplace`. `agy plugin list` confirms it's installed and enabled.

### What's the difference between a plugin and a skill?

A plugin is what you install; a skill is one task inside it. agy-powerline's plugin has six skills, one each for setup, customizing, troubleshooting, usage, quotas and diagnostics.

### How do I run a skill in agy?

Type its slash command, such as `/agy-powerline-customize`, or ask in plain language, such as "Switch to a light theme."

### How do I update or remove a plugin?

To update, install it again from the same URL or folder. To remove it, run `agy plugin uninstall <name>`; `agy plugin disable <name>` turns it off without removing it. Removing agy-powerline's plugin removes its skills only: the bar stays until you run `npx agy-powerline uninstall`.

### Installing from GitHub fails on macOS with "unsupported extension format". What now?

Update agy, or clone the repository and run `agy plugin install` with the path to the clone ([Install from inside agy](../install.md#install-from-inside-agy-plugin)).
