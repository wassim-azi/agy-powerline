# Changelog

All notable changes to `agy-powerline-mcp` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.4] - 2026-12-22

### Added

- The server now sends `instructions` when a client connects. They tell the agent which tool to call first, that the server can't change anything, and that usage costs are estimates.

### Changed

- Setup examples in `mcp/README.md` and the Antigravity CLI MCP guide now pin `agy-powerline-mcp@0.1.4`.

## [0.1.3] - 2026-12-22

### Changed

- Now uses `agy-powerline` 3.2.0 (was 3.1.0), which brings the changes below.
- `list_widgets` lists the new `"rate"` value of `forecast` and the new `fixedWidth` option of `agentState`.
- `get_usage_report` knows the Gemini 4 cache-write prices that start on 2027-01-12.
- Setup examples in `mcp/README.md` and the Antigravity CLI MCP guide now pin `agy-powerline-mcp@0.1.3`.

### Fixed

- `get_usage_report` prices Gemini Helium at its own rates instead of the fallback rate, and knows the newer Gemini names without the "4", such as `Gemini Neon`.
- `get_statusline_config` returns a custom theme's `name`, `description` and `colors`, and leaves out a `base` or color value that isn't safe to show.

## [0.1.2] - 2026-12-17

### Added

- `mcpName` (`io.github.wassim-azi/agy-powerline-mcp`) in `package.json` and `mcp/server.json` for publishing to the official MCP Registry (`registry.modelcontextprotocol.io`).

### Changed

- Setup examples in `mcp/README.md` and the Antigravity CLI MCP guide now pin `agy-powerline-mcp@0.1.2`.

## [0.1.1] - 2026-12-16

### Changed

- README setup now pins `agy-powerline-mcp@0.1.1` and says how to check the server with `agy mcp list` and a tool call.
- README documents `agy mcp add agy-powerline -- npx -y agy-powerline-mcp@0.1.1` as a second setup option, tested with `agy` 1.5.32.

## [0.1.0] - 2026-12-16

### Added

- Read-only MCP stdio server (`agy-powerline-mcp`) backed by `@modelcontextprotocol/server` v2 and the `agy-powerline` programmatic API (`3.1.0`) and JSON Schemas (`agy-powerline/schemas`).
- Five read-only tools with strict JSON Schema input validation, explicit read-only annotations, `outputSchema`, and dual `structuredContent` + JSON text responses:
  - `get_statusline_config`
  - `list_widgets` (compact catalog by default; detailed option descriptors when `id` is supplied)
  - `get_themes_catalog`
  - `get_usage_report` (Node.js 22.13+ for SQLite history; read-only without cache writes)
  - `get_diagnostics` (non-spawning, redacted, no problem log entries)
- Clean shutdown on stdin EOF, `SIGINT`, and `SIGTERM`, with `stdout` reserved exclusively for MCP JSON-RPC messages and errors routed to `stderr`.
