// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  resolveInstallDir,
  AGY_SETTINGS,
  statuslineCommand,
  ourRenderFlags,
  previousStatuslineCommand,
  launcherPath,
  launcherNode,
  readInstallMeta,
  readAgySettings,
  isWsl,
  isWindowsNodeOnWsl,
  windowsNodeOnWslMessage,
  cmdBreakingChars,
  cmdBreakingMessage,
} = require("../lib/paths");
const {
  sampleData,
  renderStatusline,
  loadConfig,
  readConfigFile,
  setConfigDir,
} = require("../lib/shared");
const { currentUserAndHost } = require("../lib/session");
const { runStatuslineCommand } = require("../lib/run");
const { detectColorDepth, isTruthyFlag } = require("../lib/colors");
const { readLog, getLogPath } = require("../lib/log");
const { USAGE_PERIODS, usageAvailable } = require("../lib/usage");
const { matchLanguage, SUPPORTED_LANGUAGES } = require("../lib/i18n");
const {
  visible,
  overageIssues,
  pricingIssues,
  widgetOptionIssues,
  droppedSettings,
} = require("../lib/config-check");
const { version } = require("../../package.json");

const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const RESET = "\x1b[0m";

function line(label, value) {
  const pad = label.padEnd(14);
  console.log(`  ${DIM}${pad}${RESET}${value}`);
}

// Markdown output gets pasted into public issues, so the home folder (and
// with it the username) becomes ~, wherever it appears.
function tildify(text) {
  const home = os.homedir();
  if (!home || home.length < 4) {
    return String(text);
  }
  let out = String(text);
  for (const variant of [home, home.replace(/\\/g, "/")]) {
    out = out.split(variant).join("~");
  }
  return out;
}

// The bar preview can hold the host widget's user@host, and doctor output
// gets pasted into issues: the names become user and host.
function maskHost(text, { username, hostname } = currentUserAndHost()) {
  let out = String(text);
  if (!hostname) {
    return out;
  }
  if (username) {
    out = out.split(`${username}@${hostname}`).join("user@host");
  }
  const escaped = hostname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return out.replace(new RegExp(`(^|[^\\w.-])${escaped}(?![\\w.-])`, "g"), "$1host");
}

function stripAnsi(text) {
  return String(text).replace(/\x1b\[[0-9;]*m/g, "");
}

function renderOverridesInCommand(command) {
  const names = [];
  const pattern =
    /(?:^|\s)--(preset|layout|theme|caps|gradient|language)(?:(?:\s*=\s*|\s+)(?:"([^"]*)"|'([^']*)'|([^\s-][^\s]*)))?/g;

  for (const match of String(command).matchAll(pattern)) {
    const value = match[2] ?? match[3] ?? match[4] ?? "(missing)";
    const safeValue = value.replace(/[^A-Za-z0-9_.#-]/g, "?").slice(0, 64);
    names.push(`--${match[1]} ${safeValue}`);
  }

  return names.join(", ");
}

async function doctorCommand(options = {}) {
  const installDir = resolveInstallDir();
  const meta = readInstallMeta(installDir);
  const settings = readAgySettings();
  const expected = fs.existsSync(path.join(installDir, "statusline.js"))
    ? statuslineCommand(installDir)
    : "";
  const configured = settings?.statusLine?.command || "";
  const configuredOverrides = renderOverridesInCommand(configured);
  const wsl = isWsl();
  const windowsNode = isWindowsNodeOnWsl();
  const colorDepth = detectColorDepth(process.env);
  const term = process.env.TERM || "(unset)";
  const colorterm = process.env.COLORTERM || "(unset)";
  // The Node the launcher starts: the one saved by init, or one from PATH.
  const hasLauncher = fs.existsSync(launcherPath(installDir));
  const nodeFound = hasLauncher && meta?.node ? launcherNode(meta.node) : undefined;
  const nodeShown =
    nodeFound === undefined ? "" : nodeFound ? nodeFound.path : "none (no Node.js found)";

  if (options && options.markdown) {
    console.log("### System & Environment Diagnostics");
    console.log();
    console.log("| Property | Value |");
    console.log("| :--- | :--- |");
    console.log(`| **CLI Version** | \`v${version}\` |`);
    console.log(`| **Platform** | \`${process.platform}${wsl ? " (WSL)" : ""}\` |`);
    console.log(`| **Node.js** | \`${process.version}\` (\`${tildify(process.execPath)}\`) |`);
    console.log(`| **TERM** | \`${term}\` |`);
    console.log(`| **COLORTERM** | \`${colorterm}\` |`);
    console.log(`| **Color Depth** | \`${colorDepth}\` |`);
    console.log(`| **Install Dir** | \`${tildify(installDir)}\` |`);
    if (nodeShown) {
      const source = nodeFound?.fromPath ? " (from PATH; saved Node is gone)" : "";
      console.log(`| **Launcher Node** | \`${tildify(nodeShown)}\`${source} |`);
    }
    console.log(
      `| **Statusline Command** | \`${configured ? tildify(configured) : "(missing)"}\` |`
    );
    if (configuredOverrides) {
      console.log(`| **Render Overrides** | \`${configuredOverrides}\` |`);
    }
    console.log(
      `| **Stack with Default** | \`${settings?.statusLine?.stack_with_default ? "true" : "false"}\` |`
    );
    console.log(
      `| **Enabled** | \`${settings?.statusLine?.enabled === false ? "false" : "true"}\` |`
    );
    console.log();
    console.log("```text");
    console.log("Glyph Test:     󰊤 ⚡ 💻 🌿 ⏳ 💾");
    console.log("```");
    console.log();
    return;
  }

  console.log();
  console.log(`${BOLD} agy-powerline doctor${RESET} ${DIM}v${version}${RESET}`);
  console.log();
  line("platform", `${process.platform}${wsl ? " (WSL)" : ""}`);
  line("node", `${process.version} (${process.execPath})`);
  line("term", `${term} (colorterm: ${colorterm})`);
  line("colors", `${colorDepth}`);
  line("glyphs test", `    󰊤 ⚡ 💻 🌿 ⏳ 💾`);
  line("install dir", installDir);
  line("config", path.join(installDir, "statusline.config.json"));
  line("settings", AGY_SETTINGS);
  line("command", configured || `${DIM}(missing)${RESET}`);
  if (nodeShown) {
    line("launcher node", nodeShown);
  }
  if (configuredOverrides) {
    line("overrides", configuredOverrides);
  }
  const logEntries = readLog(getLogPath(installDir)).length;
  line(
    "problem log",
    logEntries
      ? `${YELLOW}${logEntries} ${logEntries === 1 ? "entry" : "entries"}${RESET} (run npx agy-powerline report)`
      : "empty"
  );
  if (settings?.statusLine?.stack_with_default) {
    line("stacked", `${CYAN}yes${RESET} (rendered below Antigravity default statusline)`);
  }
  if (typeof settings?.statusLine?.padding === "number") {
    line("padding", `${settings.statusLine.padding} blank line(s)`);
  }

  let failed = 0;

  if (windowsNode) {
    failed += 1;
    console.log();
    console.log(`${RED} Windows Node on WSL${RESET}`);
    console.log(windowsNodeOnWslMessage());
  }

  setConfigDir(installDir);
  const configState = readConfigFile();
  if (configState.error) {
    failed += 1;
    console.log();
    console.log(`${RED} statusline.config.json is not valid JSON.${RESET}`);
    console.log(`  ${DIM}${configState.error}${RESET}`);
    console.log("  The bar shows the defaults until you fix the file or delete it.");
  }

  // Not a failure: the widgets just hide.
  if (configState.config.widgets.some((widget) => USAGE_PERIODS[widget.id]) && !usageAvailable()) {
    console.log();
    console.log(
      `${YELLOW} usage widgets need Node 22.13 or newer${RESET} (this is ${process.version}).`
    );
    console.log(
      "  tokensToday/Week/Month, tokensCycle, costToday/Week/Month, and costCycle stay hidden until Node is updated."
    );
  }

  // Not a failure either: the bar shows English.
  const language = configState.raw?.language;
  if (language !== undefined && !matchLanguage(language)) {
    const shown = String(language)
      .replace(/[^A-Za-z0-9_-]/g, "?")
      .slice(0, 32);
    console.log();
    console.log(`${YELLOW} language "${shown}" isn't available${RESET}, so the bar shows English.`);
    console.log(`  Available: ${SUPPORTED_LANGUAGES.join(", ")}`);
  }

  // Not a failure: the bar leaves these out and shows the rest. Overage and
  // pricing problems have their own sections below.
  const raw = configState.error ? undefined : configState.raw;
  const badOverage = raw === undefined ? [] : overageIssues(raw);
  const badPricing = raw === undefined ? [] : pricingIssues(raw);
  if (raw !== undefined) {
    const shownBelow = new Set([...badOverage, ...badPricing.map(visible)]);
    const unusable = [
      ...droppedSettings(raw).filter((issue) => !shownBelow.has(issue)),
      ...widgetOptionIssues(raw),
    ];
    if (unusable.length) {
      console.log();
      console.log(
        `${YELLOW} settings the bar can't use${RESET} (it leaves them out and shows the rest):`
      );
      for (const issue of unusable) {
        console.log(`  ${issue}`);
      }
    }
  }

  if (badOverage.length) {
    console.log();
    console.log(`${YELLOW} budget overage warning${RESET} (ignored by the bar):`);
    for (const issue of badOverage) {
      console.log(`  ${issue}`);
    }
  }

  if (badPricing.length) {
    console.log();
    console.log(`${YELLOW} pricing override warning${RESET} (invalid entries are ignored):`);
    for (const issue of badPricing) {
      console.log(`  ${issue}`);
    }
  }

  const breaking = cmdBreakingChars(installDir);
  if (breaking.length) {
    failed += 1;
    console.log();
    console.log(`${RED} The install folder breaks the Windows statusline command.${RESET}`);
    console.log(`  ${cmdBreakingMessage(breaking)}`);
  }

  // Not a failure: the switch is meant for one session, but a forgotten export
  // keeps the bar off in every agy started from this terminal.
  const disabled = isTruthyFlag(process.env.AGY_POWERLINE_DISABLE);
  if (disabled) {
    console.log();
    console.log(
      `${YELLOW} AGY_POWERLINE_DISABLE is set in this terminal${RESET}, so agy started from it shows no bar.`
    );
    console.log(
      "  Unset it to show the bar (bash/zsh: unset AGY_POWERLINE_DISABLE; PowerShell: Remove-Item Env:AGY_POWERLINE_DISABLE)."
    );
  }

  if (settings?.statusLine?.enabled === false) {
    failed += 1;
    console.log();
    console.log(
      `${RED} statusLine.enabled is false in settings.json, so Antigravity does not run the bar.${RESET}`
    );
    console.log("  Set it to true or remove it (npx agy-powerline init --yes does it for you).");
  }

  if (nodeFound === null) {
    failed += 1;
    console.log();
    console.log(`${RED} The launcher finds no Node.js, so the bar stays empty.${RESET}`);
    console.log(`  Node saved at install: ${meta.node} (gone), and no node on PATH.`);
    console.log("  Install Node.js 20 or newer, then run: npx agy-powerline");
  } else if (nodeFound?.fromPath) {
    console.log();
    console.log(`${YELLOW} The Node saved at install is gone:${RESET} ${meta.node}`);
    console.log(`  The launcher uses ${nodeFound.path} from PATH instead.`);
    console.log("  To save it, run: npx agy-powerline");
  }

  if (meta?.version && meta.version !== version) {
    console.log();
    console.log(
      `${YELLOW} Installed scripts are v${meta.version}; this CLI is v${version}.${RESET}`
    );
    console.log("  Re-run: npx agy-powerline init --yes");
  }

  if (!fs.existsSync(path.join(installDir, "statusline.js"))) {
    failed += 1;
    console.log();
    console.log(`${RED} No statusline.js in the install dir.${RESET}`);
    console.log("  Run: npx agy-powerline init --yes");
  } else if (configured && expected && ourRenderFlags(configured, installDir) === null) {
    console.log();
    console.log(`${YELLOW} settings.json command does not match this install.${RESET}`);
    console.log(`  expected  ${expected}`);
    console.log(`  actual    ${configured}`);
  } else if (configured && expected && previousStatuslineCommand(configured, installDir)) {
    console.log();
    console.log(`${YELLOW} settings.json starts Node directly, without the launcher.${RESET}`);
    console.log("  The bar goes blank if that Node is removed. Run: npx agy-powerline init --yes");
  }

  if (!configured) {
    failed += 1;
    console.log();
    console.log(`${RED} No statusLine.command in settings.json.${RESET}`);
    console.log("  Run: npx agy-powerline init --yes");
    console.log(`  (or inside Antigravity TUI: /statusline ${expected})`);
  }

  const command = configured || expected;

  if (command && fs.existsSync(path.join(installDir, "statusline.js"))) {
    setConfigDir(installDir);
    const payload = JSON.stringify(sampleData());
    const started = Date.now();
    // Checks the install itself, as if the variable were not set.
    const env = { ...process.env };
    delete env.AGY_POWERLINE_DISABLE;
    const result = await runStatuslineCommand(command, payload, { env });
    const ms = Date.now() - started;
    const preview = stripAnsi(result.stdout).split(/\r?\n/).filter(Boolean)[0] || "";

    console.log();
    if (result.code === 0 && /[A-Za-z]/.test(preview)) {
      line("spawn", `${GREEN}ok${RESET} (${ms}ms)`);
      // The flex separator pads to the terminal width; shrink those gaps so
      // the widgets fit in the preview on wide terminals.
      line("output", maskHost(preview.replace(/ {3,}/g, "  ")).slice(0, 120));
    } else {
      failed += 1;
      line("spawn", `${RED}failed${RESET} exit ${result.code} (${ms}ms)`);
      if (result.stderr.trim()) {
        console.log(`  ${DIM}${result.stderr.trim().slice(0, 400)}${RESET}`);
      }
    }

    const local = renderStatusline(sampleData(), loadConfig());
    if (!local) {
      failed += 1;
      console.log(`${RED} Local renderer returned empty output.${RESET}`);
    }
  }

  console.log();
  if (failed) {
    console.log(`${RED} ${failed} issue${failed === 1 ? "" : "s"}${RESET}`);
    process.exitCode = 1;
  } else {
    console.log(`${GREEN} ok${RESET}`);
  }
  console.log();
}

module.exports = {
  doctorCommand,
  maskHost,
};
