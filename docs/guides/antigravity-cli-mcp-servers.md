# How to add an MCP server to Antigravity CLI

To add an MCP (Model Context Protocol) server to Google Antigravity CLI (`agy`), run `agy mcp add <name> <command> [args...]`, or add an entry under `mcpServers` in `~/.gemini/config/mcp_config.json`. For a server published on npm, pin its version: `agy mcp add my-server -- npx -y some-mcp-server@1.2.3`. `agy mcp list` shows the servers you've added, and `agy mcp remove <name>` removes one. This page uses agy 1.5.32's `agy mcp --help` and the `--help` of each `agy mcp` subcommand; run them to see your own version's.

- [The config file](#the-config-file)
- [Add a server with agy mcp add](#add-a-server-with-agy-mcp-add)
- [stdio and http servers](#stdio-and-http-servers)
- [List, enable, disable and remove servers](#list-enable-disable-and-remove-servers)
- [Check that a server works](#check-that-a-server-works)
- [Pin the version of an npx server](#pin-the-version-of-an-npx-server)
- [Example: agy-powerline-mcp](#example-agy-powerline-mcp)
- [Questions](#questions)

## The config file

agy reads MCP servers from `~/.gemini/config/mcp_config.json`. Each entry under `mcpServers` is a server: its name, the command that starts it, and that command's arguments:

```json
{
  "mcpServers": {
    "my-server": {
      "command": "npx",
      "args": ["-y", "some-mcp-server@1.2.3"]
    }
  }
}
```

Keep the servers already in the file when you add one. `agy mcp add` writes to this same file, and leaves the other servers in it.

## Add a server with agy mcp add

```text
agy mcp add [flags] <name> <commandOrUrl> [args...]
```

| Flag             | What it does                                  |
| ---------------- | --------------------------------------------- |
| `--env`, `-e`    | Environment variable `KEY=value` (repeatable) |
| `--header`, `-H` | HTTP header `Key: Value` (repeatable)         |
| `--type`, `-t`   | Server type: `stdio` (the default) or `http`  |

Flags go before `<name>`: agy rejects a flag placed after it. Put `--` before the command when the command or its arguments start with `-`, such as `npx -y`:

```bash
agy mcp add my-server -- npx -y some-mcp-server@1.2.3
agy mcp add --env GITHUB_PERSONAL_ACCESS_TOKEN=<your token> github -- docker run -i --rm -e GITHUB_PERSONAL_ACCESS_TOKEN ghcr.io/github/github-mcp-server
```

The second line adds [GitHub's MCP server](https://github.com/github/github-mcp-server) from its published Docker image. agy sets the variable for `docker`, and `-e GITHUB_PERSONAL_ACCESS_TOKEN` passes it on to the container.

Its help describes it as "Add or update an MCP server configuration".

## stdio and http servers

A **stdio** server is a program agy starts and talks to over its standard input and output: the `command` and `args` above. An **http** server is one already running at a URL. agy detects `http://` and `https://` URLs, so `--type` is usually unnecessary:

```bash
agy mcp add --header "Authorization: Bearer TOKEN" api https://example.com/mcp
```

## List, enable, disable and remove servers

```bash
agy mcp list                  # name, type, status and command or URL of each server
agy mcp disable my-server     # turn it off without removing it
agy mcp enable my-server      # turn it back on
agy mcp remove my-server      # remove it from the config
```

## Check that a server works

`agy mcp list` shows each server's status, such as `enabled`, and its command. It doesn't show whether the server starts and connects, or which tools it has. To check, start `agy` and ask it to use one of the server's tools. If the call fails, run the server's command yourself in a terminal to see its error.

On Windows, agy 1.5.32 started a plain `npx` command without a `cmd /c` wrapper.

## Pin the version of an npx server

`npx -y some-mcp-server` runs whichever version npx resolves at that moment. With an exact version, `some-mcp-server@1.2.3`, you run the release you chose and update when you decide to, by changing the version in `mcp_config.json`.

## Example: agy-powerline-mcp

[`agy-powerline-mcp`](https://www.npmjs.com/package/agy-powerline-mcp) is a read-only MCP server for agy-powerline, the agy status line. It lets agy read your status bar config, the widget and theme catalogs, your local usage history and an installation health check. It needs Node.js 20 or newer (22.13 or newer for the usage history), and it's opt-in: installing agy-powerline or its plugin doesn't add it.

Add it with `agy mcp add`:

```bash
agy mcp add agy-powerline -- npx -y agy-powerline-mcp@0.1.3
```

or in `~/.gemini/config/mcp_config.json`:

```json
{
  "mcpServers": {
    "agy-powerline": {
      "command": "npx",
      "args": ["-y", "agy-powerline-mcp@0.1.3"]
    }
  }
}
```

Then ask agy, for example, "list the agy-powerline git widgets". Its five tools:

| Tool                    | What it returns                                                             |
| ----------------------- | --------------------------------------------------------------------------- |
| `get_statusline_config` | Your `statusline.config.json` (or the defaults) and its validation warnings |
| `list_widgets`          | The widgets, by category, or one widget with its options                    |
| `get_themes_catalog`    | Themes, presets, layouts, pill caps and gradients                           |
| `get_usage_report`      | Token totals, per day and per model, with estimated cost, over 7 to 90 days |
| `get_diagnostics`       | An installation health check that starts no process                         |

What it doesn't do: it writes no files, starts no processes and opens no network connections. It never runs `exec` widget commands or `agy`, so it doesn't report your live quotas: run `npx agy-powerline usage` for those. `exec` commands in your config come back as `[redacted]`. The [`agy-powerline-mcp` README](../../mcp/README.md) has each tool's arguments and an example response.

## Questions

### Where is Antigravity CLI's MCP config file?

`~/.gemini/config/mcp_config.json`, with one entry per server under `mcpServers`. `agy mcp add` and `agy mcp remove` edit it for you.

### Why does agy mcp add reject my flags?

Flags such as `--env` and `--header` go before the server's name. For a command with arguments that start with `-`, such as `npx -y`, put `--` before the command: `agy mcp add my-server -- npx -y some-mcp-server@1.2.3`.

### agy mcp list shows my server as enabled. Is it working?

Not necessarily: `enabled` means it's turned on in the config, not that it started. Ask agy to use one of its tools; if that fails, run its command in a terminal to see the error.

### Do I need cmd /c for npx on Windows?

Not with agy 1.5.32 on Windows: the plain `npx` command started the server.

### How do I update an MCP server?

Change its pinned version in `mcp_config.json`, or remove it with `agy mcp remove <name>` and add it again with the new version.
