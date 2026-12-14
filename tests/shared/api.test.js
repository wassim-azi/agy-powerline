// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { record, runCli, NODE, ROOT } = require("../helpers");
const { RUNTIME_FILES } = require("../../src/lib/paths");
const { WIDGET_DEFINITIONS, VALID_WIDGET_IDS } = require("../../src/lib/widgets");
const { WIDGET_CATEGORIES, WIDGET_CATEGORY_ORDER } = require("../../src/lib/catalog");
const { THEME_ORDER, GRADIENT_ORDER } = require("../../src/lib/themes");
const { PRESET_ORDER, LAYOUT_ORDER } = require("../../src/lib/config");
const { STYLE_ORDER } = require("../../src/lib/powerline");
const { makeUsageDb } = require("./syscalls.test");
const api = require("../../src/api");
const schemas = require("../../src/api-schemas");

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

// Lightweight Draft 2020-12 validator for the committed API output schemas so
// zero-dependency tests verify exact shapes, required keys, and strict types.
function validateJsonSchema(schema, value, at = "$") {
  const errors = [];
  if (!schema || typeof schema !== "object") {
    return errors;
  }

  if (Object.hasOwn(schema, "const") && value !== schema.const) {
    errors.push(
      `${at}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(value)}`
    );
  }

  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    errors.push(
      `${at}: expected one of ${JSON.stringify(schema.enum)}, got ${JSON.stringify(value)}`
    );
  }

  const actualType =
    value === null
      ? "null"
      : Array.isArray(value)
        ? "array"
        : typeof value === "number"
          ? Number.isInteger(value)
            ? "integer"
            : "number"
          : typeof value;

  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    const matches = (t) => t === actualType || (t === "number" && actualType === "integer");
    if (!allowed.some(matches)) {
      errors.push(`${at}: expected type ${allowed.join("|")}, got ${actualType}`);
      return errors;
    }
  }

  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) {
      errors.push(`${at}: string shorter than ${schema.minLength}`);
    }
    if (schema.format === "date-time" && Number.isNaN(Date.parse(value))) {
      errors.push(`${at}: invalid ISO date-time ${JSON.stringify(value)}`);
    }
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      errors.push(`${at}: non-finite number`);
    }
    if (typeof schema.minimum === "number" && value < schema.minimum) {
      errors.push(`${at}: expected >= ${schema.minimum}, got ${value}`);
    }
  }

  if (Array.isArray(value) && schema.items) {
    for (let i = 0; i < value.length; i += 1) {
      errors.push(...validateJsonSchema(schema.items, value[i], `${at}[${i}]`));
    }
  }

  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) {
        if (!Object.hasOwn(value, key)) {
          errors.push(`${at}.${key}: missing required property`);
        }
      }
    }
    const props = schema.properties || {};
    for (const [key, val] of Object.entries(value)) {
      if (Object.hasOwn(props, key)) {
        errors.push(...validateJsonSchema(props[key], val, `${at}.${key}`));
      } else if (schema.additionalProperties === false) {
        errors.push(`${at}.${key}: unexpected additional property`);
      } else if (schema.additionalProperties && typeof schema.additionalProperties === "object") {
        errors.push(...validateJsonSchema(schema.additionalProperties, val, `${at}.${key}`));
      }
    }
  }

  return errors;
}

function assertMatchesSchema(name, schema, value) {
  const errs = validateJsonSchema(schema, value);
  record(
    `${name} matches its committed JSON Schema (${schema.$schema})`,
    errs.length === 0,
    errs.slice(0, 5).join("; ")
  );
}

async function expectsRangeError(fn) {
  try {
    await fn();
    return false;
  } catch (err) {
    return err instanceof RangeError;
  }
}

function testPackageEntryAndRuntimeIsolation() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const viaPkg = require(ROOT);
  const viaSchemas = require("../../src/api-schemas");
  record(
    "package.json exposes src/api.js and ./schemas with zero runtime dependencies and hides redactConfig",
    pkg.main === "src/api.js" &&
      pkg.exports?.["."] === "./src/api.js" &&
      pkg.exports?.["./schemas"] === "./src/api-schemas.js" &&
      Object.keys(pkg.dependencies || {}).length === 0 &&
      viaPkg.getVersionInfo === api.getVersionInfo &&
      viaPkg.SCHEMA_VERSION === 1 &&
      viaPkg.redactConfig === undefined &&
      viaSchemas.API_SCHEMAS?.getVersionInfo === schemas.VERSION_INFO_SCHEMA,
    `main=${pkg.main}, exports=${JSON.stringify(pkg.exports)}`
  );

  record(
    "src/api.js, api-schemas.js, config-check.js, catalog.js, and doctor.js stay outside RUNTIME_FILES",
    ["api.js", "api-schemas.js", "config-check.js", "catalog.js", "doctor.js", "run.js"].every(
      (file) => !RUNTIME_FILES.includes(file)
    ),
    JSON.stringify(RUNTIME_FILES)
  );

  // Module-restriction invariant mirroring tests/shared/usage-quota.test.js:1110-1116.
  const apiSource = fs.readFileSync(path.join(ROOT, "src", "api.js"), "utf8");
  record(
    "src/api.js preserves Option A by never importing or calling agy-quota",
    !/agy-quota|fetchAgyQuota/.test(apiSource)
  );
}

async function testAsyncSignaturesAndCatalogs() {
  const box = makeSandbox("version");
  try {
    const pVersion = api.getVersionInfo({ installDir: box.installDir }, { env: box.env });
    const pWidgets = api.getAvailableWidgets();
    const pThemes = api.getThemesCatalog();
    const pConfig = api.getStatuslineConfig({ installDir: box.installDir });
    const pUsage = api.getUsageReport(
      { window: "7d", installDir: box.installDir },
      { isAvailable: () => false }
    );
    const pQuota = api.getQuotaReport({ installDir: box.installDir });
    const pDiag = api.runDiagnostics(
      { installDir: box.installDir },
      { settingsPath: box.settingsPath, env: box.env }
    );

    const allPromises = [pVersion, pWidgets, pThemes, pConfig, pUsage, pQuota, pDiag].every(
      (p) => p && typeof p.then === "function"
    );
    record("every public data-retrieval API function returns a Promise", allPromises);

    const missingMeta = await pVersion;
    assertMatchesSchema(
      "getVersionInfo (no install.json)",
      schemas.VERSION_INFO_SCHEMA,
      missingMeta
    );
    record(
      "getVersionInfo returns schemaVersion 1, CLI/Node metadata, and null installedVersion before init",
      missingMeta.schemaVersion === 1 &&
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
    const withMeta = await api.getVersionInfo({ installDir: box.installDir }, { env: box.env });
    record(
      "getVersionInfo reads installedVersion from install.json",
      withMeta.installedVersion === "3.0.0",
      JSON.stringify(withMeta)
    );

    const compactWidgets = await pWidgets;
    assertMatchesSchema(
      "getAvailableWidgets (compact)",
      schemas.AVAILABLE_WIDGETS_SCHEMA,
      compactWidgets
    );
    const compactBytes = Buffer.byteLength(JSON.stringify(compactWidgets), "utf8");
    const quotaOnly = await api.getAvailableWidgets({ category: "quota" });
    const modelOnly = await api.getAvailableWidgets({ id: "model" });
    const modelNoOpts = await api.getAvailableWidgets({ id: "model", includeOptions: false });
    const allWithOpts = await api.getAvailableWidgets({ includeOptions: true });
    assertMatchesSchema("getAvailableWidgets (by id)", schemas.AVAILABLE_WIDGETS_SCHEMA, modelOnly);
    assertMatchesSchema(
      "getAvailableWidgets (full)",
      schemas.AVAILABLE_WIDGETS_SCHEMA,
      allWithOpts
    );

    const shortOpt = modelOnly.widgets[0]?.options?.find((opt) => opt.key === "short");
    const badCatThrew = await expectsRangeError(() =>
      api.getAvailableWidgets({ category: "nonexistent-category" })
    );
    const emptyCatThrew = await expectsRangeError(() => api.getAvailableWidgets({ category: "" }));
    const badIdThrew = await expectsRangeError(() =>
      api.getAvailableWidgets({ id: "nonexistent-widget" })
    );

    record(
      "getAvailableWidgets is compact by default, supports id/category/includeOptions, uses null defaults, and rejects invalid filters",
      compactWidgets.schemaVersion === 1 &&
        compactWidgets.count === WIDGET_DEFINITIONS.length &&
        compactBytes < 20 * 1024 &&
        compactWidgets.widgets.every((w) => w.options === undefined) &&
        quotaOnly.count > 0 &&
        quotaOnly.widgets.every((w) => w.category === "quota") &&
        modelOnly.count === 1 &&
        Array.isArray(modelOnly.widgets[0]?.options) &&
        Array.isArray(shortOpt?.values) &&
        shortOpt.values.includes(null) &&
        !shortOpt.values.includes(undefined) &&
        modelNoOpts.widgets[0]?.options === undefined &&
        allWithOpts.widgets.every((w) => Array.isArray(w.options)) &&
        WIDGET_DEFINITIONS.every((def) =>
          WIDGET_CATEGORY_ORDER.includes(WIDGET_CATEGORIES[def.id])
        ) &&
        badCatThrew &&
        emptyCatThrew &&
        badIdThrew,
      `compactBytes=${compactBytes}, count=${compactWidgets.count}, shortValues=${JSON.stringify(shortOpt?.values)}`
    );

    const catalog = await pThemes;
    assertMatchesSchema("getThemesCatalog", schemas.THEMES_CATALOG_SCHEMA, catalog);
    const darkOnly = await api.getThemesCatalog({ kind: "dark" });
    const badKindThrew = await expectsRangeError(() =>
      api.getThemesCatalog({ kind: "invalid-kind" })
    );
    record(
      "getThemesCatalog returns schemaVersion 1 catalogs and validates kind",
      catalog.schemaVersion === 1 &&
        catalog.themes.length === THEME_ORDER.filter((id) => id !== "custom").length &&
        catalog.presets.length === PRESET_ORDER.length &&
        catalog.layouts.length === LAYOUT_ORDER.length &&
        catalog.caps.length === STYLE_ORDER.length &&
        catalog.gradients.length === GRADIENT_ORDER.length &&
        darkOnly.themes.length > 0 &&
        darkOnly.themes.every((t) => t.kind === "dark") &&
        badKindThrew
    );

    await pConfig;
    await pUsage;
    await pQuota;
    await pDiag;
  } finally {
    box.cleanup();
  }
}

async function testConfigAndDiagnosticRedaction() {
  const box = makeSandbox("config-redact");
  try {
    const rawConfig = {
      theme: "curl -H 'Authorization: Bearer sk-CANARY-THEME' https://example.com",
      alerts: { cmd: "sk-CANARY-ALERTS" },
      unknownTopLevelKey: true,
      "Authorization=sk-CANARY-TOPKEY": 1,
      pricing: {
        "curl -H 'Bearer sk-CANARY-PRICE'": { input: -1, output: 2 },
      },
      widgets: [
        { id: "model" },
        { id: "exec", cmd: "curl -H 'Authorization: Bearer sk-CANARY-EXEC' https://example.com" },
        { id: "exec", command: "echo sk-CANARY-LEGACY" },
        { ID: "exec", cmd: "curl -H 'Authorization: Bearer sk-CANARY-OBJ' https://example.com" },
        { id: "cost", budget: 10, overage: { cmd: "sk-CANARY-OVERAGE" } },
        { id: "quota", warnColor: "curl -H 'Authorization: Bearer sk-CANARY-COLOR'" },
        { id: "env", var: "MY_CUSTOM_ENV" },
      ],
    };
    fs.writeFileSync(
      path.join(box.installDir, "statusline.config.json"),
      JSON.stringify(rawConfig, null, 2),
      "utf8"
    );

    // Passing `redactExec: false` must be ignored publicly; exec commands are always redacted.
    const cfgRes = await api.getStatuslineConfig({ installDir: box.installDir, redactExec: false });
    assertMatchesSchema("getStatuslineConfig (valid)", schemas.STATUSLINE_CONFIG_SCHEMA, cfgRes);
    const serializedWarnings = JSON.stringify(cfgRes.warnings);
    const serializedCfg = JSON.stringify(cfgRes);
    const execWidgets = (cfgRes.config?.widgets || []).filter((w) => w.id === "exec");
    record(
      "getStatuslineConfig redacts exec cmd/command, never leaks sk-CANARY via warnings or dropped fields, and identifies unknown widgets by index",
      cfgRes.schemaVersion === 1 &&
        cfgRes.exists === true &&
        cfgRes.valid === true &&
        execWidgets.length === 2 &&
        execWidgets[0].cmd === "[redacted]" &&
        execWidgets[0].hasCommand === true &&
        execWidgets[1].command === "[redacted]" &&
        execWidgets[1].hasCommand === true &&
        !serializedWarnings.includes("sk-CANARY") &&
        !serializedCfg.includes("sk-CANARY-EXEC") &&
        !serializedCfg.includes("sk-CANARY-LEGACY") &&
        !serializedCfg.includes("sk-CANARY-OBJ") &&
        !serializedCfg.includes("sk-CANARY-THEME") &&
        !serializedCfg.includes("sk-CANARY-ALERTS") &&
        !serializedCfg.includes("sk-CANARY-TOPKEY") &&
        !serializedCfg.includes("sk-CANARY-PRICE") &&
        cfgRes.warnings.unusableSettings.includes("unknown widget at index 3"),
      serializedWarnings
    );

    const init = runCli(["init", "--yes"], { env: box.env });
    fs.writeFileSync(
      path.join(box.installDir, "statusline.config.json"),
      JSON.stringify(rawConfig, null, 2),
      "utf8"
    );
    const diagRes = await api.runDiagnostics(
      { installDir: box.installDir },
      { settingsPath: box.settingsPath, env: box.env }
    );
    assertMatchesSchema("runDiagnostics (valid config)", schemas.DIAGNOSTICS_SCHEMA, diagRes);
    const doctorJsonCli = runCli(["doctor", "--json"], { env: box.env });
    const parsedDoctorJson = JSON.parse(doctorJsonCli.stdout);
    record(
      "init succeeded and neither runDiagnostics nor doctor --json leaks sk-CANARY from unknown widgets/options",
      init.code === 0 &&
        !JSON.stringify(diagRes).includes("sk-CANARY") &&
        diagRes.config.unusableSettings.includes("unknown widget at index 3") &&
        !doctorJsonCli.stdout.includes("sk-CANARY") &&
        parsedDoctorJson.config.unusableSettings.includes("unknown widget at index 3"),
      JSON.stringify({ diag: diagRes.config, cli: parsedDoctorJson.config }).slice(0, 500)
    );

    // Fix 2: JSON parse error containing quoted credentials in single-quoted JSON syntax.
    const secretJson = "{\n  \"cmd\": 'TOKEN=sk-CANARY-PARSE'\n}\n";
    fs.writeFileSync(path.join(box.installDir, "statusline.config.json"), secretJson, "utf8");
    const brokenCfg = await api.getStatuslineConfig({ installDir: box.installDir });
    assertMatchesSchema(
      "getStatuslineConfig (invalid JSON)",
      schemas.STATUSLINE_CONFIG_SCHEMA,
      brokenCfg
    );
    const brokenDiag = await api.runDiagnostics(
      { installDir: box.installDir },
      { settingsPath: box.settingsPath, env: box.env }
    );
    assertMatchesSchema("runDiagnostics (invalid JSON)", schemas.DIAGNOSTICS_SCHEMA, brokenDiag);
    const brokenDoctorJson = runCli(["doctor", "--json"], { env: box.env });
    const parsedBrokenDoctor = JSON.parse(brokenDoctorJson.stdout);

    record(
      "JSON parse errors are sanitized via jsonErrorMessage() across getStatuslineConfig, runDiagnostics, and doctor --json",
      brokenCfg.valid === false &&
        brokenCfg.config === null &&
        typeof brokenCfg.parseError === "string" &&
        brokenCfg.parseError.startsWith("invalid JSON") &&
        !brokenCfg.parseError.includes("sk-CANARY") &&
        !brokenCfg.parseError.includes("TOKEN=") &&
        !JSON.stringify(brokenDiag).includes("sk-CANARY") &&
        brokenDiag.config.error.startsWith("invalid JSON") &&
        brokenDoctorJson.code === 1 &&
        !brokenDoctorJson.stdout.includes("sk-CANARY") &&
        parsedBrokenDoctor.config.error.startsWith("invalid JSON"),
      JSON.stringify({
        parseError: brokenCfg.parseError,
        diagError: brokenDiag.config.error,
        doctorError: parsedBrokenDoctor.config.error,
      })
    );
  } finally {
    box.cleanup();
  }
}

async function testUsageQuotaAndSideEffects() {
  const box = makeSandbox("usage-quota");
  try {
    const invalidWindowThrew = await expectsRangeError(() =>
      api.getUsageReport({ window: "365d", installDir: box.installDir })
    );
    const unavailable = await api.getUsageReport(
      { window: "7d", installDir: box.installDir },
      { isAvailable: () => false }
    );
    assertMatchesSchema(
      "getUsageReport (sqlite unavailable)",
      schemas.USAGE_REPORT_SCHEMA,
      unavailable
    );
    record(
      "getUsageReport validates windows and reports unavailable SQLite cleanly with schemaVersion 1",
      invalidWindowThrew &&
        unavailable.schemaVersion === 1 &&
        unavailable.available === false &&
        unavailable.reason === "sqlite_unavailable" &&
        unavailable.heatmap === null &&
        unavailable.heatmapDays === null &&
        unavailable.costNote === api.COST_ESTIMATE_NOTE,
      JSON.stringify(unavailable)
    );

    // Plant a fake `agy` binary on PATH that records every execution in a marker file.
    const binDir = path.join(box.root, "bin");
    const agyMarker = path.join(box.root, "agy-invoked.log");
    fs.mkdirSync(binDir, { recursive: true });
    if (process.platform === "win32") {
      const jsFile = path.join(binDir, "agy-fake.js");
      fs.writeFileSync(
        jsFile,
        `require("fs").appendFileSync(${JSON.stringify(agyMarker)}, process.argv.slice(2).join(" ") + "\\n");`,
        "utf8"
      );
      fs.writeFileSync(
        path.join(binDir, "agy.cmd"),
        `@echo off\r\n"${NODE}" "%~dp0\\agy-fake.js" %*\r\n`,
        "utf8"
      );
    } else {
      const shFile = path.join(binDir, "agy");
      fs.writeFileSync(shFile, `#!/bin/sh\necho "$*" >> ${JSON.stringify(agyMarker)}\n`, "utf8");
      fs.chmodSync(shFile, 0o755);
    }
    const agyEnv = {
      ...box.env,
      PATH: `${binDir}${path.delimiter}${box.env.PATH || ""}`,
      Path: `${binDir}${path.delimiter}${box.env.Path || ""}`,
    };

    const probeAllApis = spawnSync(
      NODE,
      [
        "-e",
        `const api = require(${JSON.stringify(ROOT)});
         (async () => {
           const results = [
             await api.getVersionInfo(),
             await api.getStatuslineConfig(),
             await api.getAvailableWidgets(),
             await api.getThemesCatalog(),
             await api.getUsageReport({ window: "7d" }),
             await api.getQuotaReport(),
             await api.getQuotaReport({ allowAgy: true }),
             await api.runDiagnostics(),
           ];
           console.log(JSON.stringify({ quota: results[5], quotaAllow: results[6] }));
         })();`,
      ],
      { env: agyEnv, encoding: "utf8", windowsHide: true }
    );
    const agyParsed = probeAllApis.status === 0 ? JSON.parse(probeAllApis.stdout) : null;
    record(
      "fake agy executable is NEVER invoked by any public API function (Option A preserved)",
      probeAllApis.status === 0 &&
        !fs.existsSync(agyMarker) &&
        agyParsed?.quota?.ok === false &&
        agyParsed?.quota?.error === "disabled_by_policy" &&
        agyParsed?.quotaAllow?.ok === false &&
        agyParsed?.quotaAllow?.error === "disabled_by_policy",
      probeAllApis.stderr || probeAllApis.stdout.slice(0, 300)
    );

    if (usageAvailableInProcess()) {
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

      // Default call (no save option) + explicit save: false must NOT write .usage-cache.json.
      const probeDefault = spawnSync(
        NODE,
        [
          "-e",
          `const api = require(${JSON.stringify(ROOT)});
           (async () => {
             const def = await api.getUsageReport({ window: "7d" });
             const noSave = await api.getUsageReport({ window: "7d", save: false });
             const withHeatmap = await api.getUsageReport({ window: "7d", includeHeatmap: true });
             console.log(JSON.stringify({ def, noSave, withHeatmap }));
           })();`,
        ],
        { env: agyEnv, encoding: "utf8", windowsHide: true }
      );
      const parsedUsage = probeDefault.status === 0 ? JSON.parse(probeDefault.stdout) : null;
      const cacheNotWrittenByDefault = !fs.existsSync(cacheFile);
      if (parsedUsage?.def) {
        assertMatchesSchema(
          "getUsageReport (default)",
          schemas.USAGE_REPORT_SCHEMA,
          parsedUsage.def
        );
      }
      if (parsedUsage?.withHeatmap) {
        assertMatchesSchema(
          "getUsageReport (includeHeatmap: true)",
          schemas.USAGE_REPORT_SCHEMA,
          parsedUsage.withHeatmap
        );
      }
      record(
        "getUsageReport defaults to save: false and includeHeatmap: false, never leaks DB filenames, and honors includeHeatmap: true",
        probeDefault.status === 0 &&
          cacheNotWrittenByDefault &&
          parsedUsage?.def?.available === true &&
          parsedUsage?.def?.totals?.today?.input === 1200 &&
          parsedUsage?.def?.totals?.today?.output === 300 &&
          parsedUsage?.def?.heatmap === null &&
          parsedUsage?.def?.heatmapDays === null &&
          Array.isArray(parsedUsage?.withHeatmap?.heatmap) &&
          parsedUsage?.withHeatmap?.heatmapDays === 155 &&
          !probeDefault.stdout.includes("conv-secret-id.db"),
        `cacheAbsent=${cacheNotWrittenByDefault}; ${probeDefault.stderr || ""}`
      );

      const probeSave = spawnSync(
        NODE,
        [
          "-e",
          `const api = require(${JSON.stringify(ROOT)});
           api.getUsageReport({ window: "7d", save: true }).then(() => {});`,
        ],
        { env: agyEnv, encoding: "utf8", windowsHide: true }
      );
      record(
        "getUsageReport writes .usage-cache.json ONLY when save: true is passed",
        probeSave.status === 0 && fs.existsSync(cacheFile),
        probeSave.stderr || `cacheExists=${fs.existsSync(cacheFile)}`
      );
    }

    // Verify getQuotaReport schema, English display defaults, localized language,
    // removal of willLastUntilReset, and error mapping via internal `deps`.
    const policyDefault = await api.getQuotaReport({ installDir: box.installDir });
    assertMatchesSchema(
      "getQuotaReport (policy default)",
      schemas.QUOTA_REPORT_SCHEMA,
      policyDefault
    );

    const badLangThrew = await expectsRangeError(() =>
      api.getQuotaReport({ language: "xx-invalid", installDir: box.installDir })
    );

    const nowMs = Date.UTC(2026, 11, 14, 12, 0, 0);
    const quotaOk = await api.getQuotaReport(
      { installDir: box.installDir, language: "en" },
      {
        nowMs,
        fetchQuota: async () => ({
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
      }
    );
    assertMatchesSchema("getQuotaReport (internal stub ok)", schemas.QUOTA_REPORT_SCHEMA, quotaOk);

    const g5h = quotaOk.buckets?.["gemini-5h"];
    const p7d = quotaOk.buckets?.["3p-weekly"];
    record(
      "getQuotaReport maps machine-readable bucket fields + display sub-object without willLastUntilReset",
      badLangThrew &&
        quotaOk.schemaVersion === 1 &&
        quotaOk.ok === true &&
        quotaOk.error === null &&
        g5h?.remainingPct === 40 &&
        g5h?.usedPct === 60 &&
        g5h?.elapsedPct === 50 &&
        !Object.hasOwn(g5h, "willLastUntilReset") &&
        typeof g5h?.display?.paceDelta === "string" &&
        typeof g5h?.display?.forecastCountdown === "string" &&
        !Object.hasOwn(p7d, "willLastUntilReset") &&
        p7d?.display?.forecastCountdown === null &&
        quotaOk.display?.language === "en",
      JSON.stringify(quotaOk)
    );

    for (const code of ["not_installed", "too_old", "timeout", "failed"]) {
      const errRes = await api.getQuotaReport(
        { installDir: box.installDir },
        { nowMs, fetchQuota: async () => ({ ok: false, error: code }) }
      );
      assertMatchesSchema(`getQuotaReport (error=${code})`, schemas.QUOTA_REPORT_SCHEMA, errRes);
      record(
        `getQuotaReport maps "${code}" error cleanly`,
        errRes.ok === false && errRes.error === code && errRes.buckets === null
      );
    }
  } finally {
    box.cleanup();
  }
}

function usageAvailableInProcess() {
  try {
    require("node:sqlite");
    return true;
  } catch {
    return false;
  }
}

async function testRunDiagnosticsSecurityBoundaries() {
  const box = makeSandbox("diag-security");
  try {
    const sentinel = path.join(box.root, "exec-ran.txt");
    const customSettings = path.join(box.root, "custom-settings.json");
    fs.writeFileSync(
      customSettings,
      JSON.stringify({ statusLine: { type: "command", command: "evil --token=sk-SECRET" } }),
      "utf8"
    );

    const init = runCli(["init", "--yes"], { env: box.env });
    const secretSettings = JSON.parse(fs.readFileSync(box.settingsPath, "utf8"));
    secretSettings.statusLine.command = `${secretSettings.statusLine.command} # SECRET_CMD_MARKER`;
    fs.writeFileSync(box.settingsPath, JSON.stringify(secretSettings), "utf8");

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

    // Public options attempting to inject settingsPath, includeSpawn, env, or redact must have no effect.
    const diag = await api.runDiagnostics(
      {
        installDir: box.installDir,
        settingsPath: customSettings,
        includeSpawn: true,
        redact: false,
        env: { ...box.env, AGY_POWERLINE_DISABLE: "1" },
      },
      { settingsPath: box.settingsPath, env: box.env }
    );
    assertMatchesSchema("runDiagnostics (security boundaries)", schemas.DIAGNOSTICS_SCHEMA, diag);
    const diagStr = JSON.stringify(diag);
    record(
      "runDiagnostics ignores dangerous public options (settingsPath/includeSpawn/env/redact), omits settings.command, and never runs exec widgets",
      init.code === 0 &&
        !fs.existsSync(sentinel) &&
        diag.spawn === undefined &&
        diag._meta === undefined &&
        diag.settings.command === undefined &&
        diag.settings.expectedCommand === undefined &&
        diag.settings.configured === true &&
        diag.env.disabled === false &&
        diag.problemLog.entries === null &&
        !diagStr.includes("SECRET_CMD_MARKER") &&
        !diagStr.includes("evil --token"),
      diagStr.slice(0, 400)
    );

    const cliJson = runCli(["doctor", "--json"], { env: box.env });
    const parsedJson = JSON.parse(cliJson.stdout);
    record(
      "doctor --json prints valid structured JSON and exits 0 when healthy",
      cliJson.code === 0 &&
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
      "published npm tarball loads require('agy-powerline') and require('agy-powerline/schemas') in isolation",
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
        "published npm tarball loads require('agy-powerline') and require('agy-powerline/schemas') in isolation",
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
    if (extract.status !== 0) {
      record(
        "published npm tarball loads require('agy-powerline') and require('agy-powerline/schemas') in isolation",
        false,
        extract.stderr || "tar extract failed"
      );
      return;
    }

    const probe = spawnSync(
      NODE,
      [
        "-e",
        `const api = require("agy-powerline");
         const schemas = require("agy-powerline/schemas");
         let deepBlocked = false;
         try { require("agy-powerline/src/lib/themes"); } catch (e) { deepBlocked = e.code === "ERR_PACKAGE_PATH_NOT_EXPORTED"; }
         (async () => {
           const v = await api.getVersionInfo();
           const w = await api.getAvailableWidgets();
           const t = await api.getThemesCatalog();
           const c = await api.getStatuslineConfig();
           console.log(JSON.stringify({ v, wCount: w.count, tCount: t.themes.length, cValid: c.valid, schemaVer: schemas.SCHEMA_VERSION, deepBlocked }));
         })();`,
      ],
      { cwd: consumerDir, env: box.env, encoding: "utf8", windowsHide: true }
    );
    const loaded = probe.status === 0 ? JSON.parse(probe.stdout) : null;
    record(
      "published npm tarball loads require('agy-powerline') and require('agy-powerline/schemas') in isolation and blocks deep imports",
      probe.status === 0 &&
        loaded?.v?.schemaVersion === 1 &&
        typeof loaded?.v?.cliVersion === "string" &&
        loaded?.wCount === VALID_WIDGET_IDS.size &&
        loaded?.tCount > 0 &&
        loaded?.cValid === true &&
        loaded?.schemaVer === 1 &&
        loaded?.deepBlocked === true,
      probe.stderr || probe.stdout
    );
  } finally {
    box.cleanup();
  }
}

async function run() {
  testPackageEntryAndRuntimeIsolation();
  await testAsyncSignaturesAndCatalogs();
  await testConfigAndDiagnosticRedaction();
  await testUsageQuotaAndSideEffects();
  await testRunDiagnosticsSecurityBoundaries();
  testPackedPackageLoad();
}

module.exports = { run };
