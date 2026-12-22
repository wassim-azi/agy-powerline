// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { McpServer } = require("@modelcontextprotocol/server");
const { serveStdio } = require("@modelcontextprotocol/server/stdio");
const pkg = require("../package.json");
const {
  registerTools,
  TOOL_SPECS,
  READ_ONLY_ANNOTATIONS,
  sanitizeErrorMessage,
} = require("./tools");

// Sent once when a client connects. It covers only what the tool descriptions can't say:
// how the tools work together and what this server never does.
const SERVER_INSTRUCTIONS = [
  "Read-only tools for agy-powerline, the statusline for Google's Antigravity CLI (agy).",
  "To suggest a statusline change, call get_statusline_config first, then list_widgets without an id to find a widget, then list_widgets with that id to see its options.",
  "When the statusline is missing or looks wrong, start with get_diagnostics.",
  "This server can't change anything: to edit the statusline, the user runs `npx agy-powerline` in a terminal.",
  "get_usage_report covers local Antigravity CLI conversations only, its costs are estimates, and other calls wait up to 5 seconds while it reads them.",
].join(" ");

function createServer(options = {}) {
  const server = new McpServer(
    {
      name: pkg.name,
      version: pkg.version,
    },
    {
      capabilities: {
        tools: {},
      },
      instructions: SERVER_INSTRUCTIONS,
    }
  );
  registerTools(server, options.api);
  return server;
}

function logStderrError(error) {
  const detail = sanitizeErrorMessage(error instanceof Error ? error.message : String(error));
  process.stderr.write(`[agy-powerline-mcp] ${detail}\n`);
}

function startStdioServer(options = {}) {
  const handle = serveStdio(() => createServer(options), {
    transport: options.transport,
    onerror: options.onerror || logStderrError,
  });
  return handle;
}

module.exports = {
  SERVER_NAME: pkg.name,
  SERVER_VERSION: pkg.version,
  SERVER_INSTRUCTIONS,
  TOOL_SPECS,
  READ_ONLY_ANNOTATIONS,
  createServer,
  startStdioServer,
  logStderrError,
};
