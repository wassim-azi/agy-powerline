#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { startStdioServer } = require("../src/server");
const { sanitizeErrorMessage } = require("../src/tools");

const handle = startStdioServer();

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  handle.close().catch((error) => {
    const detail = sanitizeErrorMessage(error instanceof Error ? error.message : String(error));
    process.stderr.write(`[agy-powerline-mcp] shutdown error: ${detail}\n`);
    process.exitCode = 1;
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
