// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const { record } = require("../helpers");
const { testUnixLauncher, testUnixInit } = require("./unix-launcher");

async function run() {
  if (process.platform !== "linux") {
    record("Linux test suite", true, "skipped (not running on linux)");
    return;
  }
  await testUnixLauncher("Linux");
  await testUnixInit("Linux");
}

module.exports = { run };
