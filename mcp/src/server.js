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
  TOOL_SPECS,
  READ_ONLY_ANNOTATIONS,
  createServer,
  startStdioServer,
  logStderrError,
};
