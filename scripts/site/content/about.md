# About agy-powerline

agy-powerline is a free, open-source status line for Google Antigravity CLI (`agy`). It shows the model, your quotas and how fast you're using them, the context window, git and more in agy's status bar, and lets you pick widgets, themes and layouts from an editor or from this site.

## What it works with

| Area               | Supported                                                                                                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Antigravity CLI    | Built and tested against agy 1.5.32                                                                                                                                        |
| Systems            | Windows (cmd and PowerShell), macOS, Linux and WSL; Windows, macOS and Linux are tested in CI                                                                              |
| Node.js            | 20 or newer, tested on 20, 22 and 24; the widgets that total tokens or cost across conversations need 22.13 or newer                                                       |
| Install            | `npx agy-powerline`, as an agy plugin, or from a release archive without npm ([Install](../../../docs/install.md))                                                         |
| Terminals          | Truecolor, 256 colors or no color; powerline symbols with a Nerd Font, ASCII mode without one                                                                              |
| Bar languages      | English, French, Spanish, Japanese, Simplified Chinese, Korean and German                                                                                                  |
| Layouts and themes | Pills, Lines and Classic; 24 themes for dark and light terminals, two of them color-blind safe                                                                             |
| Node.js API        | Read-only async API and JSON Schemas (`require("agy-powerline")`, [API reference](../../../docs/api.md))                                                                   |
| MCP server         | Opt-in read-only stdio server ([`agy-powerline-mcp`](https://www.npmjs.com/package/agy-powerline-mcp), [setup guide](../../../docs/guides/antigravity-cli-mcp-servers.md)) |
| agy plugin         | Six Antigravity skills for setup, customizing, quotas, usage, diagnostics and troubleshooting ([plugin guide](../../../docs/guides/antigravity-cli-plugins-and-skills.md)) |

agy-powerline only reads what agy sends and what's on your disk. It needs no account and no API key, and works the same on every Antigravity plan: it shows the quotas agy reports for yours.

How it compares with agy's own status bar: [built-in bar or a custom status line?](../../../docs/guides/antigravity-vs-native-statusline.md)

## Who makes it

agy-powerline is built and maintained by [Wassim AZI](https://github.com/wassim-azi), with help from the contributors below. It started as a way to keep an eye on Antigravity's 5-hour and weekly quotas without leaving the terminal, and grew into a status line with its own themes, layouts and configurator.

Questions, bugs and ideas go to [GitHub issues](https://github.com/wassim-azi/agy-powerline/issues); there is no email address or support form.

## Principles

- **No runtime dependencies.** The package uses only Node.js built-ins, so installing it pulls in nothing else.
- **No network, no telemetry in the tool.** The status line and the CLI make no network requests and have no analytics. Only this website uses Google Analytics, to count visits and copy-button clicks ([Privacy Policy](privacy.md)).
- **Your machine stays yours.** The config is read only from your own install folder, shell command widgets never run in previews, and `init` backs up agy's settings before changing them ([Security](../../../SECURITY.md)).
- **Every preview is real.** The bars on this site are rendered by the same code that draws your bar in agy.
- **Accessible by default.** Every theme is checked for WCAG AA contrast, and two themes are built for color-blind users.
- **MIT licensed.** Use it, change it and share it.

## Contributors

The [contributors page](contributors.md) lists everyone who has helped build agy-powerline, grouped by kind of contribution, with the changes credited to them.

Want to help? Read [CONTRIBUTING.md](https://github.com/wassim-azi/agy-powerline/blob/main/.github/CONTRIBUTING.md) and pick an issue.

## Links

- Source code: [github.com/wassim-azi/agy-powerline](https://github.com/wassim-azi/agy-powerline)
- Package: [npmjs.com/package/agy-powerline](https://www.npmjs.com/package/agy-powerline)
- Node.js API: [Programmatic API reference](../../../docs/api.md)
- MCP server: [npmjs.com/package/agy-powerline-mcp](https://www.npmjs.com/package/agy-powerline-mcp) ([setup guide](../../../docs/guides/antigravity-cli-mcp-servers.md))
- agy plugin and skills: [Plugins and skills guide](../../../docs/guides/antigravity-cli-plugins-and-skills.md)
- Release notes: [Changelog](../../../CHANGELOG.md)
- [Privacy Policy](privacy.md) and [Terms of Service](terms.md)
