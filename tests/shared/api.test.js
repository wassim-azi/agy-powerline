// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { record, runCli, NODE, ROOT } = require("../helpers");
const { RUNTIME_FILES } = require("../../src/lib/paths");
const { WIDGET_DEFINITIONS } = require("../../src/lib/widgets");
const { THEME_ORDER } = require("../../src/lib/themes");
const { PRESET_ORDER, LAYOUT_ORDER } = require("../../src/lib/config");
const { STYLE_ORDER } = require("../../src/lib/powerline");
const { GRADIENT_ORDER } = require("../../src/lib/themes");
const { makeUsageDb } = require("./syscalls.test");
const api = require("../../src/api");

function makeSandbox(name) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `agy-api-${name}-`));
  const home = path.join(root, "home");
  const installDir = path.join(home, ".agy-powerline");
  const settingsPath = path.join(home, ".gemini", "antigravity-cli", "settings.json");
  fs.mkdirSync(installDir, { recursive: true });
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  delete env.AGY_POWERLINE_HOME;
  delete env.AGY_POWERLINE_DISABLE;
  return {
    root,
    home,
    installDir,
    settingsPath,
    env,
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

function testPackageEntryAndRuntimeIsolation() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const viaPkg = require(ROOT);
  record(
    "package.json exposes src/api.js with zero runtime dependencies",
    pkg.main === "src/api.js" &&
      pkg.exports?.["."] === "./src/api.js" &&
      Object.keys(pkg.dependencies || {}).length === 0 &&
      viaPkg.getVersionInfo === api.getVersionInfo,
    `main=${pkg.main}, deps=${Object.keys(pkg.dependencies || {}).length}`
  );

  record(
    "src/api.js and doctor.js are excluded from RUNTIME_FILES (statusline bundle untouched)",
    !RUNTIME_FILES.includes("api.js") && !RUNTIME_FILES.includes("doctor.js"),
    JSON.stringify(RUNTIME_FILES)
  );
}

function testVersionAndCatalogs() {
  const box = makeSandbox("version");
  try {
    const missingMeta = api.getVersionInfo({ installDir: box.installDir, env: box.env });
    record(
      "getVersionInfo returns CLI/Node metadata and null installedVersion before init",
      typeof missingMeta.cliVersion === "string" &&
        missingMeta.installedVersion === null &&
        missingMeta.nodeVersion === process.version &&
        typeof missingMeta.sqliteAvailable === "boolean" &&
        missingMeta.platform === process.platform &&
        typeof missingMeta.isWsl === "boolean",
      JSON.stringify(missingMeta)
    );

    fs.writeFileSync(
      path.join(box.installDir, "install.json"),
      JSON.stringify({ version: "3.0.0", node: process.execPath }),
      "utf8"
    );
    const withMeta = api.getVersionInfo({ installDir: box.installDir, env: box.env });
    record(
      "getVersionInfo reads installedVersion from install.json",
      withMeta.installedVersion === "3.0.0",
      JSON.stringify(withMeta)
    );
  } finally {
    box.cleanup();
  }

  const widgets = api.getAvailableWidgets();
  const quotaOnly = api.getAvailableWidgets({ category: "quota" });
  const tokensToday = widgets.widgets.find((w) => w.id === "tokensToday");
  const modelWidget = widgets.widgets.find((w) => w.id === "model");
  record(
    "getAvailableWidgets returns all widget definitions with categories, SQLite flags, and options",
    widgets.count === WIDGET_DEFINITIONS.length &&
      quotaOnly.count > 0 &&
      quotaOnly.widgets.every((w) => w.category === "quota") &&
      tokensToday?.requiresSqlite === true &&
      modelWidget?.requiresSqlite === false &&
      Array.isArray(modelWidget?.options) &&
      modelWidget.options.some((opt) => opt.key === "short"),
    `count=${widgets.count}, quota=${quotaOnly.count}`
  );

  const catalog = api.getThemesCatalog();
  const darkOnly = api.getThemesCatalog({ kind: "dark" });
  let badKindThrew = false;
  try {
    api.getThemesCatalog({ kind: "invalid-kind" });
  } catch (err) {
    badKindThrew = err instanceof RangeError;
  }
  record(
    "getThemesCatalog returns built-in themes, presets, layouts, caps, gradients, and validates kind",
    catalog.themes.length === THEME_ORDER.filter((id) => id !== "custom").length &&
      catalog.presets.length === PRESET_ORDER.length &&
      catalog.layouts.length === LAYOUT_ORDER.length &&
      catalog.caps.length === STYLE_ORDER.length &&
      catalog.gradients.length === GRADIENT_ORDER.length &&
      darkOnly.themes.length > 0 &&
      darkOnly.themes.every((t) => t.kind === "dark") &&
      badKindThrew,
    `themes=${catalog.themes.length}, dark=${darkOnly.themes.length}, badKindThrew=${badKindThrew}`
  );
}

function testConfigRedactionAndValidation() {
  const box = makeSandbox("config");
  try {
    const rawConfig = {
      theme: "dark-neon",
      layout: "pills",
      unknownTopLevelKey: true,
      widgets: [
        { id: "model" },
        { id: "exec", cmd: "curl -H 'Authorization: Bearer real-cmd-secret' https://example.com" },
        { id: "exec", command: "echo legacy-command-secret" },
        { id: "env", var: "MY_CUSTOM_ENV" },
      ],
    };
    fs.writeFileSync(
      path.join(box.installDir, "statusline.config.json"),
      JSON.stringify(rawConfig, null, 2),
      "utf8"
    );

    const res = api.getStatuslineConfig({ installDir: box.installDir });
    const execWidgets = (res.config?.widgets || []).filter((w) => w.id === "exec");
    const serialized = JSON.stringify(res);
    record(
      "getStatuslineConfig redacts real exec cmd (and legacy command) properties and reports dropped settings",
      res.exists === true &&
        res.valid === true &&
        res.parseError === null &&
        execWidgets.length === 2 &&
        execWidgets[0].cmd === "[redacted]" &&
        execWidgets[0].hasCommand === true &&
        execWidgets[1].command === "[redacted]" &&
        execWidgets[1].hasCommand === true &&
        !serialized.includes("real-cmd-secret") &&
        !serialized.includes("legacy-command-secret") &&
        res.warnings.unusableSettings.length > 0,
      serialized.slice(0, 300)
    );

    fs.writeFileSync(path.join(box.installDir, "statusline.config.json"), "{ invalid json", "utf8");
    const broken = api.getStatuslineConfig({ installDir: box.installDir });
    record(
      "getStatuslineConfig reports invalid JSON without throwing or returning defaults",
      broken.exists === true &&
        broken.valid === false &&
        typeof broken.parseError === "string" &&
        broken.config === null,
      JSON.stringify(broken)
    );
  } finally {
    box.cleanup();
  }
}

function testUsageAndQuotaReports() {
  const box = makeSandbox("usage-quota");
  try {
    let invalidWindowThrew = false;
    try {
      api.getUsageReport({ window: "365d", installDir: box.installDir });
    } catch (err) {
      invalidWindowThrew = err instanceof RangeError;
    }

    const unavailable = api.getUsageReport({
      window: "7d",
      installDir: box.installDir,
      isAvailable: () => false,
    });
    record(
      "getUsageReport validates windows and reports unavailable SQLite gracefully with costNote",
      invalidWindowThrew &&
        unavailable.available === false &&
        unavailable.reason === "sqlite_unavailable" &&
        unavailable.costNote === api.COST_ESTIMATE_NOTE,
      JSON.stringify(unavailable)
    );

    // Real sandboxed SQLite usage check via child process so HOME is isolated,
    // verifying both data totals and explicit `save: false` cache suppression.
    if (api.getVersionInfo().sqliteAvailable) {
      fs.writeFileSync(
        path.join(box.installDir, "statusline.config.json"),
        JSON.stringify({ theme: "dark-neon" }),
        "utf8"
      );
      const convDir = path.join(box.home, ".gemini", "antigravity-cli", "conversations");
      fs.mkdirSync(convDir, { recursive: true });
      const nowMs = Date.now();
      makeUsageDb(path.join(convDir, "conv-secret-id.db"), nowMs);
      const cacheFile = path.join(box.installDir, ".usage-cache.json");

      const probeNoSave = spawnSync(
        NODE,
        [
          "-e",
          `const api = require(${JSON.stringify(ROOT)}); console.log(JSON.stringify(api.getUsageReport({ window: "7d", save: false })));`,
        ],
        { env: box.env, encoding: "utf8", windowsHide: true }
      );
      const parsed = probeNoSave.status === 0 ? JSON.parse(probeNoSave.stdout) : null;
      const cacheSkipped = !fs.existsSync(cacheFile);
      record(
        "getUsageReport reads local SQLite totals without leaking DB filenames and honors save: false",
        probeNoSave.status === 0 &&
          parsed?.available === true &&
          parsed?.totals?.today?.input === 1200 &&
          parsed?.totals?.today?.output === 300 &&
          !probeNoSave.stdout.includes("conv-secret-id.db") &&
          parsed?.costNote === api.COST_ESTIMATE_NOTE &&
          cacheSkipped,
        `cacheSkipped=${cacheSkipped}; ${probeNoSave.stderr || probeNoSave.stdout.slice(0, 300)}`
      );

      const probeSave = spawnSync(
        NODE,
        [
          "-e",
          `const api = require(${JSON.stringify(ROOT)}); api.getUsageReport({ window: "7d", save: true });`,
        ],
        { env: box.env, encoding: "utf8", windowsHide: true }
      );
      record(
        "getUsageReport writes .usage-cache.json when save: true",
        probeSave.status === 0 && fs.existsSync(cacheFile),
        probeSave.stderr || `cacheExists=${fs.existsSync(cacheFile)}`
      );
    }

    const nowMs = Date.UTC(2026, 11, 14, 12, 0, 0);
    const quotaOk = api.getQuotaReport({
      installDir: box.installDir,
      nowMs,
      save: false,
      fetchQuota: () => ({
        ok: true,
        fetchedAt: new Date(nowMs).toISOString(),
        buckets: {
          "gemini-5h": {
            group: "gemini",
            window: "5h",
            remaining_fraction: 0.4,
            reset_in_seconds: 9000,
            reset_time: new Date(nowMs + 9000 * 1000).toISOString(),
          },
          "3p-weekly": {
            group: "3p",
            window: "weekly",
            remaining_fraction: 0.9,
            reset_in_seconds: 302400,
            reset_time: new Date(nowMs + 302400 * 1000).toISOString(),
          },
        },
      }),
    });
    const g5h = quotaOk.buckets?.["gemini-5h"];
    const p7d = quotaOk.buckets?.["3p-weekly"];
    record(
      "getQuotaReport enriches live buckets with exact paceDelta, forecast, and willLastUntilReset",
      quotaOk.ok === true &&
        quotaOk.error === null &&
        g5h?.remainingPct === 40 &&
        g5h?.usedPct === 60 &&
        g5h?.elapsedPct === 50 &&
        g5h?.willLastUntilReset === false &&
        typeof g5h?.paceDelta === "string" &&
        typeof g5h?.forecastCountdown === "string" &&
        p7d?.willLastUntilReset === true &&
        p7d?.forecastCountdown === null,
      JSON.stringify(quotaOk)
    );

    const quotaNoCycle = api.getQuotaReport({
      installDir: box.installDir,
      nowMs,
      save: false,
      includeCycle: false,
      fetchQuota: () => ({
        ok: true,
        fetchedAt: new Date(nowMs).toISOString(),
        buckets: {
          "gemini-5h": {
            group: "gemini",
            window: "5h",
            remaining_fraction: 0.75,
            reset_in_seconds: 9000,
            reset_time: new Date(nowMs + 9000 * 1000).toISOString(),
          },
        },
      }),
    });
    record(
      "getQuotaReport skips SQLite cycle totals when includeCycle: false",
      quotaNoCycle.ok === true &&
        quotaNoCycle.cycle === null &&
        quotaNoCycle.buckets?.["gemini-5h"]?.remainingPct === 75,
      JSON.stringify(quotaNoCycle)
    );

    const quotaErr = api.getQuotaReport({
      installDir: box.installDir,
      nowMs,
      save: false,
      fetchQuota: () => ({ ok: false, error: "too_old" }),
    });
    record(
      "getQuotaReport propagates quota error codes without fabricating buckets",
      quotaErr.ok === false && quotaErr.error === "too_old" && quotaErr.buckets === null,
      JSON.stringify(quotaErr)
    );
  } finally {
    box.cleanup();
  }
}

async function testDiagnosticsAndDoctorJson() {
  const box = makeSandbox("doctor");
  try {
    // Plant a real exec widget (`cmd`) that creates a sentinel file if executed.
    const sentinel = path.join(box.root, "exec-ran.txt");
    const init = runCli(["init", "--yes"], { env: box.env });
    fs.writeFileSync(
      path.join(box.installDir, "statusline.config.json"),
      JSON.stringify({
        theme: "dark-neon",
        widgets: [
          { id: "model" },
          {
            id: "exec",
            cmd: `${JSON.stringify(NODE)} -e "require('fs').writeFileSync(${JSON.stringify(sentinel)}, 'ran')"`,
          },
        ],
      }),
      "utf8"
    );

    const diag = await api.runDiagnostics({
      installDir: box.installDir,
      settingsPath: box.settingsPath,
      env: box.env,
    });
    record(
      "runDiagnostics is read-only by default (does not spawn statusline or run exec widgets)",
      init.code === 0 &&
        diag.spawn === null &&
        !fs.existsSync(sentinel) &&
        diag.failedCount === 0 &&
        Array.isArray(diag.checks) &&
        diag.checks.length > 0 &&
        !JSON.stringify(diag).includes("_meta"),
      JSON.stringify({ status: diag.status, failedCount: diag.failedCount, spawn: diag.spawn })
    );

    const cliJson = runCli(["doctor", "--json"], { env: box.env });
    let parsedJson = null;
    try {
      parsedJson = JSON.parse(cliJson.stdout);
    } catch {
      parsedJson = null;
    }
    record(
      "doctor --json prints valid structured JSON and exits 0 when healthy",
      cliJson.code === 0 &&
        parsedJson !== null &&
        parsedJson.failedCount === 0 &&
        parsedJson.spawn?.ok === true &&
        parsedJson.installDir.startsWith("~") &&
        Array.isArray(parsedJson.checks),
      cliJson.stderr || cliJson.stdout.slice(0, 300)
    );

    const conflict = runCli(["doctor", "--json", "--markdown"], { env: box.env });
    record(
      "doctor rejects --json and --markdown together with exit code 1",
      conflict.code === 1 && conflict.stderr.includes("cannot be used together"),
      `code=${conflict.code}, stderr=${conflict.stderr}`
    );

    // Break config JSON and confirm doctor --json exits 1 with config_json fail check.
    fs.writeFileSync(path.join(box.installDir, "statusline.config.json"), "{ bad", "utf8");
    const brokenCli = runCli(["doctor", "--json"], { env: box.env });
    const brokenJson = JSON.parse(brokenCli.stdout);
    record(
      "doctor --json exits 1 and reports config_json failure on invalid config",
      brokenCli.code === 1 &&
        brokenJson.status === "fail" &&
        brokenJson.config.valid === false &&
        brokenJson.checks.some((c) => c.id === "config_json" && c.status === "fail"),
      JSON.stringify({ code: brokenCli.code, checks: brokenJson.checks })
    );

    // A fast-exiting command (e.g. a missing launcher) must not crash with EPIPE
    // while writing a large payload to stdin.
    const { runStatuslineCommand } = require("../../src/lib/run");
    const bigPayload = "x".repeat(256 * 1024);
    const missingLauncher = path.join(box.installDir, "does-not-exist-launcher");
    const epipeResult = await runStatuslineCommand(
      process.platform === "win32" ? `"${missingLauncher}.cmd"` : `'${missingLauncher}.sh'`,
      bigPayload,
      { env: box.env }
    );
    record(
      "runStatuslineCommand resolves cleanly without EPIPE when a command exits before reading stdin",
      typeof epipeResult.code === "number" && epipeResult.code !== 0,
      JSON.stringify({ code: epipeResult.code, stderr: epipeResult.stderr.slice(0, 120) })
    );
  } finally {
    box.cleanup();
  }
}

function findNpmCli() {
  const candidates = [
    process.env.npm_execpath,
    path.join(path.dirname(NODE), "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
    path.join(path.dirname(NODE), "node_modules", "npm", "bin", "npm-cli.js"),
  ].filter(Boolean);
  return candidates.find((file) => fs.existsSync(file)) || null;
}

function testPackedPackageLoad() {
  const npmCli = findNpmCli();
  const hasTar =
    spawnSync("tar", ["--version"], { encoding: "utf8", windowsHide: true }).status === 0;
  if (!npmCli || !hasTar) {
    record(
      "published npm tarball loads cleanly via require('agy-powerline') in isolation",
      false,
      `npmCli=${npmCli}, hasTar=${hasTar}`
    );
    return;
  }

  const box = makeSandbox("pack");
  try {
    const packDir = path.join(box.root, "pack");
    const consumerDir = path.join(box.root, "consumer");
    const installedPkgDir = path.join(consumerDir, "node_modules", "agy-powerline");
    fs.mkdirSync(packDir, { recursive: true });
    fs.mkdirSync(installedPkgDir, { recursive: true });

    const pack = spawnSync(
      NODE,
      [npmCli, "pack", "--pack-destination", packDir, "--ignore-scripts"],
      { cwd: ROOT, env: box.env, encoding: "utf8", windowsHide: true }
    );
    const tgzName = fs.readdirSync(packDir).find((f) => f.endsWith(".tgz"));
    if (pack.status !== 0 || !tgzName) {
      record(
        "published npm tarball loads cleanly via require('agy-powerline') in isolation",
        false,
        pack.stderr || pack.stdout || "no tarball produced"
      );
      return;
    }

    const extract = spawnSync(
      "tar",
      ["-xzf", path.join(packDir, tgzName), "-C", installedPkgDir, "--strip-components=1"],
      { encoding: "utf8", windowsHide: true }
    );
    const probe =
      extract.status === 0
        ? spawnSync(
            NODE,
            [
              "-e",
              [
                'const api = require("agy-powerline");',
                "const ver = api.getVersionInfo();",
                "const widgets = api.getAvailableWidgets();",
                "const themes = api.getThemesCatalog();",
                "const cfg = api.getStatuslineConfig();",
                "api.runDiagnostics().then((diag) => {",
                "  console.log(JSON.stringify({ cliVersion: ver.cliVersion, widgetCount: widgets.count, themeCount: themes.themes.length, configValid: cfg.valid, diagStatus: diag.status }));",
                "});",
              ].join(" "),
            ],
            { cwd: consumerDir, env: box.env, encoding: "utf8", windowsHide: true }
          )
        : null;

    let parsed = null;
    if (probe && probe.status === 0) {
      try {
        parsed = JSON.parse(probe.stdout);
      } catch {
        parsed = null;
      }
    }

    record(
      "published npm tarball loads cleanly via require('agy-powerline') in isolation",
      extract.status === 0 &&
        probe?.status === 0 &&
        parsed !== null &&
        typeof parsed.cliVersion === "string" &&
        parsed.widgetCount === WIDGET_DEFINITIONS.length &&
        parsed.themeCount === THEME_ORDER.filter((id) => id !== "custom").length &&
        parsed.configValid === true &&
        typeof parsed.diagStatus === "string",
      extract.stderr || probe?.stderr || probe?.stdout || "extract failed"
    );
  } finally {
    box.cleanup();
  }
}

async function run() {
  testPackageEntryAndRuntimeIsolation();
  testVersionAndCatalogs();
  testConfigRedactionAndValidation();
  testUsageAndQuotaReports();
  await testDiagnosticsAndDoctorJson();
  testPackedPackageLoad();
}

module.exports = { run };
