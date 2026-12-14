// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Verifies that an installed `agy-powerline` package exposes every Phase 1 API
// function and matching `API_SCHEMAS` entry required by `agy-powerline-mcp`.
// Usage: node scripts/mcp/verify-root-api.js <install-dir>

const path = require("path");
const { createRequire } = require("module");

const REQUIRED_API_NAMES = [
  "getStatuslineConfig",
  "getAvailableWidgets",
  "getThemesCatalog",
  "getUsageReport",
  "runDiagnostics",
];

function verifyRootApi(installDir) {
  if (!installDir || typeof installDir !== "string") {
    throw new Error("Usage: node scripts/mcp/verify-root-api.js <install-dir>");
  }

  const req = createRequire(path.join(path.resolve(installDir), "package.json"));
  const api = req("agy-powerline");
  const { API_SCHEMAS } = req("agy-powerline/schemas");

  for (const name of REQUIRED_API_NAMES) {
    if (typeof api[name] !== "function") {
      throw new Error(`Published agy-powerline is missing required function: ${name}`);
    }
    if (!API_SCHEMAS || typeof API_SCHEMAS[name] !== "object" || API_SCHEMAS[name] === null) {
      throw new Error(`Published agy-powerline/schemas is missing API_SCHEMAS.${name}`);
    }
  }

  let version = "unknown";
  try {
    version = req("agy-powerline/package.json").version || version;
  } catch {}
  return { version, count: REQUIRED_API_NAMES.length };
}

if (require.main === module) {
  try {
    const result = verifyRootApi(process.argv[2]);
    console.log(
      `Verified published agy-powerline@${result.version} API and schemas (${result.count}/${result.count})`
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

module.exports = {
  REQUIRED_API_NAMES,
  verifyRootApi,
};
