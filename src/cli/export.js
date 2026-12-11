// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const path = require("path");
const { readConfigFile, mergeConfig, setConfigDir } = require("../lib/shared");
const { CONFIG_SCHEMA_URL } = require("../lib/config");
const { resolveInstallDir, writeFileAtomic, PRIVATE_FILE_MODE } = require("../lib/paths");
const { buildShareUrl, SHARE_BASE_URL, MAX_SHARE_URL_LENGTH } = require("../lib/share-link");
const { visible } = require("../lib/config-check");
const { printInvalidConfig } = require("./config-guard");
const { version } = require("../../package.json");

const DIM = "\x1b[2m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const RESET = "\x1b[0m";

// The config as the bar reads it, with the release that wrote it first, so an
// import can tell a file from a newer release, and the schema editors check it with.
function exportDocument(config) {
  return { agyPowerline: { version }, $schema: CONFIG_SCHEMA_URL, ...mergeConfig(config) };
}

function execCommands(config) {
  return (config.widgets || [])
    .filter((widget) => widget.id === "exec" && String(widget.cmd || "").trim())
    .map((widget) => String(widget.cmd));
}

async function exportCommand(file, options = {}) {
  if (options.link && file) {
    console.error(
      `${RED}error${RESET} --link prints a share link to stdout and can't be combined with a file path.`
    );
    process.exitCode = 1;
    return;
  }
  if (options.link && options.force) {
    console.error(
      `${RED}error${RESET} --force only applies when writing to a file, not with --link.`
    );
    process.exitCode = 1;
    return;
  }

  const installDir = resolveInstallDir();
  if (!installDir) {
    return;
  }

  setConfigDir(installDir);
  const { config, error } = readConfigFile();
  if (error) {
    // Exporting the defaults would look like a backup of the user's bar.
    printInvalidConfig(error);
    process.exitCode = 1;
    return;
  }

  if (options.link) {
    const share = buildShareUrl(config, SHARE_BASE_URL);
    process.stdout.write(`${share.url}\n`);

    // Notes go to stderr so `export --link | pbcopy` keeps stdout pure.
    if (share.tooLong) {
      console.error(
        `${YELLOW}note${RESET} The link is ${share.length} characters (over ${MAX_SHARE_URL_LENGTH}); some chat apps and browsers cut long links. Use ${DIM}npx agy-powerline export <file>${RESET} instead.`
      );
    }
    const commands = execCommands(config);
    if (commands.length) {
      console.error(
        `${YELLOW}note${RESET} The link carries ${commands.length} exec widget command${commands.length === 1 ? "" : "s"}; check ${commands.length === 1 ? "it" : "them"} before sharing (recipients will be asked before ${commands.length === 1 ? "it runs" : "they run"}):`
      );
      commands.forEach((cmd) => console.error(`  ${CYAN}${visible(cmd)}${RESET}`));
    }
    if (config.clock?.timeZone) {
      console.error(
        `${YELLOW}note${RESET} The link includes clock.timeZone (${visible(config.clock.timeZone)}).`
      );
    }
    return;
  }

  const body = JSON.stringify(exportDocument(config), null, 2) + "\n";

  if (file) {
    const target = path.resolve(String(file));
    let existing = null;
    try {
      existing = fs.statSync(target);
    } catch {
      // Nothing there yet.
    }
    if (existing?.isDirectory()) {
      console.error(`${RED}error${RESET} ${target} is a folder. Name a file to write.`);
      process.exitCode = 1;
      return;
    }
    if (existing && !options.force) {
      console.error(`${RED}error${RESET} ${target} already exists. Pass --force to replace it.`);
      process.exitCode = 1;
      return;
    }
    // Owner-only, like the config itself: it can hold your commands.
    writeFileAtomic(target, body, { mode: PRIVATE_FILE_MODE });
    console.error(`${GREEN}✔${RESET} Config exported to ${DIM}${target}${RESET}`);
  } else {
    process.stdout.write(body);
  }

  // Notes go to stderr, so `export > file` keeps the JSON clean.
  const commands = execCommands(config).length;
  if (commands) {
    console.error(
      `${YELLOW}note${RESET} The export holds ${commands} exec widget command${commands === 1 ? "" : "s"}; check ${commands === 1 ? "it" : "them"} before sharing the file.`
    );
  }
}

module.exports = {
  exportCommand,
  exportDocument,
};
