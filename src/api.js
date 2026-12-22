// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Programmatic data API for agy-powerline.
// Reuses existing library and CLI data builders without touching stdout,
// mutating process.exitCode, or bundling into the statusline runtime
// (this file is intentionally excluded from RUNTIME_FILES).
//
// Security and side-effect boundaries:
// - Every public function returns a Promise and resolves `schemaVersion: 1`.
// - All public calls are read-only by default and never access the network.
// - `getQuotaReport()` preserves the CLI-only policy for `agy usage --json`
//   and never invokes `agy`.
// - `getUsageReport()` and `getQuotaReport()` read local conversation SQLite
//   DBs from `~/.gemini/antigravity-cli/conversations/*.db` synchronously
//   (up to the 5-second read budget) and write `.usage-cache.json` inside
//   `installDir` ONLY when `options.save === true`.
// - `runDiagnostics()` never spawns the configured statusline command and
//   never executes `exec` widgets; `exec` commands are always redacted.
// - `options.installDir` is for trusted callers only; never pass untrusted
//   user or MCP tool arguments into it.

const { version: CLI_VERSION } = require("../package.json");
const { resolveInstallDir, readInstallMeta, isWsl } = require("./lib/paths");
const {
  getConfigDir,
  setConfigDir,
  readConfigFile,
  defaultConfig,
  LAYOUTS,
  LAYOUT_ORDER,
  PRESETS,
  PRESET_ORDER,
} = require("./lib/config");
const {
  visible,
  SAFE_IDENTIFIER,
  SAFE_RGB_COLOR,
  isSafeString,
  overageIssues,
  safePricingIssues,
  widgetOptionIssues,
  droppedSettings,
} = require("./lib/config-check");
const {
  THEMES,
  THEME_ORDER,
  THEME_ALIASES,
  COLOR_KEYS,
  GRADIENTS,
  GRADIENT_ORDER,
} = require("./lib/themes");
const { STYLES, STYLE_ORDER } = require("./lib/powerline");
const { WIDGET_DEFINITIONS, VALID_WIDGET_IDS } = require("./lib/widgets");
const { WIDGET_CATEGORY_ORDER, widgetCategory } = require("./lib/catalog");
const { editFields } = require("./lib/widget-options");
const { USAGE_PERIODS, usageAvailable } = require("./lib/usage");
const { parseColor } = require("./lib/colors");
const { readQuota } = require("./lib/session");
const { formatPaceDelta, formatQuotaForecast } = require("./lib/formatters");
const { matchLanguage, DEFAULT_LANGUAGE } = require("./lib/i18n");
const {
  USAGE_WINDOWS,
  HEATMAP_DAYS,
  parseUsageWindow,
  collectUsageSummary,
  buildQuotaReport,
  quotaJson,
} = require("./cli/usage");
const { usageMessages } = require("./cli/usage-i18n");
const { collectDoctorReport, sanitizeConfigError } = require("./cli/doctor");
const { SCHEMA_VERSION } = require("./api-schemas");

const COST_ESTIMATE_NOTE =
  "Offline API list-price estimate, not actual provider billing or subscription charges.";

const WINDOW_SECONDS = {
  "5h": 5 * 3600,
  weekly: 7 * 24 * 3600,
};

const THRESHOLD_KEYS = ["quotaWarn", "quotaCrit", "contextWarn", "contextCrit", "blink"];
const COLOR_KEY_SET = new Set(COLOR_KEYS);
const WIDGET_FREE_TEXT_KEYS = new Set(["label", "icon", "text", "var"]);

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function withConfigDir(installDir, fn) {
  const prev = getConfigDir();
  setConfigDir(installDir);
  try {
    return fn();
  } finally {
    setConfigDir(prev);
  }
}

function isRgbTuple(value) {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
  );
}

// Only a value the bar can parse as a color is safe to show: any other string
// could hold a secret.
function isThemeColor(value) {
  return typeof value === "string" ? parseColor(value, null) !== null : isRgbTuple(value);
}

// Clones config and masks user shell commands in `exec` widgets (`cmd`, plus
// legacy/compat `command`) as well as any unexpected nested objects/arrays or
// unsafe non-free-text widget strings so unvalidated config passthroughs
// cannot leak embedded secrets.
function redactConfig(config) {
  if (!config || typeof config !== "object") {
    return config;
  }
  const cloned = JSON.parse(JSON.stringify(config));
  if (Array.isArray(cloned.widgets)) {
    cloned.widgets = cloned.widgets.map((widget) => {
      if (!widget || typeof widget !== "object") {
        return widget;
      }
      const next = {};
      let hasCommand = false;
      for (const [key, val] of Object.entries(widget)) {
        if (key === "cmd" || key === "command") {
          if (typeof val === "string") {
            hasCommand = hasCommand || Boolean(val.trim());
          }
          next[key] = "[redacted]";
        } else if (val !== null && typeof val === "object") {
          next[key] = "[redacted]";
        } else if (
          typeof val === "string" &&
          !WIDGET_FREE_TEXT_KEYS.has(key) &&
          !isSafeString(val, SAFE_IDENTIFIER) &&
          !SAFE_RGB_COLOR.test(val)
        ) {
          next[key] = "[redacted]";
        } else {
          next[key] = val;
        }
      }
      if (widget.id === "exec" && hasCommand) {
        next.hasCommand = true;
      }
      return next;
    });
  }
  if (
    cloned.thresholds &&
    typeof cloned.thresholds === "object" &&
    !Array.isArray(cloned.thresholds)
  ) {
    const cleanThresholds = {};
    for (const key of THRESHOLD_KEYS) {
      if (Object.hasOwn(cloned.thresholds, key)) {
        cleanThresholds[key] = cloned.thresholds[key];
      }
    }
    cloned.thresholds = cleanThresholds;
  }
  if (cloned.customTheme !== undefined) {
    if (
      cloned.customTheme &&
      typeof cloned.customTheme === "object" &&
      !Array.isArray(cloned.customTheme)
    ) {
      const { name, description, base, colors } = cloned.customTheme;
      const cleanCustom = {};
      if (typeof name === "string") {
        cleanCustom.name = name;
      }
      if (typeof description === "string") {
        cleanCustom.description = description;
      }
      if (isSafeString(base, SAFE_IDENTIFIER)) {
        cleanCustom.base = base;
      }
      if (colors && typeof colors === "object" && !Array.isArray(colors)) {
        cleanCustom.colors = {};
        for (const [key, val] of Object.entries(colors)) {
          if (COLOR_KEY_SET.has(key) && isThemeColor(val)) {
            cleanCustom.colors[key] = val;
          }
        }
      }
      cloned.customTheme = cleanCustom;
    } else {
      delete cloned.customTheme;
    }
  }
  return cloned;
}

function serializeWidgetOptions(id, baseConfig) {
  return editFields({ id }, baseConfig).map((field) => {
    const out = {
      key: field.key,
      label: field.label,
      help: field.help,
    };
    if (Array.isArray(field.values)) {
      // Represent unset/default choices explicitly as `null` in JSON.
      out.values = field.values.map((v) => (v === undefined ? null : v));
    }
    if (typeof field.number === "number" || typeof field.min === "number") {
      out.min = Number.isFinite(field.min) ? field.min : 0;
    }
    if (typeof field.number === "number" || typeof field.max === "number") {
      out.max = Number.isFinite(field.max) ? field.max : 100;
    }
    if (field.text === true) {
      out.text = true;
    }
    if (field.fixed === true) {
      out.fixed = true;
    }
    return out;
  });
}

function mapPeriodTotals(entry) {
  return {
    input: Number(entry?.input) || 0,
    output: Number(entry?.output) || 0,
    total: Number(entry?.total) || 0,
    cached: Number(entry?.cached) || 0,
    cachedShare: Number(entry?.cachedShare) || 0,
    estimatedUsd: Number(entry?.estimatedUsd) || 0,
    cacheSavingsUsd: Number(entry?.cacheSavingsUsd) || 0,
  };
}

function mapQuotaBuckets(buckets, lang) {
  if (!buckets || typeof buckets !== "object") {
    return null;
  }
  const out = {};
  const payload = { quota: buckets };
  for (const [id, raw] of Object.entries(buckets)) {
    const winSeconds = WINDOW_SECONDS[raw?.window] || 0;
    const parsed = winSeconds > 0 ? readQuota(payload, id, winSeconds, lang) : null;
    const remainingPct = parsed ? parsed.remaining : null;
    const usedPct = remainingPct !== null ? Math.round((100 - remainingPct) * 10) / 10 : null;
    const elapsedPct = parsed?.elapsedPct != null ? Math.round(parsed.elapsedPct * 10) / 10 : null;

    out[id] = {
      group: typeof raw?.group === "string" ? raw.group : "other",
      window: raw?.window === "5h" || raw?.window === "weekly" ? raw.window : null,
      disabled: raw?.disabled === true,
      remainingFraction:
        typeof raw?.remaining_fraction === "number" ? raw.remaining_fraction : null,
      remainingPct,
      usedPct,
      elapsedPct,
      resetTime: typeof raw?.reset_time === "string" ? raw.reset_time : null,
      resetInSeconds: typeof raw?.reset_in_seconds === "number" ? raw.reset_in_seconds : null,
      display: {
        resetFormatted: parsed?.reset || null,
        paceDelta: parsed ? formatPaceDelta(parsed, false) || null : null,
        forecastCountdown: parsed
          ? formatQuotaForecast(parsed, { format: "countdown", lang }) || null
          : null,
      },
    };
  }
  return out;
}

function quotaStatusText(error, lang) {
  if (error === "disabled_by_policy") {
    return "Live quota retrieval is disabled by security policy; run `npx agy-powerline usage` in a terminal.";
  }
  const L = usageMessages(lang);
  const key = `quota_err_${error}`;
  const text = L.msg(key);
  return text === key ? L.msg("quota_err_failed") : text;
}

async function getVersionInfo(options = {}) {
  const opts = asObject(options);
  const installDir = opts.installDir || resolveInstallDir();
  const meta = readInstallMeta(installDir);
  return {
    schemaVersion: SCHEMA_VERSION,
    cliVersion: CLI_VERSION,
    installedVersion: meta?.version || null,
    nodeVersion: process.version,
    sqliteAvailable: usageAvailable(),
    platform: process.platform,
    isWsl: isWsl(),
  };
}

async function getStatuslineConfig(options = {}) {
  const opts = asObject(options);
  const installDir = opts.installDir || resolveInstallDir();
  const state = withConfigDir(installDir, () => readConfigFile());

  if (state.error) {
    return {
      schemaVersion: SCHEMA_VERSION,
      exists: Boolean(state.exists),
      valid: false,
      parseError: sanitizeConfigError(state.error),
      config: null,
      warnings: {
        unusableSettings: [],
        overageIssues: [],
        pricingIssues: [],
      },
    };
  }

  const raw = state.raw;
  const badOverage = raw === undefined ? [] : overageIssues(raw, { safe: true });
  const badPricing = raw === undefined ? [] : safePricingIssues(raw);
  let unusableSettings = [];
  if (raw !== undefined) {
    const shownBelow = new Set([...badOverage, ...badPricing.map(visible)]);
    unusableSettings = [
      ...droppedSettings(raw, { safe: true }).filter((issue) => !shownBelow.has(issue)),
      ...widgetOptionIssues(raw, { safe: true }),
    ];
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    exists: Boolean(state.exists),
    valid: true,
    parseError: null,
    config: redactConfig(state.config),
    warnings: {
      unusableSettings,
      overageIssues: badOverage,
      pricingIssues: badPricing,
    },
  };
}

async function getAvailableWidgets(options = {}) {
  const opts = asObject(options);
  let categoryFilter = null;
  if (Object.hasOwn(opts, "category") && opts.category !== undefined) {
    if (typeof opts.category !== "string" || !opts.category.trim()) {
      throw new RangeError(
        `Invalid widget category "${opts.category}". Use one of: ${WIDGET_CATEGORY_ORDER.join(", ")}`
      );
    }
    categoryFilter = opts.category.trim().toLowerCase();
    if (!WIDGET_CATEGORY_ORDER.includes(categoryFilter)) {
      throw new RangeError(
        `Invalid widget category "${opts.category}". Use one of: ${WIDGET_CATEGORY_ORDER.join(", ")}`
      );
    }
  }

  let idFilter = null;
  if (Object.hasOwn(opts, "id") && opts.id !== undefined) {
    if (typeof opts.id !== "string" || !opts.id.trim() || !VALID_WIDGET_IDS.has(opts.id.trim())) {
      throw new RangeError(`Unknown widget id "${opts.id}".`);
    }
    idFilter = opts.id.trim();
  }

  const includeOptions =
    opts.includeOptions !== undefined ? Boolean(opts.includeOptions) : Boolean(idFilter);
  const baseConfig = includeOptions ? defaultConfig() : null;

  const widgets = WIDGET_DEFINITIONS.filter((def) => {
    if (idFilter && def.id !== idFilter) {
      return false;
    }
    const category = widgetCategory(def.id);
    if (categoryFilter && category !== categoryFilter) {
      return false;
    }
    return true;
  }).map((def) => ({
    id: def.id,
    label: def.label,
    summary: def.summary,
    description: def.description,
    category: widgetCategory(def.id),
    unique: Boolean(def.unique),
    layoutHelper: Boolean(def.layoutHelper),
    requiresSqlite: Boolean(USAGE_PERIODS[def.id]),
    ...(includeOptions ? { options: serializeWidgetOptions(def.id, baseConfig) } : {}),
  }));

  return {
    schemaVersion: SCHEMA_VERSION,
    count: widgets.length,
    categories: [...WIDGET_CATEGORY_ORDER],
    widgets,
  };
}

async function getThemesCatalog(options = {}) {
  const opts = asObject(options);
  const validKinds = new Set(["dark", "light", "colorblind"]);
  let kindFilter = null;
  if (Object.hasOwn(opts, "kind") && opts.kind !== undefined) {
    if (typeof opts.kind !== "string" || !opts.kind.trim()) {
      throw new RangeError(
        `Invalid theme kind "${opts.kind}". Use one of: dark, light, colorblind`
      );
    }
    kindFilter = opts.kind.trim().toLowerCase();
    if (!validKinds.has(kindFilter)) {
      throw new RangeError(
        `Invalid theme kind "${opts.kind}". Use one of: dark, light, colorblind`
      );
    }
  }

  const aliasesByTheme = {};
  for (const [alias, target] of Object.entries(THEME_ALIASES || {})) {
    if (!aliasesByTheme[target]) {
      aliasesByTheme[target] = [];
    }
    aliasesByTheme[target].push(alias);
  }

  const themes = THEME_ORDER.filter((id) => id !== "custom")
    .map((id) => {
      const entry = THEMES[id];
      return {
        id,
        name: entry.name,
        kind: entry.kind,
        description: entry.description,
        aliases: [...(aliasesByTheme[id] || [])],
      };
    })
    .filter((entry) => !kindFilter || entry.kind === kindFilter);

  const presets = PRESET_ORDER.map((id) => ({
    id,
    name: PRESETS[id].name,
    description: PRESETS[id].description,
    widgetIds: PRESETS[id].widgets.map((w) => w.id),
  }));

  const layouts = LAYOUT_ORDER.map((id) => ({
    id,
    name: LAYOUTS[id].name,
    description: LAYOUTS[id].description,
  }));

  const caps = STYLE_ORDER.map((id) => ({
    id,
    name: STYLES[id].name,
    description: STYLES[id].description,
  }));

  const gradients = GRADIENT_ORDER.map((id) => ({
    id,
    name: GRADIENTS[id].name,
    stops: [...GRADIENTS[id].stops],
  }));

  return {
    schemaVersion: SCHEMA_VERSION,
    themes,
    presets,
    layouts,
    caps,
    gradients,
  };
}

// Reads local SQLite conversation history (Node 22.13+) from
// `~/.gemini/antigravity-cli/conversations/*.db` regardless of `installDir`.
// Read-only by default: writes `.usage-cache.json` inside `installDir` ONLY
// when `options.save === true`.
async function getUsageReport(options = {}, deps = {}) {
  const opts = asObject(options);
  const internalDeps = asObject(deps);
  const windowArg = opts.window ?? "30d";
  const days = parseUsageWindow(windowArg);
  if (days === null) {
    throw new RangeError(
      `Invalid usage window "${windowArg}". Use one of: ${USAGE_WINDOWS.map((d) => `${d}d`).join(", ")}`
    );
  }

  const installDir = opts.installDir || resolveInstallDir();
  const save = opts.save === true;
  const includeHeatmap = opts.includeHeatmap === true;
  const summary = withConfigDir(installDir, () => {
    const config = readConfigFile().config ?? defaultConfig();
    return collectUsageSummary(config, {
      days,
      heatmapDays: includeHeatmap ? HEATMAP_DAYS : 0,
      forceRefresh: opts.refresh === true,
      save,
      ...(Number.isFinite(internalDeps.now) ? { now: internalDeps.now } : {}),
      ...(typeof internalDeps.isAvailable === "function"
        ? { isAvailable: internalDeps.isAvailable }
        : {}),
      ...(Number.isFinite(internalDeps.budgetMs) ? { budgetMs: internalDeps.budgetMs } : {}),
      ...(Number.isFinite(internalDeps.maxFiles) ? { maxFiles: internalDeps.maxFiles } : {}),
    });
  });

  if (!summary.available) {
    return {
      schemaVersion: SCHEMA_VERSION,
      available: false,
      reason: "sqlite_unavailable",
      nodeVersion: summary.nodeVersion || process.version,
      timeZone: String(summary.timeZone || "local"),
      days,
      totals: null,
      daily: [],
      heatmapDays: null,
      heatmap: null,
      models: [],
      knownModels: [],
      meta: null,
      costNote: COST_ESTIMATE_NOTE,
    };
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    available: true,
    reason: null,
    nodeVersion: process.version,
    timeZone: String(summary.timeZone || "local"),
    days: summary.days,
    totals: {
      today: mapPeriodTotals(summary.totals?.today),
      week: mapPeriodTotals(summary.totals?.week),
      month: mapPeriodTotals(summary.totals?.month),
    },
    daily: (summary.daily || []).map((row) => ({
      date: String(row.date),
      ...mapPeriodTotals(row),
    })),
    heatmapDays: includeHeatmap ? (summary.heatmapDays ?? HEATMAP_DAYS) : null,
    heatmap:
      includeHeatmap && Array.isArray(summary.heatmap)
        ? summary.heatmap.map((entry) => ({
            date: String(entry.date),
            total: Number(entry.total) || 0,
          }))
        : null,
    models: (summary.models || []).map((row) => ({
      model: String(row.model),
      input: Number(row.input) || 0,
      output: Number(row.output) || 0,
      cached: Number(row.cached) || 0,
      total: Number(row.total) || 0,
      share: Number(row.share) || 0,
      estimatedUsd: Number(row.estimatedUsd) || 0,
      cacheSavingsUsd: Number(row.cacheSavingsUsd) || 0,
    })),
    knownModels: Array.isArray(summary.knownModels) ? summary.knownModels.map(String) : [],
    meta: {
      conversations: Number(summary.meta?.conversations) || 0,
      scanned: Number(summary.meta?.scanned) || 0,
      cached: Number(summary.meta?.cached) || 0,
      skipped: Number(summary.meta?.skipped) || 0,
      truncated: Boolean(summary.meta?.truncated),
    },
    costNote: COST_ESTIMATE_NOTE,
  };
}

// Preserves the CLI-only policy for `agy usage --json`: the API never runs
// `agy` (only `npx agy-powerline usage` does). Writes `.usage-cache.json` ONLY when `options.save === true`.
async function getQuotaReport(options = {}, deps = {}) {
  const opts = asObject(options);
  const internalDeps = asObject(deps);

  let lang = DEFAULT_LANGUAGE;
  if (Object.hasOwn(opts, "language") && opts.language !== undefined) {
    const matched = typeof opts.language === "string" ? matchLanguage(opts.language) : null;
    if (!matched) {
      throw new RangeError(`Unsupported language "${opts.language}".`);
    }
    lang = matched;
  }

  const installDir = opts.installDir || resolveInstallDir();
  const save = opts.save === true;
  const includeCycle = opts.includeCycle !== false;
  const nowMs = Number.isFinite(internalDeps.nowMs) ? internalDeps.nowMs : Date.now();
  const isAvailable =
    typeof internalDeps.isAvailable === "function" ? internalDeps.isAvailable : usageAvailable;

  if (typeof internalDeps.fetchQuota !== "function") {
    return {
      schemaVersion: SCHEMA_VERSION,
      ok: false,
      error: "disabled_by_policy",
      fetchedAt: null,
      buckets: null,
      cycle: null,
      display: {
        language: lang,
        status: quotaStatusText("disabled_by_policy", lang),
      },
    };
  }

  let fetched;
  try {
    fetched = await internalDeps.fetchQuota();
  } catch {
    fetched = { ok: false, error: "failed" };
  }

  const { config, summary } = withConfigDir(installDir, () => {
    const cfg = readConfigFile().config ?? defaultConfig();
    const sum =
      includeCycle && isAvailable()
        ? collectUsageSummary(cfg, {
            days: 7,
            heatmapDays: 0,
            forceRefresh: false,
            save,
            now: nowMs,
            isAvailable,
          })
        : { available: false };
    return { config: cfg, summary: sum };
  });

  const report = buildQuotaReport(summary, fetched, config, nowMs);
  const serialized = quotaJson(report);

  if (serialized.error) {
    return {
      schemaVersion: SCHEMA_VERSION,
      ok: false,
      error: serialized.error,
      fetchedAt: null,
      buckets: null,
      cycle: null,
      display: {
        language: lang,
        status: quotaStatusText(serialized.error, lang),
      },
    };
  }

  const cycle = serialized.cycle
    ? {
        bucket: String(serialized.cycle.bucket),
        start: String(serialized.cycle.start),
        reset: String(serialized.cycle.reset),
        input: Number(serialized.cycle.input) || 0,
        output: Number(serialized.cycle.output) || 0,
        total: Number(serialized.cycle.total) || 0,
        estimatedUsd: Number(serialized.cycle.estimatedUsd) || 0,
      }
    : null;

  return {
    schemaVersion: SCHEMA_VERSION,
    ok: true,
    error: null,
    fetchedAt: serialized.fetchedAt,
    buckets: mapQuotaBuckets(serialized.buckets, lang),
    cycle,
    display: {
      language: lang,
      status: null,
    },
  };
}

// Public read-only diagnostics: never spawns the configured statusline command,
// never executes `exec` widgets, never accepts arbitrary settingsPath/env, and
// omits configured command strings from the response.
async function runDiagnostics(options = {}) {
  const opts = asObject(options);
  const includeProblemLog = opts.includeProblemLog === true;

  const report = await collectDoctorReport({
    installDir: opts.installDir,
    includeSpawn: false,
    includeProblemLog,
    redact: true,
  });

  return {
    schemaVersion: SCHEMA_VERSION,
    status: report.status,
    cliVersion: report.cliVersion,
    installedVersion: report.installedVersion,
    platform: report.platform,
    isWsl: Boolean(report.isWsl),
    windowsNodeOnWsl: Boolean(report.windowsNodeOnWsl),
    nodeVersion: report.nodeVersion,
    nodePath: report.nodePath,
    sqliteAvailable: Boolean(report.sqliteAvailable),
    term: report.term,
    colorterm: report.colorterm,
    colorDepth: report.colorDepth,
    installDir: report.installDir,
    configPath: report.configPath,
    settingsPath: report.settingsPath,
    hasStatuslineScript: Boolean(report.hasStatuslineScript),
    hasLauncher: Boolean(report.hasLauncher),
    launcherNode: report.launcherNode
      ? {
          path: report.launcherNode.path ?? null,
          fromPath: Boolean(report.launcherNode.fromPath),
          missing: Boolean(report.launcherNode.missing),
        }
      : null,
    settings: {
      configured: Boolean(report.settings?.command),
      overrides: report.settings?.overrides || "",
      stackWithDefault: Boolean(report.settings?.stackWithDefault),
      padding: typeof report.settings?.padding === "number" ? report.settings.padding : null,
      enabled: Boolean(report.settings?.enabled),
      matchesInstall: Boolean(report.settings?.matchesInstall),
      legacyDirectNode: Boolean(report.settings?.legacyDirectNode),
    },
    config: {
      exists: Boolean(report.config?.exists),
      valid: Boolean(report.config?.valid),
      error: report.config?.error ?? null,
      unsupportedLanguage: report.config?.unsupportedLanguage ?? null,
      missingUsageSqlite: Boolean(report.config?.missingUsageSqlite),
      unusableSettings: [...(report.config?.unusableSettings || [])],
      overageIssues: [...(report.config?.overageIssues || [])],
      pricingIssues: [...(report.config?.pricingIssues || [])],
    },
    env: {
      disabled: Boolean(report.env?.disabled),
    },
    cmdBreakingChars: [...(report.cmdBreakingChars || [])],
    problemLog: {
      count: Number(report.problemLog?.count) || 0,
      entries: includeProblemLog ? [...(report.problemLog?.entries || [])] : null,
    },
    checks: (report.checks || []).map((check) => ({
      id: check.id,
      status: check.status,
      summary: check.summary,
      fix: check.fix ?? null,
    })),
    failedCount: Number(report.failedCount) || 0,
    warningCount: Number(report.warningCount) || 0,
  };
}

module.exports = {
  SCHEMA_VERSION,
  COST_ESTIMATE_NOTE,
  getVersionInfo,
  getStatuslineConfig,
  getAvailableWidgets,
  getThemesCatalog,
  getUsageReport,
  getQuotaReport,
  runDiagnostics,
};
