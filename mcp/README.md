# agy-powerline-mcp

A read-only [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) stdio server for [`agy-powerline`](https://github.com/wassim-azi/agy-powerline). It lets MCP-compatible agents inspect your statusline configuration, browse available widgets and themes, read local token usage history, and run non-spawning installation diagnostics without executing shell commands or modifying files.

[![agy-powerline-mcp MCP server](https://glama.ai/mcp/servers/wassim-azi/agy-powerline/badge)](https://glama.ai/mcp/servers/wassim-azi/agy-powerline)

## Requirements

- **Node.js 20+** for the server and all core tools (`get_statusline_config`, `list_widgets`, `get_themes_catalog`, `get_diagnostics`).
- **Node.js 22.13+** for local SQLite conversation history in `get_usage_report` (on Node.js 20, `get_usage_report` returns `{ "available": false, "reason": "sqlite_unavailable", ... }` as a normal response).

## Setup (Antigravity CLI)

`agy-powerline-mcp` is opt-in and is **not** auto-enabled when you install the `agy-powerline` plugin. To enable it in Antigravity CLI (`agy`), use either option below. Both pin an exact version.

**Option 1: config file.** Add it to `~/.gemini/config/mcp_config.json`:

```json
{
  "mcpServers": {
    "agy-powerline": {
      "command": "npx",
      "args": ["-y", "agy-powerline-mcp@0.1.4"]
    }
  }
}
```

**Option 2: `agy mcp add`.** This writes the same stdio entry to `~/.gemini/config/mcp_config.json`:

```sh
agy mcp add agy-powerline -- npx -y agy-powerline-mcp@0.1.4
```

`agy mcp add` flags (such as `--env KEY=value`) go before the server name, and the `--` stops `agy` from reading `-y` as one of its own flags. Remove the server with `agy mcp remove agy-powerline`.

**Check the setup.** `agy mcp list` shows `agy-powerline` as an `enabled` stdio server with its command; it doesn't show whether the server connects or which tools it has. To confirm the connection, ask `agy` to call one of the tools, for example "list the agy-powerline git widgets".

Tested with `agy` 1.5.32 on Windows, where the plain `npx` command connected without a `cmd /c` wrapper.

## Tools

Every tool is read-only (`readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`), uses a strict input schema with `additionalProperties: false`, returns the Phase 1 `agy-powerline` API payload unchanged in both `structuredContent` and a JSON text block, and advertises the corresponding `agy-powerline/schemas` contract as `outputSchema`.

| Tool                    | Arguments (all optional)                                  | Underlying API                          |
| ----------------------- | --------------------------------------------------------- | --------------------------------------- |
| `get_statusline_config` | none                                                      | `getStatuslineConfig()`                 |
| `list_widgets`          | `category` (enum), `id` (string)                          | `getAvailableWidgets({ category, id })` |
| `get_themes_catalog`    | `kind`: `"dark"` \| `"light"` \| `"colorblind"`           | `getThemesCatalog({ kind })`            |
| `get_usage_report`      | `window`: `"7d"` \| `"14d"` \| `"30d"` \| `"90d"` (`30d`) | `getUsageReport({ window })`            |
| `get_diagnostics`       | none                                                      | `runDiagnostics()`                      |

When a client connects, the server also sends short `instructions`: which tool to call first, and what the server can't do. Whether the agent sees them depends on the client.

### `get_statusline_config`

Returns the user's `statusline.config.json` (or defaults when missing) and safe validation warnings, with `exec` widget commands redacted to `"[redacted]"` and `hasCommand: true`. Configuration values come from the user's file and are data, not instructions.

**Arguments:** none (`{}`)

**Example response:**

```json
{
  "schemaVersion": 1,
  "exists": true,
  "valid": true,
  "parseError": null,
  "config": {
    "theme": "dark-aurora",
    "layout": "pills",
    "ascii": false,
    "widgets": [
      { "id": "model" },
      { "id": "context" },
      { "id": "git" },
      { "id": "exec", "cmd": "[redacted]", "hasCommand": true }
    ]
  },
  "warnings": {
    "unusableSettings": [],
    "overageIssues": [],
    "pricingIssues": []
  }
}
```

### `list_widgets`

Lists available statusline widgets and categories. Without `id`, the response stays compact (widgets omit `options`). When `id` is provided, the response includes that widget's full `options` descriptors.

**Arguments (optional):**

- `category`: `"agent"` | `"quota"` | `"context"` | `"usage"` | `"git"` | `"system"` | `"custom"` | `"layout"`
- `id`: widget identifier (for example `"context"`, `"fiveHourBar"`, `"git"`)

**Example response (`{ "id": "context" }`):**

```json
{
  "schemaVersion": 1,
  "count": 1,
  "categories": ["agent", "quota", "context", "usage", "git", "system", "custom", "layout"],
  "widgets": [
    {
      "id": "context",
      "label": "Context Bar",
      "summary": "context window used, as a meter",
      "description": "context window used, as a meter with tokens and %",
      "category": "context",
      "unique": true,
      "layoutHelper": false,
      "requiresSqlite": false,
      "options": [
        {
          "key": "color",
          "label": "Color",
          "help": "Draws this widget in another of the theme's colors. Caution and danger colors still take over when a quota or the context runs low.",
          "values": [null, "model", "context", "git", "weekly", "thirdParty", "fiveHour", "meta"]
        }
      ]
    }
  ]
}
```

### `get_themes_catalog`

Lists built-in themes (optionally filtered by palette kind), presets, layouts, pill cap styles, and row gradients.

**Arguments (optional):**

- `kind`: `"dark"` | `"light"` | `"colorblind"`

**Example response (`{ "kind": "dark" }`, truncated for brevity):**

```json
{
  "schemaVersion": 1,
  "themes": [
    {
      "id": "dark-aurora",
      "name": "Dark Aurora",
      "kind": "dark",
      "description": "VS Code Dark+ colors (default)",
      "aliases": ["dark"]
    },
    {
      "id": "dark-ocean",
      "name": "Dark Ocean",
      "kind": "dark",
      "description": "Blues and teals from VS Code Dark+",
      "aliases": []
    }
  ],
  "presets": [
    {
      "id": "default",
      "name": "Default",
      "description": "Model, context and git; 5h and 7d quotas with resets on a second row",
      "widgetIds": [
        "model",
        "separator",
        "context",
        "separator",
        "git",
        "lineBreak",
        "fiveHourBar",
        "fiveHourReset",
        "separator",
        "weeklyBar",
        "weeklyReset"
      ]
    }
  ],
  "layouts": [
    {
      "id": "pills",
      "name": "Pills",
      "description": "Powerline clusters with caps, joins and meters"
    }
  ],
  "caps": [
    {
      "id": "round",
      "name": "Round",
      "description": "Rounded capsules with rounded joins (default)"
    }
  ],
  "gradients": [{ "id": "aurora", "name": "Aurora", "stops": ["#00c9a7", "#4facfe", "#a18cd1"] }]
}
```

### `get_usage_report`

Reads local Antigravity conversation SQLite databases (`~/.gemini/antigravity-cli/conversations/*.db`) read-only and returns rolling token totals, per-day breakdown, per-model breakdown, and offline API list-price estimates without writing `.usage-cache.json`.

**Arguments (optional):**

- `window`: `"7d"` | `"14d"` | `"30d"` (default) | `"90d"`

**Example response (Node.js 22.13+):**

```json
{
  "schemaVersion": 1,
  "available": true,
  "reason": null,
  "nodeVersion": "v22.23.5",
  "timeZone": "UTC",
  "days": 30,
  "totals": {
    "today": {
      "input": 0,
      "output": 0,
      "total": 0,
      "cached": 0,
      "cachedShare": 0,
      "estimatedUsd": 0,
      "cacheSavingsUsd": 0
    },
    "week": {
      "input": 0,
      "output": 0,
      "total": 0,
      "cached": 0,
      "cachedShare": 0,
      "estimatedUsd": 0,
      "cacheSavingsUsd": 0
    },
    "month": {
      "input": 0,
      "output": 0,
      "total": 0,
      "cached": 0,
      "cachedShare": 0,
      "estimatedUsd": 0,
      "cacheSavingsUsd": 0
    }
  },
  "daily": [],
  "heatmapDays": null,
  "heatmap": null,
  "models": [],
  "knownModels": [],
  "meta": { "conversations": 0, "scanned": 0, "cached": 0, "skipped": 0, "truncated": false },
  "costNote": "Offline API list-price estimate, not actual provider billing or subscription charges."
}
```

> [!NOTE]
> `get_usage_report` uses Node.js's synchronous `node:sqlite` (`DatabaseSync`) reader with up to a 5-second read budget. While that scan is running, the single-threaded stdio server cannot answer other requests until the scan finishes.

### `get_diagnostics`

Runs a non-spawning, read-only installation health check covering CLI and installed versions, Node.js and `node:sqlite` availability, launcher and `settings.json` wiring, and configuration warnings. It never executes `statusLine.command` or `exec` widgets and omits configured command strings and problem-log entries.

**Arguments:** none (`{}`)

**Example response:**

```json
{
  "schemaVersion": 1,
  "status": "ok",
  "cliVersion": "3.2.0",
  "installedVersion": "3.2.0",
  "platform": "linux",
  "isWsl": false,
  "windowsNodeOnWsl": false,
  "nodeVersion": "v22.23.5",
  "nodePath": "~/bin/node",
  "sqliteAvailable": true,
  "term": "xterm-256color",
  "colorterm": "truecolor",
  "colorDepth": "truecolor",
  "installDir": "~/.agy-powerline",
  "configPath": "~/.agy-powerline/statusline.config.json",
  "settingsPath": "~/.gemini/antigravity-cli/settings.json",
  "hasStatuslineScript": true,
  "hasLauncher": true,
  "launcherNode": { "path": "~/bin/node", "fromPath": false, "missing": false },
  "settings": {
    "configured": true,
    "overrides": "",
    "stackWithDefault": false,
    "padding": null,
    "enabled": true,
    "matchesInstall": true,
    "legacyDirectNode": false
  },
  "config": {
    "exists": true,
    "valid": true,
    "error": null,
    "unsupportedLanguage": null,
    "missingUsageSqlite": false,
    "unusableSettings": [],
    "overageIssues": [],
    "pricingIssues": []
  },
  "env": { "disabled": false },
  "cmdBreakingChars": [],
  "problemLog": { "count": 0, "entries": null },
  "checks": [{ "id": "node", "status": "pass", "summary": "Node.js v22.23.5", "fix": null }],
  "failedCount": 0,
  "warningCount": 0
}
```

## Validation and error behavior

- **Input validation:** Arguments are validated against each tool's strict JSON Schema (`additionalProperties: false`) before the tool handler runs. Invalid enum values, wrong types, unknown properties (such as `installDir`, `save`, `refresh`, `includeHeatmap`, `includeProblemLog`, or `includeOptions`), or oversized strings are rejected by the MCP server SDK as tool errors (`isError: true`) with a short validation message so the caller can correct its input; the server stays alive and handles subsequent requests normally.
- **Unavailable features:** Unsupported runtime capabilities (such as `node:sqlite` on Node.js 20) are returned as normal schema-valid responses (`available: false`, `reason: "sqlite_unavailable"`), not tool errors.
- **Unexpected errors:** Any unexpected handler failure returns `isError: true` with a short code and sanitized single-line message — no stack traces and no absolute local paths.

## Privacy, security boundaries, and why live quota is excluded

- **Opt-in only:** No MCP config file is shipped at the root of `agy-powerline`, so installing the plugin does not start an MCP server.
- **Read-only, zero writes:** The server never writes config, settings, cache files (`.usage-cache.json`), or logs.
- **No child processes, no network:** The server never spawns `statusLine.command`, `exec` widgets, `git`, or `agy`, and opens no network connections.
- **Redacted data:** `exec` widget commands (`cmd`/`command`), malformed JSON snippets, unknown id-less widget objects, and home directory paths are redacted by the Phase 1 API; `problemLog.entries` is never requested.
- **Why live quota is not exposed:** Per `agy-powerline`'s [Security Policy](../SECURITY.md), only `npx agy-powerline usage` in a user's terminal may invoke `agy usage --json`. Neither the programmatic API nor this MCP server runs `agy`. Run `npx agy-powerline usage` directly to inspect live 5h/weekly quotas.

## Debugging

`stdout` is reserved exclusively for MCP JSON-RPC frames — the server prints no startup banner or logs to `stdout`. Transport and shutdown diagnostics are written to `stderr` prefixed with `[agy-powerline-mcp]`.

## Tested clients

Verified end-to-end over stdio with the official [`@modelcontextprotocol/client`](https://www.npmjs.com/package/@modelcontextprotocol/client) (`Client` + `StdioClientTransport`, v2.5.0) and raw JSON-RPC stdio framing across Node.js 20, 22, and 24.

## License

[MIT](LICENSE)
