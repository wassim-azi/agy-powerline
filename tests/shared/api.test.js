// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { record, runCli, NODE, ROOT } = require("../helpers");
const { buildRuntimeBundle } = require("../../src/cli/bundle");
const { RUNTIME_FILES } = require("../../src/lib/paths");
const { WIDGET_DEFINITIONS, VALID_WIDGET_IDS } = require("../../src/lib/widgets");
const { WIDGET_CATEGORIES, WIDGET_CATEGORY_ORDER } = require("../../src/lib/catalog");
const { THEMES, THEME_ORDER, GRADIENT_ORDER, buildCustomTheme } = require("../../src/lib/themes");
const { PRESET_ORDER, LAYOUT_ORDER } = require("../../src/lib/config");
const { STYLE_ORDER } = require("../../src/lib/powerline");
const {
  droppedSettings,
  overageIssues,
  widgetOptionIssues,
  safePricingIssues,
} = require("../../src/lib/config-check");
const { setLogDir, logWarning } = require("../../src/lib/log");
const { makeUsageDb } = require("./syscalls.test");
const api = require("../../src/api");
const schemas = require("../../src/api-schemas");

const RUNTIME_BUNDLE_SHA256 = "9b374c54587876e6233e29d45abe1ea615a4f985ed9548db86d3345ef39f1f13";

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

function runInSandbox(code, env) {
  const res = spawnSync(NODE, ["-e", code], { env, encoding: "utf8", windowsHide: true });
  if (res.status !== 0) {
    throw new Error(`sandbox child exited ${res.status}: ${res.stderr || res.stdout}`);
  }
  return JSON.parse(res.stdout);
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

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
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

  // Module-restriction invariant mirroring tests/shared/usage-quota.test.js:
  // scan all of src/, allowing only src/cli/usage.js to require agy-quota.
  const srcJsFiles = walkFiles(path.join(ROOT, "src")).filter((file) => file.endsWith(".js"));
  const unauthorized = [];
  let sawUsageRequire = false;
  for (const file of srcJsFiles) {
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    const source = fs.readFileSync(file, "utf8");
    if (rel === "src/cli/agy-quota.js") {
      continue;
    }
    if (rel === "src/cli/usage.js") {
      sawUsageRequire = /require\(["']\.\/agy-quota["']\)/.test(source);
      continue;
    }
    if (/agy-quota|fetchAgyQuota/.test(source)) {
      unauthorized.push(rel);
    }
  }
  record(
    "across all of src/, only src/cli/usage.js may import or call agy-quota",
    sawUsageRequire && unauthorized.length === 0,
    `sawUsageRequire=${sawUsageRequire}, unauthorized=${JSON.stringify(unauthorized)}`
  );

  const bundleDigest = crypto
    .createHash("sha256")
    .update(buildRuntimeBundle(), "utf8")
    .digest("hex");
  record(
    "buildRuntimeBundle() output matches pinned SHA-256",
    bundleDigest === RUNTIME_BUNDLE_SHA256,
    bundleDigest
  );

  const quietLoad = spawnSync(
    NODE,
    ["-e", 'require("agy-powerline"); require("agy-powerline/schemas");'],
    { cwd: ROOT, encoding: "utf8", windowsHide: true }
  );
  record(
    "require('agy-powerline') writes nothing to stdout or stderr",
    quietLoad.status === 0 && quietLoad.stdout === "" && quietLoad.stderr === "",
    JSON.stringify({
      status: quietLoad.status,
      stdout: quietLoad.stdout,
      stderr: quietLoad.stderr,
    })
  );
}

async function testAsyncSignaturesAndCatalogs() {
  const box = makeSandbox("version");
  try {
    const pVersion = api.getVersionInfo({ installDir: box.installDir });
    const pWidgets = api.getAvailableWidgets();
    const pThemes = api.getThemesCatalog();
    const pConfig = api.getStatuslineConfig({ installDir: box.installDir });
    const pUsage = api.getUsageReport(
      { window: "7d", installDir: box.installDir },
      { isAvailable: () => false }
    );
    const pQuota = api.getQuotaReport({ installDir: box.installDir });
    const pDiag = api.runDiagnostics({ installDir: box.installDir });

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

    const missingCfg = await pConfig;
    assertMatchesSchema(
      "getStatuslineConfig (missing config)",
      schemas.STATUSLINE_CONFIG_SCHEMA,
      missingCfg
    );
    record(
      "getStatuslineConfig reports exists: false, valid: true, and default config when file is absent",
      missingCfg.schemaVersion === 1 &&
        missingCfg.exists === false &&
        missingCfg.valid === true &&
        missingCfg.parseError === null &&
        missingCfg.config !== null
    );

    const missingDiag = await pDiag;
    assertMatchesSchema(
      "runDiagnostics (missing installation)",
      schemas.DIAGNOSTICS_SCHEMA,
      missingDiag
    );
    record(
      "runDiagnostics reports missing installation cleanly without throwing",
      missingDiag.schemaVersion === 1 &&
        missingDiag.status === "fail" &&
        missingDiag.hasStatuslineScript === false &&
        missingDiag.launcherNode === null &&
        missingDiag.failedCount > 0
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
    const withMeta = await api.getVersionInfo({ installDir: box.installDir });
    assertMatchesSchema("getVersionInfo (installed)", schemas.VERSION_INFO_SCHEMA, withMeta);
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
    assertMatchesSchema(
      "getAvailableWidgets (category=quota)",
      schemas.AVAILABLE_WIDGETS_SCHEMA,
      quotaOnly
    );
    const modelOnly = await api.getAvailableWidgets({ id: "model" });
    const sessionIdOnly = await api.getAvailableWidgets({ id: "sessionId" });
    const modelNoOpts = await api.getAvailableWidgets({ id: "model", includeOptions: false });
    const allWithOpts = await api.getAvailableWidgets({ includeOptions: true });
    assertMatchesSchema("getAvailableWidgets (by id)", schemas.AVAILABLE_WIDGETS_SCHEMA, modelOnly);
    assertMatchesSchema(
      "getAvailableWidgets (sessionId)",
      schemas.AVAILABLE_WIDGETS_SCHEMA,
      sessionIdOnly
    );
    assertMatchesSchema(
      "getAvailableWidgets (full)",
      schemas.AVAILABLE_WIDGETS_SCHEMA,
      allWithOpts
    );
    const sidFullOpt = sessionIdOnly.widgets[0]?.options?.find((opt) => opt.key === "full");
    record(
      "getAvailableWidgets({ id: 'sessionId' }) exposes full and maxWidth options under agent category",
      sessionIdOnly.count === 1 &&
        sessionIdOnly.widgets[0]?.category === "agent" &&
        Boolean(sidFullOpt) &&
        JSON.stringify(sidFullOpt.values) === JSON.stringify([null, true]) &&
        sessionIdOnly.widgets[0]?.options?.some((opt) => opt.key === "maxWidth"),
      JSON.stringify(sessionIdOnly.widgets[0])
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
      `compactBytes=${compactBytes}, count=${compactWidgets.count}`
    );

    const catalog = await pThemes;
    assertMatchesSchema("getThemesCatalog", schemas.THEMES_CATALOG_SCHEMA, catalog);
    const darkOnly = await api.getThemesCatalog({ kind: "dark" });
    const lightOnly = await api.getThemesCatalog({ kind: "light" });
    const colorblindOnly = await api.getThemesCatalog({ kind: "colorblind" });
    assertMatchesSchema("getThemesCatalog (kind=dark)", schemas.THEMES_CATALOG_SCHEMA, darkOnly);
    assertMatchesSchema("getThemesCatalog (kind=light)", schemas.THEMES_CATALOG_SCHEMA, lightOnly);
    assertMatchesSchema(
      "getThemesCatalog (kind=colorblind)",
      schemas.THEMES_CATALOG_SCHEMA,
      colorblindOnly
    );
    const badKindThrew = await expectsRangeError(() =>
      api.getThemesCatalog({ kind: "invalid-kind" })
    );
    const unfilteredIds = catalog.themes.map((t) => t.id).sort();
    const combinedIds = [
      ...darkOnly.themes.map((t) => t.id),
      ...lightOnly.themes.map((t) => t.id),
      ...colorblindOnly.themes.map((t) => t.id),
    ];
    const combinedUniqueSorted = [...new Set(combinedIds)].sort();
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
        lightOnly.themes.length > 0 &&
        lightOnly.themes.every((t) => t.kind === "light") &&
        colorblindOnly.themes.length > 0 &&
        colorblindOnly.themes.every((t) => t.kind === "colorblind") &&
        catalog.themes.every((t) => t.kind === THEMES[t.id].kind) &&
        combinedIds.length === combinedUniqueSorted.length &&
        JSON.stringify(combinedUniqueSorted) === JSON.stringify(unfilteredIds) &&
        badKindThrew,
      `dark=${darkOnly.themes.length}, light=${lightOnly.themes.length}, colorblind=${colorblindOnly.themes.length}, total=${catalog.themes.length}`
    );

    await pUsage;
    await pQuota;
  } finally {
    box.cleanup();
  }
}

async function testCustomThemeConfig() {
  const box = makeSandbox("custom-theme");
  const read = async (customTheme) => {
    fs.writeFileSync(
      path.join(box.installDir, "statusline.config.json"),
      JSON.stringify({ theme: "custom", customTheme }),
      "utf8"
    );
    const result = await api.getStatuslineConfig({ installDir: box.installDir });
    assertMatchesSchema(
      "getStatuslineConfig (customTheme)",
      schemas.STATUSLINE_CONFIG_SCHEMA,
      result
    );
    return result.config.customTheme;
  };
  try {
    const doc = fs.readFileSync(path.join(ROOT, "docs", "configuration.md"), "utf8");
    const block = doc.match(/## Custom theme[\s\S]*?```json\s*([\s\S]*?)\s*```/);
    const documented = {
      ...JSON.parse(block[1]).customTheme,
      description: "Neon on black",
    };
    const shown = await read(documented);
    record(
      "getStatuslineConfig returns the documented customTheme unchanged",
      JSON.stringify(Object.entries(shown).sort()) ===
        JSON.stringify(Object.entries(documented).sort()) &&
        JSON.stringify(buildCustomTheme(shown)) === JSON.stringify(buildCustomTheme(documented)),
      JSON.stringify(shown)
    );

    const flat = await read({ base: "dark-neon", model: "#ff0000" });
    record(
      "getStatuslineConfig leaves out flat customTheme colors, which the bar ignores",
      JSON.stringify(flat) === JSON.stringify({ base: "dark-neon" }),
      JSON.stringify(flat)
    );

    const secret = "curl -H 'Bearer CANARY_CUSTOM_THEME'";
    const safe = await read({
      name: { cmd: secret },
      description: [secret],
      base: secret,
      model: secret,
      extra: secret,
      colors: {
        model: secret,
        context: { cmd: secret },
        git: [1, 2, secret],
        meta: [1, 2, 3, secret],
        unknownSlot: secret,
        weekly: "#ffffff",
      },
    });
    record(
      "getStatuslineConfig keeps only parseable customTheme colors and a safe base",
      JSON.stringify(safe) === JSON.stringify({ colors: { weekly: "#ffffff" } }),
      JSON.stringify(safe)
    );
  } finally {
    box.cleanup();
  }
}

async function testConfigAndDiagnosticRedaction() {
  const box = makeSandbox("config-redact");
  try {
    // Adversarial config exercising every warning generator, non-string/missing IDs,
    // malformed nested widgets, objects, arrays, URLs, tokens, and passthrough objects.
    const adversarialRaw = {
      theme: { cmd: "CANARY_01_THEME_OBJ" },
      layout: ["CANARY_02_LAYOUT_ARR"],
      color: "https://example.com/CANARY_03_COLOR_URL",
      gradient: [{ cmd: "CANARY_04_GRADIENT_OBJ" }],
      meterStyle: { secret: "CANARY_05_METER_OBJ" },
      resetFormat: "curl -H 'Bearer CANARY_06_RESET_STR'",
      alerts: { cmd: "CANARY_07_ALERTS_OBJ" },
      quotaMode: ["CANARY_08_QUOTA_MODE_ARR"],
      alignment: "sk-CANARY_09_ALIGNMENT_TOKEN",
      overflow: { nested: "CANARY_10_OVERFLOW_OBJ" },
      maxWidth: ["CANARY_11_MAXWIDTH_ARR"],
      thresholds: {
        quotaWarn: 30,
        extraSecret: { cmd: "CANARY_12_THRESHOLD_EXTRA" },
      },
      customTheme: {
        base: "dark-neon",
        model: "#00ffaa",
        evilExtra: { cmd: "CANARY_13_CUSTOM_THEME_EXTRA" },
        context: { cmd: "CANARY_14_CUSTOM_THEME_COLOR_OBJ" },
      },
      "Authorization=CANARY_15_TOPKEY": true,
      "sk-CANARY_16_TOPKEY_TOKEN": true,
      pricing: {
        "curl -H 'Bearer CANARY_17_PRICING_CMD'": { input: -1, output: 2 },
        "https://evil.com/CANARY_18_PRICING_URL": "bad",
      },
      widgets: [
        null,
        42,
        ["CANARY_19_ARRAY_WIDGET"],
        {},
        { ID: "exec", nested: { cmd: "CANARY_20_NO_ID_NESTED_OBJ" } },
        { id: { cmd: "CANARY_21_OBJECT_ID" } },
        { id: ["CANARY_22_ARRAY_ID"] },
        { id: 123, budgetMode: { cmd: "CANARY_23_NUM_ID_OPT_OBJ" } },
        { id: "https://evil.com/CANARY_24_STR_ID_URL" },
        { id: "sk-CANARY_25_STR_ID_TOKEN" },
        { id: "exec", cmd: "curl -H 'Authorization: Bearer CANARY_26_EXEC_CMD'" },
        { id: "exec", command: "echo CANARY_27_EXEC_LEGACY" },
        { id: "model", cmd: "CANARY_28_NONEXEC_CMD", extra: { secret: "CANARY_29_WIDGET_NESTED" } },
        { id: "cost", budget: 10, overage: { cmd: "CANARY_30_OVERAGE_OBJ" } },
        { id: "cost", budget: 10, overage: "sk-CANARY_31_OVERAGE_STR" },
        {
          id: "quota",
          budgetMode: { cmd: "CANARY_32_BUDGET_MODE_OBJ" },
          showAbove: ["CANARY_33_SHOW_ABOVE_ARR"],
          showBelow: "sk-CANARY_34_SHOW_BELOW_STR",
          warnColor: "curl -H 'Authorization: Bearer CANARY_35_WARN_COLOR'",
          compactionLimit: { secret: "CANARY_36_COMPACTION_OBJ" },
          bucket: "https://evil.com/CANARY_37_BUCKET_URL",
        },
        { id: "sessionId", full: "sk-CANARY_40_FULL_STR" },
        { id: "sessionId", full: { cmd: "CANARY_41_FULL_OBJ" } },
      ],
    };

    // Directly test every config-check warning generator in safe mode.
    const safeWarningsCombined = JSON.stringify({
      dropped: droppedSettings(adversarialRaw, { safe: true }),
      overage: overageIssues(adversarialRaw, { safe: true }),
      options: widgetOptionIssues(adversarialRaw, { safe: true }),
      pricing: safePricingIssues(adversarialRaw),
    });
    const alertsArrDropped = JSON.stringify(
      droppedSettings({ alerts: ["CANARY_38_ALERTS_ARR"] }, { safe: true })
    );
    record(
      "every config-check warning generator in safe mode suppresses all 40 secret canaries",
      !safeWarningsCombined.includes("CANARY_") &&
        !alertsArrDropped.includes("CANARY_") &&
        safeWarningsCombined.includes("unknown widget at index 0") &&
        safeWarningsCombined.includes("unknown widget at index 4") &&
        safeWarningsCombined.includes("unknown widget at index 5"),
      safeWarningsCombined.slice(0, 400)
    );

    const fullSafeIssues = widgetOptionIssues(
      {
        widgets: [
          { id: "sessionId", full: "sk-CANARY_FULL" },
          { id: "sessionId", full: { bad: true } },
          { id: "sessionId", full: "yes" },
          { id: "https://evil.com/CANARY", full: "sk-CANARY_BAD_ID" },
        ],
      },
      { safe: true }
    );
    record(
      "widgetOptionIssues safe mode redacts unsafe full values while keeping safe identifiers",
      !JSON.stringify(fullSafeIssues).includes("CANARY_") &&
        fullSafeIssues.some((s) => s.includes('(invalid string) on "sessionId"')) &&
        fullSafeIssues.some((s) => s.includes('(object) on "sessionId"')) &&
        fullSafeIssues.some((s) => s.includes('"yes" on "sessionId"')) &&
        fullSafeIssues.some((s) => s.includes("at index 3")),
      JSON.stringify(fullSafeIssues)
    );

    const init = runCli(["init", "--yes"], { env: box.env });
    fs.writeFileSync(
      path.join(box.installDir, "statusline.config.json"),
      JSON.stringify(adversarialRaw, null, 2),
      "utf8"
    );

    const cfgRes = await api.getStatuslineConfig({ installDir: box.installDir, redactExec: false });
    assertMatchesSchema(
      "getStatuslineConfig (adversarial valid)",
      schemas.STATUSLINE_CONFIG_SCHEMA,
      cfgRes
    );

    const diagRes = runInSandbox(
      `const api = require(${JSON.stringify(ROOT)});
       api.runDiagnostics().then((r) => console.log(JSON.stringify(r)));`,
      box.env
    );
    assertMatchesSchema("runDiagnostics (adversarial valid)", schemas.DIAGNOSTICS_SCHEMA, diagRes);

    const doctorJsonCli = runCli(["doctor", "--json"], { env: box.env });
    const parsedDoctorJson = JSON.parse(doctorJsonCli.stdout);

    const allOutputs = [JSON.stringify(cfgRes), JSON.stringify(diagRes), doctorJsonCli.stdout];
    record(
      "no CANARY_ secret appears anywhere in getStatuslineConfig, runDiagnostics, or doctor --json",
      init.code === 0 &&
        allOutputs.every((text) => !text.includes("CANARY_")) &&
        cfgRes.warnings.unusableSettings.includes("unknown widget at index 4") &&
        diagRes.config.unusableSettings.includes("unknown widget at index 4") &&
        parsedDoctorJson.config.unusableSettings.includes("unknown widget at index 4"),
      allOutputs
        .map((t) => (t.match(/CANARY_\w+/g) || []).join(","))
        .filter(Boolean)
        .join(" | ")
    );

    // Fix 2: JSON parse error containing quoted credentials in single-quoted JSON syntax.
    const secretJson = "{\n  \"cmd\": 'TOKEN=CANARY_39_PARSE_ERR'\n}\n";
    fs.writeFileSync(path.join(box.installDir, "statusline.config.json"), secretJson, "utf8");
    const brokenCfg = await api.getStatuslineConfig({ installDir: box.installDir });
    assertMatchesSchema(
      "getStatuslineConfig (invalid JSON)",
      schemas.STATUSLINE_CONFIG_SCHEMA,
      brokenCfg
    );

    const brokenDiag = runInSandbox(
      `const api = require(${JSON.stringify(ROOT)});
       api.runDiagnostics().then((r) => console.log(JSON.stringify(r)));`,
      box.env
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
        !JSON.stringify(brokenCfg).includes("CANARY_") &&
        !JSON.stringify(brokenCfg).includes("TOKEN=") &&
        !JSON.stringify(brokenDiag).includes("CANARY_") &&
        brokenDiag.config.error.startsWith("invalid JSON") &&
        brokenDoctorJson.code === 1 &&
        !brokenDoctorJson.stdout.includes("CANARY_") &&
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

    const agyParsed = runInSandbox(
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
      agyEnv
    );
    record(
      "fake agy executable is NEVER invoked by any public API function (only npx agy-powerline usage runs agy)",
      !fs.existsSync(agyMarker) &&
        agyParsed?.quota?.ok === false &&
        agyParsed?.quota?.error === "disabled_by_policy" &&
        agyParsed?.quotaAllow?.ok === false &&
        agyParsed?.quotaAllow?.error === "disabled_by_policy",
      JSON.stringify(agyParsed)
    );

    if (usageAvailableInProcess()) {
      fs.writeFileSync(
        path.join(box.installDir, "statusline.config.json"),
        JSON.stringify({ theme: "dark-neon" }),
        "utf8"
      );
      const convDir = path.join(box.home, ".gemini", "antigravity-cli", "conversations");
      fs.mkdirSync(convDir, { recursive: true });
      // makeUsageDb stamps its one response an hour before nowMs. On the real
      // clock, between local midnight and 1 a.m. that hour is yesterday and
      // "today" reads 0 tokens. So the calls get a fixed now (the API's
      // deps.now) and the child a fixed TZ: the response is always today.
      const nowMs = Date.UTC(2026, 11, 14, 12, 0, 0);
      makeUsageDb(path.join(convDir, "conv-secret-id.db"), nowMs);
      const cacheFile = path.join(box.installDir, ".usage-cache.json");
      const cacheAbsentBefore = !fs.existsSync(cacheFile);

      // Default call (no save option) + explicit save: false must NOT write .usage-cache.json.
      const parsedUsage = runInSandbox(
        `const api = require(${JSON.stringify(ROOT)});
         (async () => {
           const deps = { now: ${nowMs} };
           const def = await api.getUsageReport({ window: "7d" }, deps);
           const noSave = await api.getUsageReport({ window: "7d", save: false }, deps);
           const withHeatmap = await api.getUsageReport({ window: "7d", includeHeatmap: true }, deps);
           console.log(JSON.stringify({ def, noSave, withHeatmap }));
         })();`,
        { ...agyEnv, TZ: "UTC" }
      );
      const cacheNotWrittenByDefault = !fs.existsSync(cacheFile);
      assertMatchesSchema("getUsageReport (default)", schemas.USAGE_REPORT_SCHEMA, parsedUsage.def);
      assertMatchesSchema(
        "getUsageReport (includeHeatmap: true)",
        schemas.USAGE_REPORT_SCHEMA,
        parsedUsage.withHeatmap
      );
      // Each condition is named, so a failure lists every one that broke.
      const usageChecks = {
        cacheAbsentBefore,
        cacheAbsentAfter: cacheNotWrittenByDefault,
        available: parsedUsage?.def?.available === true,
        todayInput: parsedUsage?.def?.totals?.today?.input === 1200,
        todayOutput: parsedUsage?.def?.totals?.today?.output === 300,
        noHeatmapByDefault: parsedUsage?.def?.heatmap === null,
        noHeatmapDaysByDefault: parsedUsage?.def?.heatmapDays === null,
        heatmapWhenAsked: Array.isArray(parsedUsage?.withHeatmap?.heatmap),
        heatmapDaysWhenAsked: parsedUsage?.withHeatmap?.heatmapDays === 155,
        noDbFilename: !JSON.stringify(parsedUsage).includes("conv-secret-id.db"),
      };
      const failedUsageChecks = Object.keys(usageChecks).filter((name) => !usageChecks[name]);
      record(
        "getUsageReport defaults to save: false and includeHeatmap: false, never leaks DB filenames, and honors includeHeatmap: true",
        failedUsageChecks.length === 0,
        `failed: ${failedUsageChecks.join(", ")} (today: ${JSON.stringify(parsedUsage?.def?.totals?.today)})`
      );

      runInSandbox(
        `const api = require(${JSON.stringify(ROOT)});
         api.getUsageReport({ window: "7d", save: true }).then(() => console.log("{}"));`,
        agyEnv
      );
      record(
        "getUsageReport writes .usage-cache.json ONLY when save: true is passed",
        fs.existsSync(cacheFile),
        `cacheExists=${fs.existsSync(cacheFile)}`
      );
    } else {
      record(
        `getUsageReport SQLite cache/heatmap checks skipped: needs node:sqlite (Node ${process.version})`,
        true
      );
    }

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
        isAvailable: () => false,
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
        { nowMs, isAvailable: () => false, fetchQuota: async () => ({ ok: false, error: code }) }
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

    setLogDir(box.installDir, true);
    logWarning("DIAG_TEST_WARNING", { message: "sample diagnostic note" });
    setLogDir(null);

    // Passing settingsPath/includeSpawn/env/redact in either arg 1 or arg 2 must have no effect.
    const diag = runInSandbox(
      `const api = require(${JSON.stringify(ROOT)});
       const bad = {
         installDir: ${JSON.stringify(box.installDir)},
         settingsPath: ${JSON.stringify(customSettings)},
         includeSpawn: true,
         includeProblemLog: true,
         redact: false,
         env: { AGY_POWERLINE_DISABLE: "1" },
       };
       api.runDiagnostics(bad, bad).then((r) => console.log(JSON.stringify(r)));`,
      box.env
    );
    assertMatchesSchema("runDiagnostics (healthy + problemLog)", schemas.DIAGNOSTICS_SCHEMA, diag);
    const diagStr = JSON.stringify(diag);
    record(
      "runDiagnostics exposes no deps seam (arg 1 & arg 2 ignored for settingsPath/includeSpawn/env/redact), omits settings.command, and never runs exec widgets",
      init.code === 0 &&
        api.runDiagnostics.length <= 1 &&
        api.getVersionInfo.length <= 1 &&
        !fs.existsSync(sentinel) &&
        diag.spawn === undefined &&
        diag._meta === undefined &&
        diag.settings.command === undefined &&
        diag.settings.expectedCommand === undefined &&
        diag.settings.configured === true &&
        diag.env.disabled === false &&
        diag.problemLog.count === 1 &&
        Array.isArray(diag.problemLog.entries) &&
        diag.problemLog.entries.length === 1 &&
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

    const esmProbe = spawnSync(
      NODE,
      [
        "--input-type=module",
        "-e",
        `import {
           SCHEMA_VERSION,
           COST_ESTIMATE_NOTE,
           getVersionInfo,
           getStatuslineConfig,
           getAvailableWidgets,
           getThemesCatalog,
           getUsageReport,
           getQuotaReport,
           runDiagnostics,
         } from "agy-powerline";
         import {
           SCHEMA_VERSION as SCHEMAS_VERSION,
           VERSION_INFO_SCHEMA,
           STATUSLINE_CONFIG_SCHEMA,
           AVAILABLE_WIDGETS_SCHEMA,
           THEMES_CATALOG_SCHEMA,
           USAGE_REPORT_SCHEMA,
           QUOTA_REPORT_SCHEMA,
           DIAGNOSTICS_SCHEMA,
           API_SCHEMAS,
         } from "agy-powerline/schemas";
         const results = await Promise.all([
           getVersionInfo(),
           getStatuslineConfig(),
           getAvailableWidgets(),
           getThemesCatalog(),
           getUsageReport(),
           getQuotaReport(),
           runDiagnostics(),
         ]);
         console.log(JSON.stringify({
           schemaVersion: SCHEMA_VERSION,
           schemasVersion: SCHEMAS_VERSION,
           hasNote: typeof COST_ESTIMATE_NOTE === "string" && COST_ESTIMATE_NOTE.length > 0,
           allSchemaV1: results.every((r) => r?.schemaVersion === 1),
           schemaCount: Object.keys(API_SCHEMAS || {}).length,
           hasNamedSchemas: [
             VERSION_INFO_SCHEMA,
             STATUSLINE_CONFIG_SCHEMA,
             AVAILABLE_WIDGETS_SCHEMA,
             THEMES_CATALOG_SCHEMA,
             USAGE_REPORT_SCHEMA,
             QUOTA_REPORT_SCHEMA,
             DIAGNOSTICS_SCHEMA,
           ].every((s) => s && typeof s === "object" && s.$schema),
         }));`,
      ],
      { cwd: consumerDir, env: box.env, encoding: "utf8", windowsHide: true }
    );
    const esmLoaded = esmProbe.status === 0 ? JSON.parse(esmProbe.stdout) : null;
    record(
      "ESM named exports work from both 'agy-powerline' and 'agy-powerline/schemas'",
      esmProbe.status === 0 &&
        esmLoaded?.schemaVersion === 1 &&
        esmLoaded?.schemasVersion === 1 &&
        esmLoaded?.hasNote === true &&
        esmLoaded?.allSchemaV1 === true &&
        esmLoaded?.schemaCount === 7 &&
        esmLoaded?.hasNamedSchemas === true,
      esmProbe.stderr || esmProbe.stdout
    );
  } finally {
    box.cleanup();
  }
}

function hashDirectoryFiles(rootDir) {
  const map = {};
  const files = walkFiles(rootDir)
    .map((file) => [path.relative(rootDir, file).split(path.sep).join("/"), file])
    .sort((a, b) => a[0].localeCompare(b[0]));
  for (const [rel, full] of files) {
    map[rel] = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
  }
  return map;
}

function testDefaultApiCallsLeaveHomeUnchanged() {
  const box = makeSandbox("home-immutable");
  try {
    const init = runCli(["init", "--yes"], { env: box.env });
    setLogDir(box.installDir, true);
    logWarning("IMMUTABLE_TEST", { message: "sample note" });
    setLogDir(null);

    if (usageAvailableInProcess()) {
      const convDir = path.join(box.home, ".gemini", "antigravity-cli", "conversations");
      fs.mkdirSync(convDir, { recursive: true });
      makeUsageDb(path.join(convDir, "conv.db"), Date.now());
    }

    const beforeHashes = hashDirectoryFiles(box.home);
    const res = runInSandbox(
      `const api = require(${JSON.stringify(ROOT)});
       (async () => {
         const out = [
           await api.getVersionInfo(),
           await api.getStatuslineConfig(),
           await api.getAvailableWidgets(),
           await api.getThemesCatalog(),
           await api.getUsageReport(),
           await api.getQuotaReport(),
           await api.runDiagnostics(),
         ];
         console.log(JSON.stringify({ count: out.length, allV1: out.every((x) => x?.schemaVersion === 1) }));
       })();`,
      box.env
    );
    const afterHashes = hashDirectoryFiles(box.home);

    const beforeKeys = Object.keys(beforeHashes);
    const afterKeys = Object.keys(afterHashes);
    const changed = afterKeys.filter((k) => beforeHashes[k] !== afterHashes[k]);
    const removed = beforeKeys.filter((k) => !Object.hasOwn(afterHashes, k));
    record(
      "calling every public API function with default options leaves every file hash in sandbox HOME unchanged",
      init.code === 0 &&
        res.count === 7 &&
        res.allV1 === true &&
        beforeKeys.length > 0 &&
        changed.length === 0 &&
        removed.length === 0 &&
        beforeKeys.length === afterKeys.length,
      `before=${beforeKeys.length}, after=${afterKeys.length}, changed=${JSON.stringify(changed)}, removed=${JSON.stringify(removed)}`
    );
  } finally {
    box.cleanup();
  }
}

async function run() {
  testPackageEntryAndRuntimeIsolation();
  await testAsyncSignaturesAndCatalogs();
  await testCustomThemeConfig();
  await testConfigAndDiagnosticRedaction();
  await testUsageQuotaAndSideEffects();
  await testRunDiagnosticsSecurityBoundaries();
  testDefaultApiCallsLeaveHomeUnchanged();
  testPackedPackageLoad();
}

module.exports = { run };
