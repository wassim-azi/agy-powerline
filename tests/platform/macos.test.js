// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const os = require("os");
const path = require("path");
const {
  record,
  PAYLOAD,
  NODE,
  stageInstall,
  spawnCapture,
  looksRendered,
  which,
} = require("../helpers");
const { statuslineCommand, writeUnixLauncher } = require("../../src/lib/paths");
const { testUnixLauncher, testUnixInit } = require("./unix-launcher");

// The user's login shell is often zsh; agy itself runs the command with sh.
async function testMacZsh() {
  if (!which("/bin/zsh")) {
    return;
  }
  const dir = stageInstall(path.join(os.tmpdir(), "agy powerline verify mac"));
  writeUnixLauncher(dir, NODE);
  const zsh = await spawnCapture("/bin/zsh", ["-c", statuslineCommand(dir)], PAYLOAD);
  record(
    "macOS /bin/zsh runs statusline.sh",
    zsh.code === 0 && looksRendered(zsh.stdout),
    zsh.code !== 0 ? zsh.stderr.trim() : `exit ${zsh.code}`
  );
}

async function run() {
  if (process.platform !== "darwin") {
    record("macOS test suite", true, "skipped (not running on darwin)");
    return;
  }
  await testUnixLauncher("macOS");
  await testMacZsh();
  await testUnixInit("macOS");
}

module.exports = { run };
