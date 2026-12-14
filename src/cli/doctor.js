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
  getConfigDir,
  setConfigDir,
} = require("../lib/shared");
const { currentUserAndHost } = require("../lib/session");
const { runStatuslineCommand } = require("../lib/run");
const { detectColorDepth, isTruthyFlag } = require("../lib/colors");
const { readLog, getLogPath, redact: redactText, jsonErrorMessage } = require("../lib/log");
const { USAGE_PERIODS, usageAvailable } = require("../lib/usage");
const { matchLanguage, SUPPORTED_LANGUAGES } = require("../lib/i18n");
const {
  visible,
  overageIssues,
  pricingIssues,
  safePricingIssues,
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

function sanitizeLanguageDisplay(language) {
  return String(language)
    .replace(/[^A-Za-z0-9_-]/g, "?")
    .slice(0, 32);
}

// Redacts config read/parse errors for structured outputs: JSON parse errors
// keep only line/column/position (newer Node versions quote invalid JSON
// snippets), while I/O errors are passed through log.redact().
function sanitizeConfigError(error) {
  if (!error) {
    return null;
  }
  const text = String(error);
  if (text === "top-level value is not an object") {
    return text;
  }
  if (/JSON/i.test(text) || /position \d+|line \d+ column \d+/i.test(text)) {
    return jsonErrorMessage(text);
  }
  return redactText(text);
}

// Collects all diagnostic checks into a structured, JSON-serializable report.
// `includeSpawn: false` guarantees read-only operation without running user
// `exec` widgets; `redact: true` tildifies local paths and masks user@host.
async function collectDoctorReport(options = {}) {
  const env = options.env || process.env;
  const installDir = options.installDir || resolveInstallDir();
  const includeSpawn = options.includeSpawn !== false;
  const includeProblemLog = Boolean(options.includeProblemLog);
  const shouldRedact = Boolean(options.redact);
  const formatPath = (value) => (shouldRedact ? tildify(value) : value);

  const meta = readInstallMeta(installDir);
  const settingsPath = options.settingsPath || AGY_SETTINGS;
  let settings;
  if (options.settingsPath) {
    try {
      settings = JSON.parse(fs.readFileSync(settingsPath, "utf8").replace(/^\uFEFF/, ""));
    } catch {
      settings = null;
    }
  } else {
    settings = readAgySettings();
  }
  const hasStatuslineScript = fs.existsSync(path.join(installDir, "statusline.js"));
  const expected = hasStatuslineScript ? statuslineCommand(installDir) : "";
  const configured = settings?.statusLine?.command || "";
  const configuredOverrides = renderOverridesInCommand(configured);
  const wsl = isWsl({ env });
  const windowsNode = isWindowsNodeOnWsl({ env });
  const colorDepth = detectColorDepth(env);
  const term = env.TERM || "(unset)";
  const colorterm = env.COLORTERM || "(unset)";
  const sqliteAvailable = usageAvailable();

  // The Node the launcher starts: the one saved by init, or one from PATH.
  const hasLauncher = fs.existsSync(launcherPath(installDir));
  const nodeFound = hasLauncher && meta?.node ? launcherNode(meta.node) : undefined;
  const logEntries = readLog(getLogPath(installDir));

  const prevConfigDir = getConfigDir();
  let configState;
  let localConfig;
  try {
    setConfigDir(installDir);
    configState = readConfigFile();
    localConfig = loadConfig();
  } finally {
    setConfigDir(prevConfigDir);
  }

  const missingUsageSqlite =
    configState.config.widgets.some((widget) => USAGE_PERIODS[widget.id]) && !sqliteAvailable;
  const rawLanguage = configState.raw?.language;
  const unsupportedLanguage =
    rawLanguage !== undefined && !matchLanguage(rawLanguage)
      ? sanitizeLanguageDisplay(rawLanguage)
      : null;

  const raw = configState.error ? undefined : configState.raw;
  const badOverage = raw === undefined ? [] : overageIssues(raw, { safe: shouldRedact });
  const badPricing =
    raw === undefined ? [] : shouldRedact ? safePricingIssues(raw) : pricingIssues(raw);
  let unusableSettings = [];
  if (raw !== undefined) {
    const shownBelow = new Set([...badOverage, ...badPricing.map(visible)]);
    unusableSettings = [
      ...droppedSettings(raw, { safe: shouldRedact }).filter((issue) => !shownBelow.has(issue)),
      ...widgetOptionIssues(raw, { safe: shouldRedact }),
    ];
  }

  const breaking = cmdBreakingChars(installDir);
  const disabled = isTruthyFlag(env.AGY_POWERLINE_DISABLE);
  const enabledInSettings = settings?.statusLine?.enabled !== false;
  const matchesInstall = Boolean(
    configured && expected && ourRenderFlags(configured, installDir) !== null
  );
  const legacyDirectNode = Boolean(
    configured && expected && previousStatuslineCommand(configured, installDir)
  );
  const versionMismatch = Boolean(meta?.version && meta.version !== version);

  const checks = [];
  let failed = 0;
  let warnings = 0;
  const addCheck = (id, status, summary, fix = null) => {
    if (status === "fail") {
      failed += 1;
    } else if (status === "warn") {
      warnings += 1;
    }
    checks.push({ id, status, summary, fix });
  };

  if (windowsNode) {
    addCheck(
      "wsl_node",
      "fail",
      "Windows Node.js binary is running inside WSL.",
      "Install Linux Node.js 20+ inside WSL and re-run: npx agy-powerline init --yes"
    );
  } else {
    addCheck(
      "node_runtime",
      sqliteAvailable ? "pass" : "warn",
      sqliteAvailable
        ? `Node.js ${process.version} (core bar and node:sqlite usage analytics supported).`
        : `Node.js ${process.version} (core bar supported; Node.js 22.13+ required for usage analytics).`,
      sqliteAvailable ? null : "Upgrade to Node.js 22.13+ to enable local SQLite usage history."
    );
  }

  const configError = configState.error
    ? shouldRedact
      ? sanitizeConfigError(configState.error)
      : configState.error
    : null;

  if (configError) {
    addCheck(
      "config_json",
      "fail",
      `statusline.config.json is not valid JSON (${configError}).`,
      "Fix the JSON syntax or restore a backup before saving changes."
    );
  } else {
    addCheck(
      "config_json",
      "pass",
      configState.exists
        ? "statusline.config.json is valid JSON."
        : "No custom statusline.config.json (using defaults)."
    );
  }

  if (missingUsageSqlite) {
    addCheck(
      "usage_widgets_sqlite",
      "warn",
      `Usage widgets are configured but Node.js ${process.version} lacks node:sqlite (22.13+ required).`,
      "Upgrade to Node.js 22.13+ to display tokensToday/Week/Cycle/Month and cost widgets."
    );
  }

  if (unsupportedLanguage) {
    addCheck(
      "config_language",
      "warn",
      `Language "${unsupportedLanguage}" is not supported; falling back to English.`,
      `Use one of: ${SUPPORTED_LANGUAGES.join(", ")}`
    );
  }

  if (unusableSettings.length) {
    addCheck(
      "config_settings",
      "warn",
      `${unusableSettings.length} unusable config setting(s) ignored by the bar.`,
      "Review unusableSettings in statusline.config.json."
    );
  }

  if (badOverage.length) {
    addCheck(
      "config_overage",
      "warn",
      `${badOverage.length} invalid budget overage option(s) ignored by the bar.`,
      "Fix overage threshold entries in statusline.config.json."
    );
  }

  if (badPricing.length) {
    addCheck(
      "config_pricing",
      "warn",
      `${badPricing.length} invalid pricing override entry/entries ignored.`,
      "Fix pricing entries in statusline.config.json."
    );
  }

  if (breaking.length) {
    addCheck(
      "install_path_windows",
      "fail",
      `Install folder breaks the Windows statusline command (${breaking.join(" ")}).`,
      cmdBreakingMessage(breaking)
    );
  }

  if (disabled) {
    addCheck(
      "env_disabled",
      "warn",
      "AGY_POWERLINE_DISABLE is set in this terminal, suppressing the statusline.",
      "Unset AGY_POWERLINE_DISABLE to re-enable the bar."
    );
  }

  if (!enabledInSettings) {
    addCheck(
      "settings_enabled",
      "fail",
      "statusLine.enabled is false in Antigravity settings.json.",
      "Run npx agy-powerline init --yes or /statusline enable inside agy."
    );
  }

  if (nodeFound === null) {
    addCheck(
      "launcher_node",
      "fail",
      "Launcher cannot find Node.js (saved Node is gone and no node is on PATH).",
      "Install Node.js 20+ and run: npx agy-powerline init --yes"
    );
  } else if (nodeFound?.fromPath) {
    addCheck(
      "launcher_node",
      "warn",
      `Saved Node at install (${formatPath(meta.node)}) is gone; launcher falls back to PATH (${formatPath(nodeFound.path)}).`,
      "Re-run npx agy-powerline init --yes to save the current Node path."
    );
  }

  if (versionMismatch) {
    addCheck(
      "installed_version",
      "warn",
      `Installed scripts are v${meta.version}; this CLI is v${version}.`,
      "Re-run: npx agy-powerline init --yes"
    );
  }

  if (!hasStatuslineScript) {
    addCheck(
      "statusline_script",
      "fail",
      "No statusline.js found in the install directory.",
      "Run: npx agy-powerline init --yes"
    );
  } else if (configured && expected && !matchesInstall) {
    addCheck(
      "settings_command_match",
      "warn",
      "settings.json statusLine.command does not match this install.",
      "Run npx agy-powerline init --yes if you want agy to use this install."
    );
  } else if (legacyDirectNode) {
    addCheck(
      "settings_command_launcher",
      "warn",
      "settings.json invokes Node directly without the launcher script.",
      "Run npx agy-powerline init --yes to switch to the resilient launcher."
    );
  } else if (configured) {
    addCheck(
      "statusline_script",
      "pass",
      "statusline.js is installed and wired into settings.json."
    );
  }

  if (!configured) {
    addCheck(
      "settings_command",
      "fail",
      "No statusLine.command configured in Antigravity settings.json.",
      "Run: npx agy-powerline init --yes"
    );
  }

  let spawn = null;
  const command = configured || expected;
  if (includeSpawn && command && hasStatuslineScript) {
    const payload = JSON.stringify(sampleData());
    const started = Date.now();
    // Checks the install itself, as if the variable were not set.
    const spawnEnv = { ...env };
    delete spawnEnv.AGY_POWERLINE_DISABLE;
    const result = await runStatuslineCommand(command, payload, { env: spawnEnv });
    const durationMs = Date.now() - started;
    const preview = stripAnsi(result.stdout).split(/\r?\n/).filter(Boolean)[0] || "";
    const spawnOk = result.code === 0 && /[A-Za-z]/.test(preview);
    const maskedOutput = spawnOk ? maskHost(preview.replace(/ {3,}/g, "  ")).slice(0, 120) : "";
    const rawStderr = result.stderr.trim().slice(0, 400);
    const stderr = shouldRedact && rawStderr ? redactText(rawStderr) : rawStderr;

    const prevDirForRender = getConfigDir();
    let localRenderOk;
    try {
      setConfigDir(installDir);
      localRenderOk = Boolean(renderStatusline(sampleData(), localConfig));
    } finally {
      setConfigDir(prevDirForRender);
    }

    spawn = {
      ok: spawnOk,
      exitCode: result.code,
      durationMs,
      output: maskedOutput,
      stderr,
      localRenderOk,
    };

    if (spawnOk) {
      addCheck("spawn", "pass", `Statusline spawned cleanly in ${durationMs}ms.`);
    } else {
      addCheck(
        "spawn",
        "fail",
        `Statusline spawn failed (exit ${result.code}, ${durationMs}ms).`,
        "Inspect stderr and launcher node configuration."
      );
    }

    if (!localRenderOk) {
      addCheck(
        "local_render",
        "fail",
        "Local renderer returned empty output.",
        "Check statusline.config.json widgets and theme settings."
      );
    }
  }

  const status = failed > 0 ? "fail" : warnings > 0 ? "warn" : "ok";

  return {
    status,
    cliVersion: version,
    installedVersion: meta?.version || null,
    platform: process.platform,
    isWsl: wsl,
    windowsNodeOnWsl: windowsNode,
    nodeVersion: process.version,
    nodePath: formatPath(process.execPath),
    sqliteAvailable,
    term,
    colorterm,
    colorDepth,
    installDir: formatPath(installDir),
    configPath: formatPath(path.join(installDir, "statusline.config.json")),
    settingsPath: formatPath(settingsPath),
    hasStatuslineScript,
    hasLauncher,
    launcherNode:
      nodeFound === undefined
        ? null
        : nodeFound
          ? { path: formatPath(nodeFound.path), fromPath: Boolean(nodeFound.fromPath) }
          : { path: null, fromPath: false, missing: true },
    settings: {
      command: configured ? formatPath(configured) : "",
      expectedCommand: expected ? formatPath(expected) : "",
      overrides: configuredOverrides,
      stackWithDefault: Boolean(settings?.statusLine?.stack_with_default),
      padding:
        typeof settings?.statusLine?.padding === "number" ? settings.statusLine.padding : null,
      enabled: enabledInSettings,
      matchesInstall,
      legacyDirectNode,
    },
    config: {
      exists: configState.exists,
      valid: !configState.error,
      error: configError,
      unsupportedLanguage,
      missingUsageSqlite,
      unusableSettings,
      overageIssues: badOverage,
      pricingIssues: badPricing,
    },
    env: {
      disabled,
    },
    cmdBreakingChars: breaking,
    problemLog: {
      count: logEntries.length,
      ...(includeProblemLog ? { entries: logEntries } : {}),
    },
    spawn,
    checks,
    failedCount: failed,
    warningCount: warnings,
    // Internal raw metadata for human-readable CLI formatting (stripped from JSON).
    _meta: {
      savedNode: meta?.node || null,
    },
  };
}

function publicDoctorJson(report) {
  const { _meta, ...out } = report;
  void _meta;
  return out;
}

async function doctorCommand(options = {}) {
  if (options?.json && options?.markdown) {
    console.error("error: --json and --markdown cannot be used together");
    process.exitCode = 1;
    return;
  }

  if (options?.json) {
    const report = await collectDoctorReport({
      includeSpawn: true,
      includeProblemLog: true,
      redact: true,
    });
    process.stdout.write(`${JSON.stringify(publicDoctorJson(report), null, 2)}\n`);
    if (report.failedCount > 0) {
      process.exitCode = 1;
    }
    return;
  }

  if (options && options.markdown) {
    const report = await collectDoctorReport({
      includeSpawn: false,
      includeProblemLog: false,
      redact: true,
    });
    const nodeShown =
      report.launcherNode === null
        ? ""
        : report.launcherNode.missing
          ? "none (no Node.js found)"
          : report.launcherNode.path;
    console.log("### System & Environment Diagnostics");
    console.log();
    console.log("| Property | Value |");
    console.log("| :--- | :--- |");
    console.log(`| **CLI Version** | \`v${report.cliVersion}\` |`);
    console.log(`| **Platform** | \`${report.platform}${report.isWsl ? " (WSL)" : ""}\` |`);
    console.log(`| **Node.js** | \`${report.nodeVersion}\` (\`${report.nodePath}\`) |`);
    console.log(`| **TERM** | \`${report.term}\` |`);
    console.log(`| **COLORTERM** | \`${report.colorterm}\` |`);
    console.log(`| **Color Depth** | \`${report.colorDepth}\` |`);
    console.log(`| **Install Dir** | \`${report.installDir}\` |`);
    if (nodeShown) {
      const source = report.launcherNode?.fromPath ? " (from PATH; saved Node is gone)" : "";
      console.log(`| **Launcher Node** | \`${nodeShown}\`${source} |`);
    }
    console.log(`| **Statusline Command** | \`${report.settings.command || "(missing)"}\` |`);
    if (report.settings.overrides) {
      console.log(`| **Render Overrides** | \`${report.settings.overrides}\` |`);
    }
    console.log(
      `| **Stack with Default** | \`${report.settings.stackWithDefault ? "true" : "false"}\` |`
    );
    console.log(`| **Enabled** | \`${report.settings.enabled ? "true" : "false"}\` |`);
    console.log();
    console.log("```text");
    console.log("Glyph Test:     󰊤 ⚡ 💻 🌿 ⏳ 💾");
    console.log("```");
    console.log();
    return;
  }

  const report = await collectDoctorReport({
    includeSpawn: true,
    includeProblemLog: false,
    redact: false,
  });
  const nodeShown =
    report.launcherNode === null
      ? ""
      : report.launcherNode.missing
        ? "none (no Node.js found)"
        : report.launcherNode.path;

  console.log();
  console.log(`${BOLD} agy-powerline doctor${RESET} ${DIM}v${report.cliVersion}${RESET}`);
  console.log();
  line("platform", `${report.platform}${report.isWsl ? " (WSL)" : ""}`);
  line("node", `${report.nodeVersion} (${report.nodePath})`);
  line("term", `${report.term} (colorterm: ${report.colorterm})`);
  line("colors", `${report.colorDepth}`);
  line("glyphs test", `    󰊤 ⚡ 💻 🌿 ⏳ 💾`);
  line("install dir", report.installDir);
  line("config", report.configPath);
  line("settings", report.settingsPath);
  line("command", report.settings.command || `${DIM}(missing)${RESET}`);
  if (nodeShown) {
    line("launcher node", nodeShown);
  }
  if (report.settings.overrides) {
    line("overrides", report.settings.overrides);
  }
  const logEntries = report.problemLog.count;
  line(
    "problem log",
    logEntries
      ? `${YELLOW}${logEntries} ${logEntries === 1 ? "entry" : "entries"}${RESET} (run npx agy-powerline report)`
      : "empty"
  );
  if (report.settings.stackWithDefault) {
    line("stacked", `${CYAN}yes${RESET} (rendered below Antigravity default statusline)`);
  }
  if (typeof report.settings.padding === "number") {
    line("padding", `${report.settings.padding} blank line(s)`);
  }

  if (report.windowsNodeOnWsl) {
    console.log();
    console.log(`${RED} Windows Node on WSL${RESET}`);
    console.log(windowsNodeOnWslMessage());
  }

  if (!report.config.valid) {
    console.log();
    console.log(`${RED} statusline.config.json is not valid JSON.${RESET}`);
    console.log(`  ${DIM}${report.config.error}${RESET}`);
    console.log("  The bar shows the defaults until you fix the file or delete it.");
  }

  if (report.config.missingUsageSqlite) {
    console.log();
    console.log(
      `${YELLOW} usage widgets need Node 22.13 or newer${RESET} (this is ${report.nodeVersion}).`
    );
    console.log(
      "  tokensToday/Week/Month, tokensCycle, costToday/Week/Month, and costCycle stay hidden until Node is updated."
    );
  }

  if (report.config.unsupportedLanguage) {
    console.log();
    console.log(
      `${YELLOW} language "${report.config.unsupportedLanguage}" isn't available${RESET}, so the bar shows English.`
    );
    console.log(`  Available: ${SUPPORTED_LANGUAGES.join(", ")}`);
  }

  if (report.config.unusableSettings.length) {
    console.log();
    console.log(
      `${YELLOW} settings the bar can't use${RESET} (it leaves them out and shows the rest):`
    );
    for (const issue of report.config.unusableSettings) {
      console.log(`  ${issue}`);
    }
  }

  if (report.config.overageIssues.length) {
    console.log();
    console.log(`${YELLOW} budget overage warning${RESET} (ignored by the bar):`);
    for (const issue of report.config.overageIssues) {
      console.log(`  ${issue}`);
    }
  }

  if (report.config.pricingIssues.length) {
    console.log();
    console.log(`${YELLOW} pricing override warning${RESET} (invalid entries are ignored):`);
    for (const issue of report.config.pricingIssues) {
      console.log(`  ${issue}`);
    }
  }

  if (report.cmdBreakingChars.length) {
    console.log();
    console.log(`${RED} The install folder breaks the Windows statusline command.${RESET}`);
    console.log(`  ${cmdBreakingMessage(report.cmdBreakingChars)}`);
  }

  if (report.env.disabled) {
    console.log();
    console.log(
      `${YELLOW} AGY_POWERLINE_DISABLE is set in this terminal${RESET}, so agy started from it shows no bar.`
    );
    console.log(
      "  Unset it to show the bar (bash/zsh: unset AGY_POWERLINE_DISABLE; PowerShell: Remove-Item Env:AGY_POWERLINE_DISABLE)."
    );
  }

  if (!report.settings.enabled) {
    console.log();
    console.log(
      `${RED} statusLine.enabled is false in settings.json, so Antigravity does not run the bar.${RESET}`
    );
    console.log("  Set it to true or remove it (npx agy-powerline init --yes does it for you).");
  }

  if (report.launcherNode?.missing) {
    console.log();
    console.log(`${RED} The launcher finds no Node.js, so the bar stays empty.${RESET}`);
    console.log(`  Node saved at install: ${report._meta.savedNode} (gone), and no node on PATH.`);
    console.log("  Install Node.js 20 or newer, then run: npx agy-powerline");
  } else if (report.launcherNode?.fromPath) {
    console.log();
    console.log(`${YELLOW} The Node saved at install is gone:${RESET} ${report._meta.savedNode}`);
    console.log(`  The launcher uses ${report.launcherNode.path} from PATH instead.`);
    console.log("  To save it, run: npx agy-powerline");
  }

  if (report.installedVersion && report.installedVersion !== report.cliVersion) {
    console.log();
    console.log(
      `${YELLOW} Installed scripts are v${report.installedVersion}; this CLI is v${report.cliVersion}.${RESET}`
    );
    console.log("  Re-run: npx agy-powerline init --yes");
  }

  if (!report.hasStatuslineScript) {
    console.log();
    console.log(`${RED} No statusline.js in the install dir.${RESET}`);
    console.log("  Run: npx agy-powerline init --yes");
  } else if (
    report.settings.command &&
    report.settings.expectedCommand &&
    !report.settings.matchesInstall
  ) {
    console.log();
    console.log(`${YELLOW} settings.json command does not match this install.${RESET}`);
    console.log(`  expected  ${report.settings.expectedCommand}`);
    console.log(`  actual    ${report.settings.command}`);
  } else if (report.settings.legacyDirectNode) {
    console.log();
    console.log(`${YELLOW} settings.json starts Node directly, without the launcher.${RESET}`);
    console.log("  The bar goes blank if that Node is removed. Run: npx agy-powerline init --yes");
  }

  if (!report.settings.command) {
    console.log();
    console.log(`${RED} No statusLine.command in settings.json.${RESET}`);
    console.log("  Run: npx agy-powerline init --yes");
    console.log(`  (or inside Antigravity TUI: /statusline ${report.settings.expectedCommand})`);
  }

  if (report.spawn) {
    console.log();
    if (report.spawn.ok) {
      line("spawn", `${GREEN}ok${RESET} (${report.spawn.durationMs}ms)`);
      line("output", report.spawn.output);
    } else {
      line(
        "spawn",
        `${RED}failed${RESET} exit ${report.spawn.exitCode} (${report.spawn.durationMs}ms)`
      );
      if (report.spawn.stderr) {
        console.log(`  ${DIM}${report.spawn.stderr}${RESET}`);
      }
    }

    if (!report.spawn.localRenderOk) {
      console.log(`${RED} Local renderer returned empty output.${RESET}`);
    }
  }

  console.log();
  if (report.failedCount) {
    console.log(`${RED} ${report.failedCount} issue${report.failedCount === 1 ? "" : "s"}${RESET}`);
    process.exitCode = 1;
  } else {
    console.log(`${GREEN} ok${RESET}`);
  }
  console.log();
}

module.exports = {
  doctorCommand,
  collectDoctorReport,
  publicDoctorJson,
  sanitizeConfigError,
  maskHost,
  tildify,
};
