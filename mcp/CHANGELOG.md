# Changelog

All notable changes to `agy-powerline-mcp` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - Unreleased

### Added

- Read-only MCP stdio server (`agy-powerline-mcp`) backed by `@modelcontextprotocol/server` v2 and the `agy-powerline` programmatic API (`3.1.0`) and JSON Schemas (`agy-powerline/schemas`).
- Five read-only tools with strict JSON Schema input validation, explicit read-only annotations, `outputSchema`, and dual `structuredContent` + JSON text responses:
  - `get_statusline_config`
  - `list_widgets` (compact catalog by default; detailed option descriptors when `id` is supplied)
  - `get_themes_catalog`
  - `get_usage_report` (Node.js 22.13+ for SQLite history; read-only without cache writes)
  - `get_diagnostics` (non-spawning, redacted, no problem log entries)
- Clean shutdown on stdin EOF, `SIGINT`, and `SIGTERM`, with `stdout` reserved exclusively for MCP JSON-RPC messages and errors routed to `stderr`.
